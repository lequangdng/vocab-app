// VocabNote – cổng kiểm tra người dùng chạy trên server (Cloudflare Worker, xem server/worker.js).
// Mọi yêu cầu tới trang đều đi qua đây trước:
//   (a) người dùng phải đăng nhập Google bằng đúng Client ID của chủ ứng dụng (kiểm tra chữ ký số của Google);
//   (b) email phải nằm trong danh sách do quản trị viên cho phép (lưu trên server, quản lý tại /admin).
// Chưa đạt → không nhận được mã ứng dụng, chỉ thấy trang đăng nhập / thông báo liên hệ.
// Mã kết nối Google (Client ID): mặc định lấy từ biến GOOGLE_CLIENT_ID; quản trị viên có thể đặt mã khác tại /admin
// (lưu trong D1, khoá 'client_id'). Ứng dụng chỉ nhận mã qua /api/session sau khi người dùng đã qua (a) và (b).
import { verifyGoogleIdToken } from './jwt.js';
import { COOKIE, getCookie, readSession, signSession, setCookieHeader, clearCookieHeader } from './session.js';
import { normEmail, validEmail } from './db-d1.js';
import { loginPage, setupPage, adminPage } from './pages.js';
import { aiConfig, aiStatus, aiStory, aiGrammar, aiAdminData, aiAdminUpdate } from './ai.js';

// Các file công khai (trang đăng nhập cần biểu tượng; trình duyệt tự tải manifest để cài app)
export const PUBLIC_FILES = ['/icons/', '/manifest.webmanifest', '/favicon.ico'];

function cfg(env) {
  return {
    envClientId: env('GOOGLE_CLIENT_ID'),
    clientId: '',                                   // mã đang dùng (gán trong handle(): mã quản trị viên đặt hoặc mã mặc định)
    admins: env('ADMIN_EMAILS').split(/[\s,;]+/).map(normEmail).filter(Boolean),
    // Thông tin liên hệ hiện cho người chưa đăng ký: khai báo trong biến CONTACT_EMAIL, CONTACT_ZALO của Worker
    contact: { email: env('CONTACT_EMAIL'), zalo: env('CONTACT_ZALO') },
    jwksUrl: undefined                              // gán trong handle() – chỉ cho phép khi chạy thử trên máy (localhost)
  };
}
const json = (obj, status = 200, headers = {}) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const html = (body, status = 200, headers = {}) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', ...headers } });
const redirect = (to, headers = {}) => new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store', ...headers } });
const wantsHTML = req => req.method === 'GET' && (req.headers.get('accept') || '').includes('text/html');
const sameOrigin = (req, url) => req.headers.get('origin') === url.origin;
export const validClientId = v => /^[0-9]+-[a-z0-9_]+\.apps\.googleusercontent\.com$/i.test(String(v || ''));
const maskClientId = v => v ? v.split('-')[0].slice(0, 4) + '••••••••' + v.split('.')[0].slice(-4) + '.apps.googleusercontent.com' : '(chưa có)';
const safeNext = n => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/login') && !n.startsWith('/api/')) ? n : '/';

async function access(db, email, C) {
  email = normEmail(email);
  if (C.admins.includes(email)) return 'admin';
  const u = await db.getUser(email);
  return !u ? 'none' : u.status === 'blocked' ? 'blocked' : 'active';
}

/* Tra từ điển: trình duyệt không đọc thẳng được các trang từ điển (CORS), nên máy chủ đọc hộ:
     /vdict/…              → https://vdict.com/…
     /dict/naver?q=từ      → từ điển Anh–Việt của Naver (dict.naver.com, dữ liệu JSON)
     /dict/tudien?q=từ     → https://tudien.net (Anh–Việt, Anh–Anh, đồng nghĩa, kết hợp từ)
   Kết quả được giữ 1 ngày trong bộ nhớ đệm của Cloudflare: nhiều người tra cùng một từ thì trang gốc chỉ bị hỏi 1 lần. */
