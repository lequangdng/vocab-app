// Danh sách người dùng được phép, lưu trong Netlify Blobs (kho dữ liệu nhỏ, miễn phí, nằm trên server Netlify).
//   user/<email>  → { email, note, status: 'active' | 'blocked', addedAt, addedBy, lastSeen, name }
//   req/<email>   → { email, name, at, count }   (người chưa đăng ký đã thử đăng nhập)
//   config/secret → khoá bí mật ký phiếu vào cửa (tự tạo lần đầu)
import { getStore } from '@netlify/blobs';

const STORE = 'vocab-gate';
const store = () => getStore({ name: STORE, consistency: 'strong' });
const k = (prefix, email) => prefix + encodeURIComponent(String(email).toLowerCase());

export const normEmail = e => String(e || '').trim().toLowerCase();
export const validEmail = e => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(e);

let secretCache = '';
export async function getSecret() {
  if (secretCache) return secretCache;
  const s = store();
  let v = await s.get('config/secret');
  if (!v) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const fresh = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
    await s.set('config/secret', fresh, { onlyIfNew: true });
    v = await s.get('config/secret');
  }
  return (secretCache = v);
}

// Bộ nhớ đệm ngắn (60 giây) để mỗi lần mở trang không phải đọc kho; thay đổi của quản trị viên có hiệu lực trong ~1 phút.
const cache = new Map();
const TTL = 60e3;
export async function getUser(email) {
  email = normEmail(email);
  const c = cache.get(email);
  if (c && c.t > Date.now() - TTL) return c.v;
  const v = await store().get(k('user/', email), { type: 'json' });
  cache.set(email, { v, t: Date.now() });
  return v;
}
export async function putUser(u) {
  u.email = normEmail(u.email);
  await store().setJSON(k('user/', u.email), u);
  cache.set(u.email, { v: u, t: Date.now() });
}
export async function deleteUser(email) {
  email = normEmail(email);
  await store().delete(k('user/', email));
  cache.set(email, { v: null, t: Date.now() });
}
async function listPrefix(prefix) {
  const s = store();
  const { blobs } = await s.list({ prefix });
  const items = await Promise.all(blobs.map(b => s.get(b.key, { type: 'json' }).catch(() => null)));
  return items.filter(Boolean);
}
export const listUsers = () => listPrefix('user/');
export const listRequests = () => listPrefix('req/');
export async function addRequest(email, name) {
  const s = store(), key = k('req/', email);
  const old = await s.get(key, { type: 'json' }).catch(() => null);
  await s.setJSON(key, { email: normEmail(email), name: name || old?.name || '', at: Date.now(), first: old?.first || Date.now(), count: (old?.count || 0) + 1 });
}
export const deleteRequest = email => store().delete(k('req/', email));
