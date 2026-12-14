// Trang đăng nhập và trang quản trị người dùng (server trả về).
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const BASE_CSS = `
:root{--bg:#f6f7fb;--surface:#fff;--surface-2:#f1f3f9;--text:#111827;--muted:#6b7280;--border:#e5e7eb;--primary:#4f46e5;--primary-soft:#eef2ff;
  --danger:#dc2626;--danger-soft:#fef2f2;--success:#059669;--success-soft:#ecfdf5;--warn:#b45309;--warn-soft:#fffbeb;--shadow:0 1px 2px rgba(16,24,40,.06),0 8px 24px rgba(16,24,40,.06)}
@media (prefers-color-scheme:dark){:root{--bg:#0f1220;--surface:#171b2e;--surface-2:#1f2440;--text:#e8eaf3;--muted:#9aa3b8;--border:#2a3052;--primary:#8b8cf8;--primary-soft:#262a52;
  --danger:#f87171;--danger-soft:#3a1d24;--success:#34d399;--success-soft:#123329;--warn:#fbbf24;--warn-soft:#3a2f12}}
*{box-sizing:border-box}
body{margin:0;font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--text)}
a{color:var(--primary)}
.card{background:var(--surface);border:1px solid var(--border);border-radius:18px;box-shadow:var(--shadow)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--border);background:var(--surface);color:var(--text);border-radius:10px;padding:8px 14px;font:inherit;font-weight:600;cursor:pointer}
.btn:hover{border-color:var(--primary)}
.btn.primary{background:var(--primary);border-color:var(--primary);color:#fff}
.btn.danger{color:var(--danger);border-color:color-mix(in srgb,var(--danger) 40%,var(--border))}
.btn.sm{padding:5px 10px;font-size:13px}
.muted{color:var(--muted)}.small{font-size:13px}
`;

export function contactHTML(contact) {
  const parts = [];
  if (contact.email) parts.push(`Email: <a href="mailto:${esc(contact.email)}">${esc(contact.email)}</a>`);
  if (contact.zalo) parts.push(`Zalo: <a href="https://zalo.me/${esc(contact.zalo.replace(/\D/g, ''))}" target="_blank" rel="noopener">${esc(contact.zalo)}</a>`);
  return parts.join(', ') || 'quản trị viên';
}

