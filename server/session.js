// "Phiếu vào cửa": cookie có chữ ký HMAC-SHA256, chỉ server biết khoá bí mật nên không làm giả được.
import { b64urlDecode } from './jwt.js';

export const COOKIE = 'vn_sess';
export const MAX_AGE = 30 * 24 * 3600;          // 30 ngày (mỗi lần mở ứng dụng vẫn kiểm tra lại danh sách)

const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
export async function signSession(data, secret) {
  const body = b64url(enc.encode(JSON.stringify({ ...data, exp: Math.floor(Date.now() / 1000) + MAX_AGE })));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body));
  return body + '.' + b64url(sig);
}
export async function readSession(value, secret) {
  if (!value || !value.includes('.')) return null;
  const [body, sig] = value.split('.');
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), b64urlDecode(sig), enc.encode(body));
    if (!ok) return null;
    const d = JSON.parse(new TextDecoder().decode(b64urlDecode(body)));
    if (!d.email || !(d.exp > Date.now() / 1000)) return null;
    return d;
  } catch { return null; }
}
export function getCookie(req, name) {
  const m = (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : '';
}
export function setCookieHeader(value, secure) {
  return `${COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure ? '; Secure' : ''}`;
}
export function clearCookieHeader(secure) {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}
export async function sha256hex(s) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
