// Kiểm tra "giấy xác nhận đăng nhập" (ID token) do Google ký số.
// Chạy trên server (Cloudflare Worker): chữ ký được kiểm tra bằng khoá công khai của Google,
// nên không ai làm giả hay sửa được email / Client ID bên trong.

const GOOGLE_JWKS = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

let keyCache = { url: '', keys: [], exp: 0 };

export function b64urlDecode(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const jsonPart = s => JSON.parse(new TextDecoder().decode(b64urlDecode(s)));

async function getKeys(url, force) {
  if (!force && keyCache.url === url && keyCache.exp > Date.now()) return keyCache.keys;
  const r = await fetch(url);
  if (!r.ok) throw new Error('jwks ' + r.status);
  const j = await r.json();
  const m = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
  keyCache = { url, keys: j.keys || [], exp: Date.now() + Math.min(Number(m?.[1] || 3600), 86400) * 1000 };
  return keyCache.keys;
}

/** Trả về nội dung token (email, name, …) nếu hợp lệ, ngược lại ném lỗi. */
export async function verifyGoogleIdToken(token, { clientId, jwksUrl = GOOGLE_JWKS, now = Date.now() }) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('format');
  const header = jsonPart(parts[0]);
  const payload = jsonPart(parts[1]);
  if (header.alg !== 'RS256') throw new Error('alg');
  let jwk = (await getKeys(jwksUrl)).find(k => k.kid === header.kid);
  if (!jwk) jwk = (await getKeys(jwksUrl, true)).find(k => k.kid === header.kid);   // Google vừa đổi khoá
  if (!jwk) throw new Error('kid');
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlDecode(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!ok) throw new Error('signature');
  const t = Math.floor(now / 1000);
  if (!ISSUERS.includes(payload.iss)) throw new Error('iss');
  const allowed = (Array.isArray(clientId) ? clientId : [clientId]).filter(Boolean);
  if (!allowed.includes(payload.aud)) throw new Error('aud');       // (a) đúng Client ID của chủ ứng dụng
  if (!(payload.exp > t - 60)) throw new Error('expired');
  if (payload.iat && payload.iat > t + 300) throw new Error('iat');
  if (!payload.email || payload.email_verified === false || payload.email_verified === 'false') throw new Error('email');
  return payload;
}