const UA = 'Mozilla/5.0 (compatible; VocabNote)';
export function dictTarget(url) {
  const p = url.pathname;
  if (p.startsWith('/vdict/')) return { target: 'https://vdict.com/' + p.slice('/vdict/'.length) + url.search, headers: { accept: 'text/html' }, name: 'vdict.com' };
  const q = (url.searchParams.get('q') || '').trim().replace(/\s+/g, ' ');
  if (!q || q.length > 80) return null;
  if (p === '/dict/naver') return { target: 'https://dict.naver.com/api3/envi/search?m=pc&range=all&query=' + encodeURIComponent(q),
    headers: { accept: 'application/json', referer: 'https://en.dict.naver.com/' }, name: 'Naver' };
  if (p === '/dict/tudien') return { target: 'https://tudien.net/search?dictionary=en-vi&word=' + encodeURIComponent(q), headers: { accept: 'text/html' }, name: 'tudien.net' };
  return null;
}
async function dictProxy(t, ctx) {
  const cache = globalThis.caches?.default;
  const key = new Request(t.target);
  if (cache) { const hit = await cache.match(key).catch(() => null); if (hit) return hit; }
  let r;
  try { r = await fetch(t.target, { headers: { 'user-agent': UA, 'accept-language': 'vi,en;q=0.8', ...t.headers } }); }
  catch (e) { return new Response('Không kết nối được ' + t.name + ': ' + e.message, { status: 502, headers: { 'content-type': 'text/plain; charset=utf-8' } }); }
  const body = await r.arrayBuffer();
  const type = r.headers.get('content-type') || 'text/html; charset=utf-8';
  if (cache && r.ok) {
    const put = cache.put(key, new Response(body.slice(0), { status: 200, headers: { 'content-type': type, 'cache-control': 'public, max-age=86400' } })).catch(() => {});
    if (ctx?.waitUntil) ctx.waitUntil(put); else await put;
  }
  return new Response(body, { status: r.status, headers: { 'content-type': type, 'cache-control': 'private, max-age=86400' } });
}

/**
 * @param {Request} req
 * @param {{ env: (name: string) => string, db: object, next: () => Promise<Response>, ctx?: object }} deps
 */
