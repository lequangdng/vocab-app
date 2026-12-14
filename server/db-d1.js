// Danh sách người dùng được phép, lưu trong Cloudflare D1 (cơ sở dữ liệu SQL nhỏ, nằm trên server Cloudflare).
//   users    → email, name, note, status ('active' | 'blocked'), added_at, added_by, last_seen
//   requests → người chưa đăng ký đã thử đăng nhập: email, name, at, first, count
//   config   → khoá bí mật ký phiếu vào cửa (tự tạo lần đầu); mã kết nối Google (client_id) do quản trị viên đặt
// Bảng được tự tạo khi chạy lần đầu, không cần bước khởi tạo riêng.
export const normEmail = e => String(e || '').trim().toLowerCase();
export const validEmail = e => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(e);

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (email TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
     status TEXT NOT NULL DEFAULT 'active', added_at INTEGER NOT NULL DEFAULT 0, added_by TEXT NOT NULL DEFAULT '', last_seen INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS requests (email TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL DEFAULT 0,
     first INTEGER NOT NULL DEFAULT 0, count INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS config (key TEXT PRIMARY KEY, value TEXT NOT NULL)`
];
const toUser = r => r && { email: r.email, name: r.name || '', note: r.note || '', status: r.status, addedAt: r.added_at || 0, addedBy: r.added_by || '', lastSeen: r.last_seen || 0 };
const toReq = r => r && { email: r.email, name: r.name || '', at: r.at || 0, first: r.first || 0, count: r.count || 0 };

// Bộ nhớ đệm ngắn (60 giây) để mỗi lần mở trang không phải đọc cơ sở dữ liệu; thay đổi của quản trị viên có hiệu lực trong ~1 phút.
const TTL = 60e3;
let shared = null;   // { d1, ready, cache, secret, conf } – dùng lại giữa các yêu cầu trong cùng một tiến trình

export function createDB(d1) {
  if (!d1) throw new Error('Chưa gắn cơ sở dữ liệu D1 (binding DB) cho Worker');
  if (!shared || shared.d1 !== d1) shared = { d1, ready: null, cache: new Map(), secret: '', conf: new Map() };
  const S = shared;
  const ready = () => (S.ready ||= d1.batch(SCHEMA.map(q => d1.prepare(q))).catch(e => { S.ready = null; throw e; }));
  const q = async (sql, ...args) => { await ready(); return d1.prepare(sql).bind(...args); };

  return {
    async getSecret() {
      if (S.secret) return S.secret;
      let row = await (await q(`SELECT value FROM config WHERE key = 'secret'`)).first();
      if (!row) {
        const fresh = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
        await (await q(`INSERT OR IGNORE INTO config (key, value) VALUES ('secret', ?)`, fresh)).run();
        row = await (await q(`SELECT value FROM config WHERE key = 'secret'`)).first();
      }
      return (S.secret = row.value);
    },
    // Giá trị cấu hình khác (vd 'client_id'). Không cho đọc/ghi khoá bí mật qua đây.
    async getConfig(key) {
      if (key === 'secret') throw new Error('config key');
      const c = S.conf.get(key);
      if (c && c.t > Date.now() - TTL) return c.v;
      const row = await (await q(`SELECT value FROM config WHERE key = ?`, key)).first();
      const v = row?.value || '';
      S.conf.set(key, { v, t: Date.now() });
      return v;
    },
    async setConfig(key, value) {
      if (key === 'secret') throw new Error('config key');
      if (value) await (await q(`INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, key, String(value))).run();
      else await (await q(`DELETE FROM config WHERE key = ?`, key)).run();
      S.conf.set(key, { v: value ? String(value) : '', t: Date.now() });
    },
    async getUser(email) {
      email = normEmail(email);
      const c = S.cache.get(email);
      if (c && c.t > Date.now() - TTL) return c.v;
      const v = toUser(await (await q(`SELECT * FROM users WHERE email = ?`, email)).first()) || null;
      S.cache.set(email, { v, t: Date.now() });
      return v;
    },
    async putUser(u) {
      u = { ...u, email: normEmail(u.email) };
      await (await q(`INSERT INTO users (email, name, note, status, added_at, added_by, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(email) DO UPDATE SET name = excluded.name, note = excluded.note, status = excluded.status,
          added_at = excluded.added_at, added_by = excluded.added_by, last_seen = excluded.last_seen`,
        u.email, u.name || '', u.note || '', u.status === 'blocked' ? 'blocked' : 'active', +u.addedAt || 0, u.addedBy || '', +u.lastSeen || 0)).run();
      S.cache.set(u.email, { v: toUser({ email: u.email, name: u.name, note: u.note, status: u.status === 'blocked' ? 'blocked' : 'active', added_at: +u.addedAt || 0, added_by: u.addedBy, last_seen: +u.lastSeen || 0 }), t: Date.now() });
    },
    async deleteUser(email) {
      email = normEmail(email);
      await (await q(`DELETE FROM users WHERE email = ?`, email)).run();
      S.cache.set(email, { v: null, t: Date.now() });
    },
    async listUsers() { return ((await (await q(`SELECT * FROM users`)).all()).results || []).map(toUser); },
    async listRequests() { return ((await (await q(`SELECT * FROM requests`)).all()).results || []).map(toReq); },
    async addRequest(email, name) {
      const now = Date.now();
      await (await q(`INSERT INTO requests (email, name, at, first, count) VALUES (?, ?, ?, ?, 1)
        ON CONFLICT(email) DO UPDATE SET name = CASE WHEN excluded.name <> '' THEN excluded.name ELSE requests.name END,
          at = excluded.at, count = requests.count + 1`, normEmail(email), name || '', now, now)).run();
    },
    async deleteRequest(email) { await (await q(`DELETE FROM requests WHERE email = ?`, normEmail(email))).run(); },
    // Nhập yêu cầu chờ duyệt (khi nhập danh sách từ file): giữ nguyên số lần và thời điểm
    async putRequest(r) {
      await (await q(`INSERT INTO requests (email, name, at, first, count) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(email) DO UPDATE SET name = excluded.name, at = MAX(requests.at, excluded.at), first = MIN(requests.first, excluded.first),
          count = MAX(requests.count, excluded.count)`, normEmail(r.email), r.name || '', +r.at || 0, +r.first || +r.at || 0, +r.count || 1)).run();
    }
  };
}