export function loginPage({ clientId, contact, next, notice }) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Đăng nhập VocabNote</title><link rel="icon" href="/icons/icon.svg"><meta name="robots" content="noindex">
<style>${BASE_CSS}
.wrap{min-height:100dvh;display:grid;place-items:center;padding:16px}
.login{max-width:440px;width:100%;padding:28px 24px;text-align:center;display:flex;flex-direction:column;gap:14px;align-items:center}
.login h1{margin:4px 0 0;font-size:22px}
.login p{margin:0}
#gbtn{min-height:44px;display:flex;justify-content:center}
.msg{width:100%;text-align:left;padding:12px 14px;border-radius:12px;font-size:14px;line-height:1.55;display:none}
.msg.show{display:block}
.msg.err{background:var(--danger-soft);color:var(--text);border:1px solid color-mix(in srgb,var(--danger) 35%,var(--border))}
.msg.err b.t{color:var(--danger)}
.msg.info{background:var(--primary-soft)}
.contact{font-size:13px;color:var(--muted)}
.steps{width:100%;text-align:left;font-size:13px;color:var(--muted);background:var(--surface-2);border-radius:12px;padding:10px 14px}
.steps ol{margin:4px 0 0;padding-left:18px}
</style></head><body><div class="wrap"><main class="card login">
<img src="/icons/icon.svg" width="56" height="56" alt="">
<h1>Đăng nhập VocabNote</h1>
<p class="muted">Ứng dụng chỉ dành cho tài khoản đã được đăng ký. Hãy đăng nhập bằng tài khoản Google bạn đã đăng ký.</p>
<div id="gbtn"></div>
<div id="msg" class="msg ${notice ? 'show info' : ''}" role="alert">${notice ? esc(notice) : ''}</div>
<div class="steps"><b>Chưa có tài khoản?</b><ol><li>Gửi địa chỉ Gmail của bạn cho quản trị viên.</li><li>Khi được duyệt, đăng nhập lại tại trang này.</li></ol></div>
<p class="contact">Liên hệ: ${contactHTML(contact)}</p>
</main></div>
<script>
const CLIENT_ID = ${JSON.stringify(clientId)}, NEXT = ${JSON.stringify(next || '/')}, CONTACT = ${JSON.stringify(contactHTML(contact))};
const msg = (html, cls) => { const m = document.getElementById('msg'); m.className = 'msg show ' + cls; m.innerHTML = html; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function onCredential(res) {
  msg('Đang kiểm tra tài khoản…', 'info');
  try {
    const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credential: res.credential, next: NEXT }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) { msg('Đăng nhập thành công. Đang mở ứng dụng…', 'info'); location.replace(j.next || '/'); return; }
    if (j.code === 'unregistered') msg('<b class="t">Bạn chưa đăng ký tài khoản vào ứng dụng.</b><br>Tài khoản <b>' + esc(j.email) + '</b> chưa được cấp quyền. Vui lòng liên hệ: ' + CONTACT + '.<br><span class="muted">Yêu cầu của bạn đã được ghi lại để quản trị viên duyệt. Bạn có thể đăng nhập bằng tài khoản Google khác ở nút phía trên.</span>', 'err');
    else if (j.code === 'blocked') msg('<b class="t">Tài khoản đang bị tạm khoá.</b><br>Tài khoản <b>' + esc(j.email) + '</b> đã bị quản trị viên tạm khoá. Vui lòng liên hệ: ' + CONTACT + '.', 'err');
    else msg('<b class="t">Không đăng nhập được.</b><br>' + esc(j.message || ('Lỗi ' + r.status)) + '<br>Nếu lỗi lặp lại, vui lòng liên hệ: ' + CONTACT + '.', 'err');
  } catch (e) { msg('<b class="t">Không kết nối được máy chủ.</b> Kiểm tra mạng rồi thử lại.', 'err'); }
}
function start() {
  if (!window.google?.accounts?.id) { msg('<b class="t">Không tải được nút đăng nhập Google.</b> Kiểm tra kết nối mạng, tắt trình chặn quảng cáo cho trang này rồi tải lại.', 'err'); return; }
  google.accounts.id.initialize({ client_id: CLIENT_ID, callback: onCredential, ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true, context: 'signin' });
  if (new URLSearchParams(location.search).has('logout')) google.accounts.id.disableAutoSelect();
  google.accounts.id.renderButton(document.getElementById('gbtn'), { theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', locale: 'vi', width: 280 });
}
</script>
<script src="https://accounts.google.com/gsi/client" async onload="start()" onerror="start()"></script>
</body></html>`;
}

export function setupPage(missing) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chưa cấu hình VocabNote</title>
<style>${BASE_CSS}.wrap{min-height:100dvh;display:grid;place-items:center;padding:16px}.box{max-width:560px;padding:24px}code{background:var(--surface-2);padding:1px 6px;border-radius:6px}</style></head>
<body><div class="wrap"><div class="card box"><h1>Ứng dụng chưa được cấu hình</h1>
<p>Quản trị viên cần khai báo các biến sau trong <b>Cloudflare → Workers &amp; Pages → vocab-app → Settings → Variables and Secrets</b>, rồi deploy lại:</p>
<ul>${missing.map(m => `<li><code>${esc(m)}</code></li>`).join('')}</ul>
<p class="muted small">Xem hướng dẫn trong README của ứng dụng (mục “Cổng kiểm tra người dùng trên server”).</p></div></div></body></html>`;
}

export function adminPage({ email, origin }) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Quản trị người dùng · VocabNote</title><link rel="icon" href="/icons/icon.svg"><meta name="robots" content="noindex">
<style>${BASE_CSS}
header{position:sticky;top:0;z-index:5;background:var(--surface);border-bottom:1px solid var(--border)}
.hd{max-width:1000px;margin:0 auto;padding:12px 16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.hd h1{font-size:18px;margin:0;flex:1;display:flex;align-items:center;gap:10px}
main{max-width:1000px;margin:0 auto;padding:16px;display:flex;flex-direction:column;gap:16px}
section.card{padding:16px 18px}
section h2{margin:0 0 10px;font-size:16px}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.stat{padding:12px 14px;border-radius:14px;background:var(--surface);border:1px solid var(--border)}
.stat b{display:block;font-size:24px}.stat span{font-size:13px;color:var(--muted)}
.add{display:grid;grid-template-columns:1fr 220px;gap:10px;align-items:start}
textarea,input[type=text],input[type=search]{width:100%;border:1.5px solid var(--border);border-radius:10px;padding:9px 11px;font:inherit;background:var(--surface);color:var(--text)}
textarea{min-height:76px;resize:vertical}
.tbl{width:100%;border-collapse:collapse;font-size:14px}
.tbl th,.tbl td{padding:9px 8px;border-bottom:1px solid var(--border);text-align:left;vertical-align:middle}
.tbl th{font-size:12px;text-transform:uppercase;letter-spacing:.03em;color:var(--muted);font-weight:700}
.tbl td.em{font-weight:600;word-break:break-all}
.pill{display:inline-block;font-size:12px;font-weight:700;padding:2px 9px;border-radius:99px}
.pill.active{background:var(--success-soft);color:var(--success)}.pill.blocked{background:var(--danger-soft);color:var(--danger)}.pill.admin{background:var(--primary-soft);color:var(--primary)}
.acts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.req{border-left:4px solid var(--warn)}
.empty{color:var(--muted);font-size:14px;padding:6px 0}
.toolbar{display:flex;gap:10px;align-items:center;margin-bottom:8px;flex-wrap:wrap}
.toolbar input{max-width:320px}
#toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:#111827;color:#fff;padding:10px 16px;border-radius:12px;font-size:14px;opacity:0;transition:opacity .2s;pointer-events:none;max-width:calc(100% - 32px)}
#toast.show{opacity:1}
.note{font-size:13px;color:var(--muted)}
.imp textarea{min-height:110px;font:12px/1.4 ui-monospace,Consolas,monospace}
.imp details{margin-top:8px}.imp summary{cursor:pointer;font-weight:600;font-size:14px}
.imp ol{margin:6px 0 0;padding-left:20px}
.cid-cur{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 12px;border-radius:12px;background:var(--surface-2);font:13px/1.4 ui-monospace,Consolas,monospace;word-break:break-all}
.cid-cur code{flex:1;min-width:200px}
.cid-cur .btn{font:600 13px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.cid-new{display:grid;grid-template-columns:1fr auto;gap:10px;margin-top:12px}
#cidTest{margin-top:12px;padding:12px 14px;border-radius:12px;border:1px dashed var(--primary);background:var(--primary-soft);display:none}
#cidTest.show{display:block}
#cidTest .gb{min-height:44px;margin-top:8px}
.warnbox{margin-top:10px;padding:10px 12px;border-radius:12px;background:var(--warn-soft);font-size:13px;line-height:1.55}
.guide ol,.guide ul{margin:4px 0 8px;padding-left:20px;font-size:14px}.guide h4{margin:12px 0 4px;font-size:14px}
@media (max-width:700px){.stats{grid-template-columns:repeat(2,1fr)}.add{grid-template-columns:1fr}
  .tbl thead{display:none}.tbl tr{display:grid;grid-template-columns:1fr auto;gap:2px 8px;padding:10px 0;border-bottom:1px solid var(--border)}
  .tbl td{border:0;padding:2px 0}.tbl td.acts-c{grid-column:1/-1}.acts{justify-content:flex-start}.tbl td[data-l]::before{content:attr(data-l) ": ";color:var(--muted);font-size:12px}}
</style></head><body>
<header><div class="hd"><h1><img src="/icons/icon.svg" width="28" height="28" alt="">Quản trị người dùng</h1>
  <span class="small muted">${esc(email)}</span><a class="btn sm" href="/">Mở ứng dụng</a><button class="btn sm" id="logout">Đăng xuất</button></div></header>
<main>
  <div class="stats" id="stats"></div>
  <section class="card req" id="reqBox"><h2>Yêu cầu chờ duyệt</h2><p class="note">Những tài khoản Google chưa đăng ký đã thử đăng nhập. Bấm <b>Duyệt</b> để cho phép dùng ứng dụng.</p><div id="reqs"></div></section>
  <section class="card"><h2>Thêm người dùng</h2>
    <div class="add"><textarea id="newEmails" placeholder="Nhập địa chỉ Gmail, mỗi dòng một địa chỉ (hoặc cách nhau bằng dấu phẩy)"></textarea>
      <div style="display:flex;flex-direction:column;gap:8px"><input type="text" id="newNote" placeholder="Ghi chú (tên, lớp, Zalo…)"><button class="btn primary" id="addBtn">Thêm &amp; cho phép dùng</button></div></div>
    <p class="note">Người được thêm có thể đăng nhập ngay. Thay đổi có hiệu lực với người đang dùng trong khoảng 1 phút.</p></section>
  <section class="card"><h2>Danh sách người dùng</h2>
    <div class="toolbar"><input type="search" id="q" placeholder="Tìm email hoặc ghi chú…"><span class="small muted" id="count"></span></div>
    <table class="tbl"><thead><tr><th>Email</th><th>Ghi chú</th><th>Trạng thái</th><th>Ngày thêm</th><th>Lần mở gần nhất</th><th></th></tr></thead><tbody id="users"></tbody></table></section>
  <section class="card" id="cidBox"><h2>Mã kết nối Google (Client ID)</h2>
    <p class="note">Mã này dùng để đăng nhập Google và kết nối Google Drive. Người dùng <b>không cần nhập</b>: sau khi đăng nhập và được duyệt, ứng dụng tự nhận mã từ máy chủ. Chỉ quản trị viên xem và đổi được mã tại đây.</p>
    <div class="cid-cur"><code id="cidShow">…</code><button class="btn sm" id="cidEye">Hiện mã</button><button class="btn sm" id="cidCopy">Sao chép</button></div>
    <p class="note" id="cidSrc"></p>
    <details><summary><b>Đổi mã kết nối</b></summary>
      <div class="cid-new"><input type="text" id="cidNew" placeholder="1234567890-xxxx.apps.googleusercontent.com" spellcheck="false" autocomplete="off"><button class="btn primary" id="cidCheck">Kiểm tra mã</button></div>
      <div id="cidTest"><b>Bước xác nhận:</b> đăng nhập Google bằng chính tài khoản quản trị của bạn qua nút dưới đây (nút này dùng <b>mã mới</b>). Đăng nhập được nghĩa là mã đúng và đã khai báo địa chỉ <code>${esc(origin)}</code>, khi đó mã mới mới được lưu.
        <div class="gb" id="cidGbtn"></div><div class="small" id="cidTestMsg"></div></div>
      <div class="warnbox">⚠️ Chỉ đổi khi thật cần. Quyền Google Drive của ứng dụng (drive.file) gắn với <b>dự án Google Cloud</b>: nếu mã mới thuộc <b>dự án khác</b>, ứng dụng sẽ không thấy file dữ liệu cũ trong Drive của người dùng và sẽ tạo file mới. Nên tạo thêm Client ID trong <b>cùng dự án</b> cũ.</div>
      <div style="margin-top:10px" id="cidResetWrap"><button class="btn sm danger" id="cidReset">Dùng lại mã mặc định của máy chủ</button></div>
    </details>
    <details class="guide"><summary><b>Hướng dẫn tạo mã trong Google Cloud</b></summary>
      <ol><li>Mở <a href="https://console.cloud.google.com/" target="_blank" rel="noopener">Google Cloud Console</a>, chọn (hoặc tạo) dự án.</li>
        <li><b>APIs &amp; Services → Library</b>: bật <b>Google Drive API</b>.</li>
        <li><b>OAuth consent screen</b> (Google Auth Platform): loại <b>External</b>; ở <b>Data Access</b> thêm quyền <code>drive.file</code>, <code>openid</code>, <code>userinfo.email</code>, <code>userinfo.profile</code>; ở <b>Audience</b> thêm Test users hoặc bấm <b>Publish app</b>.</li>
        <li><b>Clients → Create client</b> → loại <b>Web application</b>. Ô <b>Authorized JavaScript origins</b> nhập đúng <code>${esc(origin)}</code> (không có dấu / ở cuối). Ô redirect URIs để trống.</li>
        <li>Sao chép Client ID, dán vào ô <b>Đổi mã kết nối</b> ở trên. Không cần và không bao giờ dán <i>Client secret</i>.</li>
        <li>Mã mới có thể cần 5 phút đến vài giờ để Google kích hoạt.</li></ol></details>
  </section>
  <section class="card imp"><h2>Sao lưu &amp; chuyển danh sách người dùng</h2>
    <div class="toolbar"><a class="btn sm" href="/api/admin/data?download=1">Tải danh sách về máy (JSON)</a>
      <label class="btn sm">Nhập từ file…<input type="file" id="impFile" accept=".json,application/json" hidden></label></div>
    <p class="note">Tải về để sao lưu. Nhập danh sách sẽ <b>thêm hoặc cập nhật</b> người dùng, không xoá ai đang có.</p>
    <details><summary>Dán nội dung danh sách để nhập</summary>
      <p class="note">Dán nội dung file danh sách (JSON) đã tải về, rồi bấm <b>Nhập danh sách</b>.</p>
      <textarea id="impText" placeholder='{"users":[…],"requests":[…],"admins":[…]}'></textarea>
      <div style="margin-top:8px"><button class="btn primary sm" id="impBtn">Nhập danh sách</button></div></details></section>
  <p class="note">Quản trị viên được khai báo trong biến <code>ADMIN_EMAILS</code> của Worker trên Cloudflare và luôn được phép dùng ứng dụng. Dữ liệu từ vựng của mỗi người nằm trong Google Drive riêng của họ; trang này chỉ quản lý quyền đăng nhập.</p>
</main><div id="toast"></div>
<script>
let D = { users: [], requests: [], admins: [] };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = t => t ? new Date(t).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600); };
async function load() {
  const r = await fetch('/api/admin/data', { cache: 'no-store' });
  if (r.status === 401 || r.status === 403) { location.replace('/login?next=/admin'); return; }
  D = await r.json(); render();
}
async function act(op, emails, note) {
  const r = await fetch('/api/admin/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op, emails, note }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { toast(j.message || ('Lỗi ' + r.status)); return false; }
  toast(j.message || 'Đã lưu'); D = j.data || D; render(); return true;
}
function render() {
  const act_ = D.users.filter(u => u.status === 'active').length, blk = D.users.filter(u => u.status === 'blocked').length;
  $('#stats').innerHTML = [['Người dùng', D.users.length], ['Đang được dùng', act_], ['Đã khoá', blk], ['Chờ duyệt', D.requests.length]].map(([l, n]) => '<div class="stat"><b>' + n + '</b><span>' + l + '</span></div>').join('');
  $('#reqBox').style.display = D.requests.length ? '' : 'none';
  $('#reqs').innerHTML = '<table class="tbl"><tbody>' + D.requests.sort((a, b) => b.at - a.at).map(r => '<tr><td class="em">' + esc(r.email) + (r.name ? '<div class="small muted">' + esc(r.name) + '</div>' : '') + '</td><td data-l="Lần thử gần nhất">' + fmt(r.at) + ' · ' + r.count + ' lần</td><td class="acts-c"><div class="acts"><button class="btn sm primary" data-op="approve" data-e="' + esc(r.email) + '" data-n="' + esc(r.name || '') + '">Duyệt</button><button class="btn sm" data-op="reject" data-e="' + esc(r.email) + '">Bỏ qua</button></div></td></tr>').join('') + '</tbody></table>';
  const q = $('#q').value.trim().toLowerCase();
  const admins = D.admins.map(e => ({ email: e, admin: true, status: 'active' }));
  const rows = [...admins, ...D.users.filter(u => !D.admins.includes(u.email))].filter(u => !q || u.email.includes(q) || (u.note || '').toLowerCase().includes(q));
  $('#count').textContent = rows.length + ' tài khoản';
  $('#users').innerHTML = rows.map(u => '<tr><td class="em">' + esc(u.email) + '</td><td data-l="Ghi chú">' + esc(u.note || (u.admin ? '' : '—')) + '</td><td>' + (u.admin ? '<span class="pill admin">Quản trị</span>' : u.status === 'blocked' ? '<span class="pill blocked">Đã khoá</span>' : '<span class="pill active">Được dùng</span>') + '</td><td data-l="Ngày thêm">' + (u.admin ? '—' : fmt(u.addedAt)) + '</td><td data-l="Lần mở gần nhất">' + fmt(u.lastSeen) + '</td><td class="acts-c">' + (u.admin ? '' : '<div class="acts">' +
    (u.status === 'blocked' ? '<button class="btn sm" data-op="unblock" data-e="' + esc(u.email) + '">Mở khoá</button>' : '<button class="btn sm danger" data-op="block" data-e="' + esc(u.email) + '">Khoá</button>') +
    '<button class="btn sm" data-op="note" data-e="' + esc(u.email) + '">Ghi chú</button><button class="btn sm danger" data-op="delete" data-e="' + esc(u.email) + '">Xoá</button></div>') + '</td></tr>').join('') || '<tr><td class="empty" colspan="6">Chưa có người dùng nào.</td></tr>';
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-op]'); if (!b) return;
  const op = b.dataset.op, em = b.dataset.e;
  if (op === 'delete' && !confirm('Xoá ' + em + ' khỏi danh sách?\\nNgười này sẽ không đăng nhập được nữa. Dữ liệu từ vựng trong Google Drive của họ vẫn còn nguyên.')) return;
  if (op === 'block' && !confirm('Tạm khoá ' + em + '?\\nNgười này sẽ không mở được ứng dụng (có hiệu lực trong khoảng 1 phút).')) return;
  if (op === 'note') { const u = D.users.find(x => x.email === em); const n = prompt('Ghi chú cho ' + em, u?.note || ''); if (n === null) return; return act('note', [em], n); }
  if (op === 'approve') return act('add', [em], b.dataset.n || '');
  act(op, [em]);
});
$('#addBtn').onclick = async () => {
  const emails = $('#newEmails').value.split(/[\\s,;]+/).map(s => s.trim()).filter(Boolean);
  if (!emails.length) { toast('Hãy nhập ít nhất một địa chỉ Gmail'); $('#newEmails').focus(); return; }
  if (await act('add', emails, $('#newNote').value.trim())) { $('#newEmails').value = ''; $('#newNote').value = ''; }
};
$('#q').oninput = render;
async function importText(text) {
  let body; try { body = JSON.parse(text); } catch { toast('Nội dung không phải JSON hợp lệ'); return; }
  const r = await fetch('/api/admin/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { toast(j.message || ('Lỗi ' + r.status)); return; }
  toast(j.message || 'Đã nhập'); D = j.data || D; render(); $('#impText').value = '';
}
$('#impBtn').onclick = () => { const t = $('#impText').value.trim(); if (!t) { toast('Hãy dán nội dung danh sách vào ô trước'); $('#impText').focus(); return; } importText(t); };
$('#impFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) importText(await f.text()); };
$('#logout').onclick = async () => { await fetch('/api/auth/logout', { method: 'POST' }); location.replace('/login?logout=1'); };
// ---------- Mã kết nối Google (Client ID) ----------
let CID = null, cidShown = false, gisP = null;
const validCid = v => /^[0-9]+-[a-z0-9_]+\.apps\.googleusercontent\.com$/i.test(v);
async function loadCid(reveal) {
  const r = await fetch('/api/admin/client' + (reveal ? '?reveal=1' : ''), { cache: 'no-store' });
  if (!r.ok) return;
  CID = await r.json(); cidShown = !!reveal; renderCid();
}
function renderCid() {
  $('#cidShow').textContent = cidShown && CID.clientId ? CID.clientId : CID.masked;
  $('#cidEye').textContent = cidShown ? 'Ẩn mã' : 'Hiện mã';
  $('#cidSrc').innerHTML = CID.source === 'admin'
    ? 'Đang dùng mã do quản trị viên đặt' + (CID.by ? ' (' + esc(CID.by) + (CID.at ? ', ' + fmt(CID.at) : '') + ')' : '') + '.'
    : 'Đang dùng mã mặc định của máy chủ (biến <code>GOOGLE_CLIENT_ID</code> của Worker).';
  $('#cidResetWrap').style.display = CID.source === 'admin' && CID.envSet ? '' : 'none';
}
$('#cidEye').onclick = () => cidShown ? (cidShown = false, renderCid()) : loadCid(true);
$('#cidCopy').onclick = async () => { const r = await fetch('/api/admin/client?reveal=1', { cache: 'no-store' }); const j = await r.json().catch(() => ({})); if (j.clientId) navigator.clipboard?.writeText(j.clientId).then(() => toast('Đã sao chép mã kết nối'), () => toast('Không sao chép được')); };
const gis = () => gisP ||= new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = res; s.onerror = () => { gisP = null; rej(new Error('Không tải được thư viện Google')); }; document.head.appendChild(s); });
$('#cidCheck').onclick = async () => {
  const v = $('#cidNew').value.trim();
  if (!validCid(v)) { toast('Mã chưa đúng dạng 1234567890-xxxx.apps.googleusercontent.com'); $('#cidNew').focus(); return; }
  if (CID && v === CID.clientId) { toast('Đây là mã đang dùng'); return; }
  try { await gis(); } catch (e) { toast(e.message); return; }
  $('#cidTest').classList.add('show'); $('#cidTestMsg').textContent = ''; $('#cidGbtn').innerHTML = '';
  google.accounts.id.initialize({ client_id: v, ux_mode: 'popup', auto_select: false, context: 'signin', callback: async res => {
    $('#cidTestMsg').textContent = 'Đang lưu…';
    const r = await fetch('/api/admin/client', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId: v, credential: res.credential }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { $('#cidTestMsg').textContent = j.message || ('Lỗi ' + r.status); return; }
    toast(j.message || 'Đã lưu mã mới'); $('#cidNew').value = ''; $('#cidTest').classList.remove('show'); CID = j.data; cidShown = false; renderCid();
  } });
  google.accounts.id.renderButton($('#cidGbtn'), { theme: 'outline', size: 'large', text: 'continue_with', locale: 'vi' });
  $('#cidTestMsg').textContent = 'Nếu nút không hiện hoặc Google báo lỗi (invalid_client, origin_mismatch…), mã chưa dùng được: kiểm tra lại mã và địa chỉ trang trong Google Cloud.';
};
$('#cidReset').onclick = async () => {
  if (!confirm('Bỏ mã do quản trị viên đặt và dùng lại mã mặc định của máy chủ (biến GOOGLE_CLIENT_ID)?')) return;
  const r = await fetch('/api/admin/client', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reset: true }) });
  const j = await r.json().catch(() => ({}));
  toast(j.message || ('Lỗi ' + r.status)); if (r.ok) { CID = j.data; cidShown = false; renderCid(); }
};
loadCid(false);
load();
</script></body></html>`;
}