export async function handle(req, { env, db, d1, next, ctx }) {
  const url = new URL(req.url);
  const p = url.pathname.replace(/\/index\.html$/, '/');
  if (PUBLIC_FILES.some(f => f.endsWith('/') ? p.startsWith(f) : p === f)) return next();
  const C = cfg(env);
  const secure = url.protocol === 'https:';
  if (['localhost', '127.0.0.1'].includes(url.hostname) && env('GATE_JWKS_URL')) C.jwksUrl = env('GATE_JWKS_URL');

  if (!C.admins.length) return wantsHTML(req) ? html(setupPage(['ADMIN_EMAILS']), 503) : json({ error: 'not_configured', missing: ['ADMIN_EMAILS'] }, 503);
  const secret = await db.getSecret();
  let custom = await db.getConfig('client_id').catch(() => '');
  C.clientId = validClientId(custom) ? custom : C.envClientId;
  if (!C.clientId) return wantsHTML(req) ? html(setupPage(['GOOGLE_CLIENT_ID']), 503) : json({ error: 'not_configured', missing: ['GOOGLE_CLIENT_ID'] }, 503);

  // ---------- Trang công khai: đăng nhập / đăng xuất ----------
  if (p === '/login') {
    const notice = url.searchParams.has('logout') ? 'Bạn đã đăng xuất khỏi ứng dụng.' : url.searchParams.has('denied') ? 'Tài khoản của bạn không còn được phép dùng ứng dụng.' : '';
    return html(loginPage({ clientId: C.clientId, contact: C.contact, next: safeNext(url.searchParams.get('next')), notice }));
  }
  if (p === '/api/auth/login') {
    if (req.method !== 'POST' || !sameOrigin(req, url)) return json({ ok: false, message: 'Yêu cầu không hợp lệ' }, 400);
    let body = {};
    try { body = await req.json(); } catch { /* ignore */ }
    let tok;
    try { tok = await verifyGoogleIdToken(body.credential, { clientId: [C.clientId, C.envClientId], jwksUrl: C.jwksUrl }); }
    catch (e) { return json({ ok: false, code: 'invalid', message: 'Không xác minh được đăng nhập Google (' + e.message + '). Hãy thử lại.' }, 401); }
    const email = normEmail(tok.email);
    const a = await access(db, email, C);
    if (a === 'none') { await db.addRequest(email, tok.name).catch(() => {}); return json({ ok: false, code: 'unregistered', email }, 403); }
    if (a === 'blocked') return json({ ok: false, code: 'blocked', email }, 403);
    const sess = await signSession({ email, name: tok.name || '' }, secret);
    if (a === 'active') { const u = await db.getUser(email); if (u) await db.putUser({ ...u, name: u.name || tok.name || '', lastSeen: Date.now() }).catch(() => {}); }
    return json({ ok: true, next: safeNext(body.next) }, 200, { 'set-cookie': setCookieHeader(sess, secure) });
  }
  if (p === '/api/auth/logout') {
    if (req.method !== 'POST' && req.method !== 'GET') return json({}, 405);
    return req.method === 'GET' ? redirect('/login?logout=1', { 'set-cookie': clearCookieHeader(secure) }) : json({ ok: true }, 200, { 'set-cookie': clearCookieHeader(secure) });
  }

  // ---------- Mọi đường dẫn khác: phải có phiếu vào cửa hợp lệ ----------
  const S = await readSession(getCookie(req, COOKIE), secret);
  const deny = (status, code) => p.startsWith('/api/') || !wantsHTML(req)
    ? json({ error: code }, status, code === 'denied' ? { 'set-cookie': clearCookieHeader(secure) } : {})
    : redirect(code === 'denied' ? '/login?denied=1' : '/login?next=' + encodeURIComponent(safeNext(p + url.search)), code === 'denied' ? { 'set-cookie': clearCookieHeader(secure) } : {});
  if (!S) return deny(401, 'login');
  const a = await access(db, S.email, C);           // kiểm tra lại danh sách mỗi lần (có bộ nhớ đệm 60 giây)
  if (a !== 'admin' && a !== 'active') return deny(401, 'denied');

  if (p === '/api/session') {
    if (a === 'active') {
      const u = await db.getUser(S.email);
      if (u && !(u.lastSeen > Date.now() - 6 * 3600e3)) await db.putUser({ ...u, lastSeen: Date.now() }).catch(() => {});
    }
    return json({ email: S.email, name: S.name || '', isAdmin: a === 'admin', clientId: C.clientId, contact: C.contact });
  }

  if ((p.startsWith('/vdict/') || p.startsWith('/dict/')) && req.method === 'GET') {
    const t = dictTarget(url);
    return t ? dictProxy(t, ctx) : json({ error: 'bad_request' }, 400);
  }

  // ---------- AI viết đoạn văn luyện đọc (server/ai.js) ----------
  if (p.startsWith('/api/ai/')) {
    // Chạy thử trên máy: cho phép trỏ tới máy chủ AI giả lập (giống GATE_JWKS_URL)
    const baseURL = ['localhost', '127.0.0.1'].includes(url.hostname) && env('AI_BASE_URL') ? env('AI_BASE_URL') : undefined;
    try {
      const ai = await aiConfig({ env, db, d1, email: S.email, isAdmin: a === 'admin' });
      if (p === '/api/ai/status' && req.method === 'GET') return json(await aiStatus({ d1, email: S.email, cfg: ai }));
      const fn = { '/api/ai/story': aiStory, '/api/ai/grammar': aiGrammar }[p];
      if (fn && req.method === 'POST') {
        if (!sameOrigin(req, url)) return json({ error: 'bad_request', message: 'Yêu cầu không hợp lệ' }, 400);
        let body = {};
        try { body = await req.json(); } catch { /* ignore */ }
        const r = await fn({ d1, email: S.email, cfg: ai, body, baseURL });
        return json(r.body, r.status);
      }
    } catch (e) { return json({ error: 'server', message: 'Lỗi máy chủ: ' + e.message }, 500); }
    return json({ error: 'not_found' }, 404);
  }

  // ---------- Trang quản trị (chỉ quản trị viên) ----------
  if (p === '/admin' || p === '/admin/') return a === 'admin' ? html(adminPage({ email: S.email, origin: url.origin })) : redirect('/');
  if (p.startsWith('/api/admin/')) {
    if (a !== 'admin') return json({ message: 'Chỉ quản trị viên mới dùng được chức năng này' }, 403);
    const data = async () => {
      const users = (await db.listUsers()).sort((x, y) => (y.addedAt || 0) - (x.addedAt || 0));
      const have = new Set(users.map(u => u.email));
      // bỏ các yêu cầu của người đã được thêm vào danh sách
      const requests = (await db.listRequests()).filter(r => !C.admins.includes(r.email) && !have.has(r.email));
      return { users, requests, admins: C.admins };
    };
    if (p === '/api/admin/ai') {
      if (req.method === 'GET') return json(await aiAdminData({ env, db, d1 }).catch(e => ({ error: e.message })));
      if (req.method !== 'POST' || !sameOrigin(req, url)) return json({ message: 'Yêu cầu không hợp lệ' }, 400);
      let b = {};
      try { b = await req.json(); } catch { /* ignore */ }
      const r = await aiAdminUpdate({ env, db, d1, body: b, by: S.email, valid: validEmail });
      return json(r.body, r.status);
    }
    if (p === '/api/admin/data' && req.method === 'GET') {
      const d = await data();
      if (url.searchParams.has('download')) {
        const day = new Date().toISOString().slice(0, 10);
        return json({ app: 'VocabNote', kind: 'users', exportedAt: new Date().toISOString(), ...d }, 200, { 'content-disposition': `attachment; filename="vocabnote-nguoi-dung-${day}.json"` });
      }
      return json(d);
    }
    // Mã kết nối Google: xem (mặc định chỉ hiện dạng che), đổi (phải kèm đăng nhập Google thành công bằng mã mới), khôi phục mặc định
    if (p === '/api/admin/client') {
      const info = async () => {
        let meta = {}; try { meta = JSON.parse(await db.getConfig('client_id_meta') || '{}'); } catch { /* ignore */ }
        const source = custom && C.clientId === custom ? 'admin' : 'env';
        return { masked: maskClientId(C.clientId), source, envSet: !!C.envClientId, at: source === 'admin' ? meta.at || 0 : 0, by: source === 'admin' ? meta.by || '' : '' };
      };
      if (req.method === 'GET') return json({ ...(await info()), ...(url.searchParams.has('reveal') ? { clientId: C.clientId } : {}) });
      if (req.method !== 'POST' || !sameOrigin(req, url)) return json({ message: 'Yêu cầu không hợp lệ' }, 400);
      let b = {};
      try { b = await req.json(); } catch { /* ignore */ }
      if (b.reset) {
        if (!C.envClientId) return json({ message: 'Máy chủ chưa có mã mặc định (biến GOOGLE_CLIENT_ID) nên không thể bỏ mã hiện tại' }, 400);
        await db.setConfig('client_id', ''); await db.setConfig('client_id_meta', '');
        C.clientId = C.envClientId; custom = '';
        return json({ ok: true, message: 'Đã dùng lại mã mặc định của máy chủ', data: await info() });
      }
      const id = String(b.clientId || '').trim();
      if (!validClientId(id)) return json({ message: 'Mã chưa đúng dạng …apps.googleusercontent.com' }, 400);
      // Chỉ lưu khi quản trị viên đã đăng nhập Google được bằng chính mã mới → mã thật sự dùng được trên địa chỉ này,
      // tránh lưu nhầm mã làm mọi người (kể cả quản trị viên) không đăng nhập được.
      let tok;
      try { tok = await verifyGoogleIdToken(b.credential, { clientId: id, jwksUrl: C.jwksUrl }); }
      catch (e) { return json({ message: 'Chưa xác nhận được mã mới (' + e.message + '). Hãy đăng nhập Google bằng nút của bước xác nhận.' }, 400); }
      if (normEmail(tok.email) !== S.email) return json({ message: 'Hãy xác nhận bằng chính tài khoản quản trị đang đăng nhập (' + S.email + ')' }, 400);
      await db.setConfig('client_id', id);
      await db.setConfig('client_id_meta', JSON.stringify({ at: Date.now(), by: S.email }));
      C.clientId = custom = id;
      return json({ ok: true, message: 'Đã lưu mã kết nối mới. Người dùng sẽ nhận mã mới khi mở lại ứng dụng.', data: await info() });
    }
    if (p === '/api/admin/import' && req.method === 'POST') {
      // Nhập danh sách người dùng (file đã tải về từ trang quản trị). Không xoá ai đang có.
      if (!sameOrigin(req, url)) return json({ message: 'Yêu cầu không hợp lệ' }, 400);
      let b = {};
      try { b = await req.json(); } catch { return json({ message: 'Nội dung không phải JSON hợp lệ' }, 400); }
      const users = Array.isArray(b?.users) ? b.users : [], reqs = Array.isArray(b?.requests) ? b.requests : [];
      if (!users.length && !reqs.length) return json({ message: 'Không thấy danh sách người dùng trong nội dung đã dán' }, 400);
      let added = 0, updated = 0, skipped = 0, nreq = 0;
      for (const x of users) {
        const e = normEmail(x?.email);
        if (!validEmail(e) || C.admins.includes(e)) { skipped++; continue; }
        const old = await db.getUser(e);
        await db.putUser({ email: e, name: String(x.name || old?.name || '').slice(0, 200), note: String(x.note ?? old?.note ?? '').slice(0, 200),
          status: x.status === 'blocked' ? 'blocked' : 'active', addedAt: +x.addedAt || old?.addedAt || Date.now(), addedBy: String(x.addedBy || old?.addedBy || S.email),
          lastSeen: Math.max(+x.lastSeen || 0, old?.lastSeen || 0) });
        if (old) updated++; else added++;
      }
      const have = new Set((await db.listUsers()).map(u => u.email));
      for (const r of reqs) {
        const e = normEmail(r?.email);
        if (!validEmail(e) || C.admins.includes(e) || have.has(e)) continue;
        await db.putRequest({ email: e, name: String(r.name || '').slice(0, 200), at: r.at, first: r.first, count: r.count }); nreq++;
      }
      const msg = `Đã nhập ${added} người mới` + (updated ? `, cập nhật ${updated} người đã có` : '') + (nreq ? `, ${nreq} yêu cầu chờ duyệt` : '') + (skipped ? ` (bỏ qua ${skipped} dòng không hợp lệ hoặc là quản trị viên)` : '');
      return json({ ok: true, message: msg, data: await data() });
    }
    if (p === '/api/admin/action' && req.method === 'POST') {
      if (!sameOrigin(req, url)) return json({ message: 'Yêu cầu không hợp lệ' }, 400);
      let b = {};
      try { b = await req.json(); } catch { /* ignore */ }
      const emails = [...new Set((Array.isArray(b.emails) ? b.emails : []).map(normEmail).filter(Boolean))];
      const bad = emails.filter(e => !validEmail(e));
      if (!emails.length) return json({ message: 'Chưa có địa chỉ email' }, 400);
      if (bad.length) return json({ message: 'Email không hợp lệ: ' + bad.join(', ') }, 400);
      const note = String(b.note ?? '').slice(0, 200);
      let msg = '';
      for (const e of emails) {
        const u = await db.getUser(e);
        if (b.op === 'add') {
          await db.putUser({ email: e, note: note || u?.note || '', status: 'active', addedAt: u?.addedAt || Date.now(), addedBy: S.email, lastSeen: u?.lastSeen || 0, name: u?.name || '' });
          await db.deleteRequest(e).catch(() => {});
          msg = emails.length > 1 ? `Đã cho phép ${emails.length} tài khoản` : `Đã cho phép ${e} dùng ứng dụng`;
        } else if (b.op === 'block' || b.op === 'unblock') {
          if (!u) continue;
          await db.putUser({ ...u, status: b.op === 'block' ? 'blocked' : 'active' });
          msg = b.op === 'block' ? `Đã khoá ${e}` : `Đã mở khoá ${e}`;
        } else if (b.op === 'note') {
          if (!u) continue;
          await db.putUser({ ...u, note }); msg = 'Đã lưu ghi chú';
        } else if (b.op === 'delete') {
          await db.deleteUser(e); msg = `Đã xoá ${e} khỏi danh sách`;
        } else if (b.op === 'reject') {
          await db.deleteRequest(e); msg = `Đã bỏ qua yêu cầu của ${e}`;
        } else return json({ message: 'Thao tác không hợp lệ' }, 400);
      }
      return json({ ok: true, message: msg || 'Không có thay đổi', data: await data() });
    }
    return json({ message: 'Không tìm thấy' }, 404);
  }

  // Đã được phép → phục vụ ứng dụng như bình thường (file tĩnh)
  const res = await next();
  if ((res.headers.get('content-type') || '').includes('text/html')) {
    const h = new Headers(res.headers); h.set('cache-control', 'no-store');
    return new Response(res.body, { status: res.status, headers: h });
  }
  return res;
}
