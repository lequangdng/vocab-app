// VocabNote – cổng kiểm tra người dùng chạy trên server Netlify (Edge Function).
// Mọi yêu cầu tới trang đều đi qua đây trước:
//   (a) người dùng phải đăng nhập Google bằng đúng Client ID của chủ ứng dụng (kiểm tra chữ ký số của Google);
//   (b) email phải nằm trong danh sách do quản trị viên cho phép (lưu trên server, quản lý tại /admin).
// Chưa đạt → không nhận được mã ứng dụng, chỉ thấy trang đăng nhập / thông báo liên hệ.
import { verifyGoogleIdToken } from '../gate/jwt.js';
import { COOKIE, getCookie, readSession, signSession, setCookieHeader, clearCookieHeader, sha256hex } from '../gate/session.js';
import { getSecret, getUser, putUser, deleteUser, listUsers, listRequests, addRequest, deleteRequest, normEmail, validEmail } from '../gate/db.js';
import { loginPage, setupPage, adminPage } from '../gate/pages.js';

// Đọc biến môi trường Netlify; dự phòng bằng Deno.env nếu Netlify.env không trả về giá trị
const env = name => {
  let v = '';
  try { v = globalThis.Netlify?.env?.get(name) ?? ''; } catch { /* ignore */ }
  if (!v) { try { v = globalThis.Deno?.env?.get(name) ?? ''; } catch { /* ignore */ } }
  return String(v).trim();
};
const PUBLIC_PATHS = ['/login', '/api/auth/login', '/api/auth/logout'];

function cfg() {
  return {
    clientId: env('GOOGLE_CLIENT_ID'),
    admins: env('ADMIN_EMAILS').split(/[\s,;]+/).map(normEmail).filter(Boolean),
    contact: { email: env('CONTACT_EMAIL') || 'lequang.dng@gmail.com', zalo: env('CONTACT_ZALO') || '0849 366 669' },
    jwksUrl: undefined                              // gán trong gate() – chỉ cho phép khi chạy thử trên máy (localhost)
  };
}
const json = (obj, status = 200, headers = {}) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const html = (body, status = 200, headers = {}) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', ...headers } });
const redirect = (to, headers = {}) => new Response(null, { status: 302, headers: { location: to, 'cache-control': 'no-store', ...headers } });
const wantsHTML = req => req.method === 'GET' && (req.headers.get('accept') || '').includes('text/html');
const sameOrigin = (req, url) => req.headers.get('origin') === url.origin;
const safeNext = n => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/login') && !n.startsWith('/api/')) ? n : '/';

async function access(email, C) {
  email = normEmail(email);
  if (C.admins.includes(email)) return 'admin';
  const u = await getUser(email);
  return !u ? 'none' : u.status === 'blocked' ? 'blocked' : 'active';
}

export default async function gate(req, context) {
  const url = new URL(req.url);
  const p = url.pathname.replace(/\/index\.html$/, '/');
  const C = cfg();
  const secure = url.protocol === 'https:';
  if (['localhost', '127.0.0.1'].includes(url.hostname) && env('GATE_JWKS_URL')) C.jwksUrl = env('GATE_JWKS_URL');

  const missing = [!C.clientId && 'GOOGLE_CLIENT_ID', !C.admins.length && 'ADMIN_EMAILS'].filter(Boolean);
  if (missing.length) return wantsHTML(req) ? html(setupPage(missing), 503) : json({ error: 'not_configured', missing }, 503);

  const secret = await getSecret();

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
    try { tok = await verifyGoogleIdToken(body.credential, { clientId: C.clientId, jwksUrl: C.jwksUrl }); }
    catch (e) { return json({ ok: false, code: 'invalid', message: 'Không xác minh được đăng nhập Google (' + e.message + '). Hãy thử lại.' }, 401); }
    const email = normEmail(tok.email);
    const a = await access(email, C);
    if (a === 'none') { await addRequest(email, tok.name).catch(() => {}); return json({ ok: false, code: 'unregistered', email }, 403); }
    if (a === 'blocked') return json({ ok: false, code: 'blocked', email }, 403);
    const sess = await signSession({ email, name: tok.name || '' }, secret);
    if (a === 'active') { const u = await getUser(email); if (u) await putUser({ ...u, name: u.name || tok.name || '', lastSeen: Date.now() }).catch(() => {}); }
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
  const a = await access(S.email, C);           // kiểm tra lại danh sách mỗi lần (có bộ nhớ đệm 60 giây)
  if (a !== 'admin' && a !== 'active') return deny(401, 'denied');

  if (p === '/api/session') {
    if (a === 'active') {
      const u = await getUser(S.email);
      if (u && !(u.lastSeen > Date.now() - 6 * 3600e3)) await putUser({ ...u, lastSeen: Date.now() }).catch(() => {});
    }
    return json({ email: S.email, name: S.name || '', isAdmin: a === 'admin', cidHash: await sha256hex(C.clientId), contact: C.contact });
  }

  // ---------- Trang quản trị (chỉ quản trị viên) ----------
  if (p === '/admin' || p === '/admin/') return a === 'admin' ? html(adminPage({ email: S.email })) : redirect('/');
  if (p.startsWith('/api/admin/')) {
    if (a !== 'admin') return json({ message: 'Chỉ quản trị viên mới dùng được chức năng này' }, 403);
    const data = async () => ({
      users: (await listUsers()).sort((x, y) => (y.addedAt || 0) - (x.addedAt || 0)),
      requests: (await listRequests()).filter(r => !C.admins.includes(r.email)),
      admins: C.admins
    });
    if (p === '/api/admin/data' && req.method === 'GET') {
      const d = await data();
      // bỏ các yêu cầu của người đã được thêm vào danh sách
      const have = new Set(d.users.map(u => u.email));
      d.requests = d.requests.filter(r => !have.has(r.email));
      return json(d);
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
        const u = await getUser(e);
        if (b.op === 'add') {
          await putUser({ email: e, note: note || u?.note || '', status: 'active', addedAt: u?.addedAt || Date.now(), addedBy: S.email, lastSeen: u?.lastSeen || 0, name: u?.name || '' });
          await deleteRequest(e).catch(() => {});
          msg = emails.length > 1 ? `Đã cho phép ${emails.length} tài khoản` : `Đã cho phép ${e} dùng ứng dụng`;
        } else if (b.op === 'block' || b.op === 'unblock') {
          if (!u) continue;
          await putUser({ ...u, status: b.op === 'block' ? 'blocked' : 'active' });
          msg = b.op === 'block' ? `Đã khoá ${e}` : `Đã mở khoá ${e}`;
        } else if (b.op === 'note') {
          if (!u) continue;
          await putUser({ ...u, note }); msg = 'Đã lưu ghi chú';
        } else if (b.op === 'delete') {
          await deleteUser(e); msg = `Đã xoá ${e} khỏi danh sách`;
        } else if (b.op === 'reject') {
          await deleteRequest(e); msg = `Đã bỏ qua yêu cầu của ${e}`;
        } else return json({ message: 'Thao tác không hợp lệ' }, 400);
      }
      const d = await data();
      const have = new Set(d.users.map(u => u.email));
      d.requests = d.requests.filter(r => !have.has(r.email));
      return json({ ok: true, message: msg || 'Không có thay đổi', data: d });
    }
    return json({ message: 'Không tìm thấy' }, 404);
  }

  // Đã được phép → phục vụ ứng dụng như bình thường (file tĩnh, chuyển tiếp vdict…)
  const res = await context.next();
  if ((res.headers.get('content-type') || '').includes('text/html')) {
    const h = new Headers(res.headers); h.set('cache-control', 'no-store');
    return new Response(res.body, { status: res.status, headers: h });
  }
  return res;
}

export const config = {
  path: '/*',
  excludedPath: ['/icons/*', '/manifest.webmanifest', '/favicon.ico']
};
