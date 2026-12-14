/* =========================================================
   VocabNote – Học qua hình ảnh, video
   · Thông tin từ (đọc to, thu âm so sánh), mỗi nghĩa một hình ảnh
   · Đặt câu theo hình: gõ phím / viết tay / nói
   · Dịch nghĩa câu, thu âm & so sánh, kiểm tra ngữ pháp + cách dùng từ trong câu
   · Mở video: YouGlish, YouTube
   Dùng các hàm chung trong app.js và learn.js (Store, TTS, Rec, makePad, recognizeInk, ltVi…).
   ========================================================= */

Object.assign(ICONS, {
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  video: '<rect x="2" y="5" width="15" height="14" rx="2"/><path d="m17 10 5-3v10l-5-3z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/>',
  translate: '<path d="M4 5h8M8 3v2M5.5 11c2-1.5 3.5-3.5 4-6M6 9c1 2 3 3.5 5 4"/><path d="m13 21 4-9 4 9M14.5 18h5"/>'
});
Object.assign(VIEWS, {
  visual: { title: 'Học qua hình ảnh, video', icon: 'image', label: 'Hình ảnh', render: renderVisual, nav: false, parent: 'study', noFab: true }
});

const Vis = { ids: [], idx: 0, sense: 0, mode: 'type', text: '', vi: '', result: null, trans: null, pad: null, hwTimer: 0, rec: null, listening: false, bigPad: false, pick: null };
const MAX_SENSES = 8;

/* ---------- Dữ liệu: nghĩa & hình ---------- */
function visSenses(w) {
  const lines = String(w.meaning || '').split('\n').map(s => s.trim()).filter(Boolean);
  return (lines.length ? lines : ['']).slice(0, MAX_SENSES);
}
function visPic(w, i) {
  const ss = visSenses(w), s = ss[i], pics = w.pics || [];
  return pics.find(p => p.sense === s) || pics.find(p => p.i === i && !ss.includes(p.sense)) || null;
}
function visSetPic(w, i, pic) {
  const s = visSenses(w)[i];
  w.pics = (w.pics || []).filter(p => p.sense !== s && p.i !== i);
  if (pic) w.pics.push({ sense: s, i, url: pic.url, thumb: pic.thumb || '', title: pic.title || '', by: pic.by || '', lic: pic.lic || '', link: pic.link || '', src: pic.src || '' });
  Store.upsert(w);
}
function visWord() {
  Vis.ids = Vis.ids.filter(id => Store.byId(id));
  if (!Vis.ids.length) Vis.ids = shuffle(wordPool()).map(w => w.id);
  if (Vis.idx >= Vis.ids.length) Vis.idx = 0;
  return Vis.ids.length ? Store.byId(Vis.ids[Vis.idx]) : null;
}
function visReset() {
  if (Vis.listening) Vis.rec?.stop();
  Object.assign(Vis, { sense: 0, text: '', vi: '', result: null, trans: null, ai: null });
}
function visStart(ids) { Vis.ids = ids; Vis.idx = 0; visReset(); go('visual'); }

/* ---------- Video ---------- */
function visVideoLinks(w) {
  const word = w.word.trim(), q = encodeURIComponent(word), acc = Store.settings.accent === 'en-GB' ? 'uk' : 'us';
  const yt = s => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(s);
  return [
    [`https://youglish.com/pronounce/${q}/english/${acc}`, 'YouGlish', 'Nghe người bản xứ nói từ này trong video thật'],
    [yt(`${word} meaning`), 'YouTube: nghĩa & cách dùng', 'Video giải thích nghĩa của từ'],
    [yt(`how to pronounce ${word}`), 'YouTube: cách phát âm', 'Video hướng dẫn phát âm'],
    [yt(`"${word}" in a sentence`), 'YouTube: câu ví dụ', 'Video có từ này trong câu']
  ].map(([href, t, s]) => `<a class="vid-link" href="${esc(href)}" target="_blank" rel="noopener"><span class="vl-ic">${icon('video')}</span><span><b>${esc(t)}</b><small>${esc(s)}</small></span></a>`).join('');
}

/* ---------- Tìm ảnh (Openverse, Wikimedia Commons: ảnh giấy phép mở, không cần khoá API) ---------- */
const stripTags = s => String(s).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
async function searchOpenverse(q) {
  const r = await fetch('https://api.openverse.org/v1/images/?' + new URLSearchParams({ q, page_size: '18', mature: 'false' }));
  if (!r.ok) throw new Error('openverse ' + r.status);
  const j = await r.json();
  const lic = x => !x.license ? '' : x.license === 'cc0' ? 'CC0' : x.license === 'pdm' ? 'Public domain' : `CC ${x.license.toUpperCase()}${x.license_version ? ' ' + x.license_version : ''}`;
  return (j.results || []).filter(x => x.url).map(x => ({ url: x.url, thumb: x.thumbnail || x.url, title: x.title || '', by: x.creator || '', lic: lic(x), link: x.foreign_landing_url || '', src: 'Openverse' }));
}
async function searchWikimedia(q) {
  const r = await fetch('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({
    action: 'query', generator: 'search', gsrsearch: 'filetype:bitmap ' + q, gsrnamespace: '6', gsrlimit: '18',
    prop: 'imageinfo', iiprop: 'url|extmetadata', iiextmetadatafilter: 'Artist|LicenseShortName', iiurlwidth: '640', format: 'json', origin: '*'
  }));
  if (!r.ok) throw new Error('wikimedia ' + r.status);
  const j = await r.json();
  return Object.values(j.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0)).map(p => {
    const ii = p.imageinfo?.[0]; if (!ii) return null;
    const md = ii.extmetadata || {};
    return { url: ii.thumburl || ii.url, thumb: ii.thumburl || ii.url, title: String(p.title || '').replace(/^File:/, '').replace(/\.\w+$/, ''),
      by: stripTags(md.Artist?.value || ''), lic: stripTags(md.LicenseShortName?.value || ''), link: ii.descriptionurl || '', src: 'Wikimedia Commons' };
  }).filter(Boolean);
}
async function visSearch() {
  const P = Vis.pick; if (!P) return;
  const q = ($('#vpQ')?.value || P.q).trim(); P.q = q;
  if (!q) { toast('Hãy nhập từ khoá tiếng Anh'); return; }
  Object.assign(P, { loading: true, err: '', items: [] }); visPickRender();
  const order = P.src === 'wiki' ? [searchWikimedia, searchOpenverse] : [searchOpenverse, searchWikimedia];
  for (const fn of order) {
    try { P.items = await fn(q); if (P.items.length) break; } catch { /* thử nguồn còn lại */ }
  }
  if (Vis.pick !== P) return;
  P.loading = false;
  if (!P.items.length) P.err = 'Không tìm thấy ảnh phù hợp (hoặc chưa có mạng). Hãy thử từ khoá khác, dán link ảnh, hoặc tải ảnh từ máy.';
  visPickRender();
}
/* Bối cảnh chọn hình: từ đang xem ở "Học qua hình ảnh" (mặc định) hoặc khung Thêm / Sửa từ vựng (app.js) */
function visCtx(i) {
  const w = visWord(); if (!w) return null;
  return { word: w.word, sense: visSenses(w)[i] || '', cur: () => visPic(visWord(), i), apply: pic => visSetPic(visWord(), i, pic), done: () => renderVisual() };
}
function visApply(P, pic) {
  P.ctx.apply(pic);
  $('#visPickDlg')?.close();
  toast(pic ? 'Đã gắn hình cho nghĩa ' + (P.i + 1) : 'Đã bỏ hình', pic ? 'success' : undefined);
  P.ctx.done?.();
}
function visOpenPicker(i, ctx = visCtx(i)) {
  if (!ctx) return;
  // Từ khoá Google: nghĩa tiếng Việt của nghĩa đang chọn (ý đầu tiên, bỏ phần trong ngoặc)
  const vi = (ctx.sense || '').split(/[;\n]/)[0].replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  Vis.pick = { i, ctx, q: ctx.word.trim(), gq: vi || ctx.word.trim(), src: 'ov', items: [], loading: false, err: '', wentGoogle: false };
  let dlg = $('#visPickDlg');
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.id = 'visPickDlg'; dlg.className = 'dlg vis-dlg';
    document.body.appendChild(dlg);
    dlg.addEventListener('close', () => { Vis.pick = null; });
  }
  visPickRender();
  dlg.showModal();
  visSearch();
}
function visPickRender() {
  const dlg = $('#visPickDlg'), P = Vis.pick; if (!dlg || !P) return;
  const w = { word: P.ctx.word }, sense = P.ctx.sense, cur = P.ctx.cur();
  dlg.innerHTML = `<div class="dlg-head"><h2>Chọn hình cho nghĩa ${P.i + 1}</h2><button type="button" class="icon-btn" data-close aria-label="Đóng">${icon('x')}</button></div>
    <div class="dlg-body"><p class="vp-sense"><b>${esc(w.word)}</b>${sense ? ` · ${esc(sense)}` : ''}</p>
    <section class="vp-google ${P.wentGoogle ? 'back' : ''}">
      <div class="vg-head">${icon('search', 'sm')}<b>Tìm trên Google Hình ảnh</b><span class="tiny muted">theo nghĩa tiếng Việt</span></div>
      <div class="vp-row"><input type="search" id="vpGq" value="${esc(P.gq)}" aria-label="Từ khoá tìm trên Google Hình ảnh" enterkeyhint="go">
        <button type="button" class="btn primary" data-v="pk-google">${icon('ext', 'sm')}Mở Google Hình ảnh</button></div>
      <ol class="vg-steps tiny">
        <li>Chọn hình ưng ý trên Google.</li>
        <li><b>Máy tính:</b> chuột phải vào hình → <b>Sao chép hình ảnh</b> (hoặc kéo hình thả vào khung bên dưới). <b>Điện thoại:</b> nhấn giữ hình → <b>Sao chép hình ảnh</b> / <b>Sao chép địa chỉ hình ảnh</b>.</li>
        <li>Quay lại đây, bấm <b>Dán hình</b> (hoặc nhấn <kbd>Ctrl</kbd>+<kbd>V</kbd>).</li>
      </ol>
      <div class="vp-drop" id="vpDrop">
        <button type="button" class="btn primary" data-v="pk-paste">${icon('check', 'sm')}Dán hình vào nghĩa ${P.i + 1}</button>
        <span class="tiny muted">hoặc kéo thả hình / nhấn <kbd>Ctrl</kbd>+<kbd>V</kbd> tại đây</span>
      </div>
    </section>
    <div class="vg-or tiny muted"><span>hoặc chọn ảnh giấy phép mở</span></div>
    <div class="vp-bar">
      <input type="search" id="vpQ" value="${esc(P.q)}" placeholder="Từ khoá tiếng Anh, ví dụ: river bank" aria-label="Từ khoá tìm ảnh" enterkeyhint="search">
      <select id="vpSrc" aria-label="Nguồn ảnh"><option value="ov" ${P.src === 'ov' ? 'selected' : ''}>Openverse</option><option value="wiki" ${P.src === 'wiki' ? 'selected' : ''}>Wikimedia Commons</option></select>
      <button type="button" class="btn primary" data-v="pk-search">${icon('search', 'sm')}Tìm ảnh</button>
    </div>
    <p class="tiny muted">Mẹo: thêm từ tiếng Anh mô tả đúng nghĩa để ảnh sát hơn, ví dụ “bank money”, “river bank”.</p>
    <div class="vp-grid" aria-live="polite">${P.loading ? '<p class="muted">Đang tìm ảnh…</p>'
      : P.err ? `<p class="err">${esc(P.err)}</p>`
      : P.items.map((x, k) => `<button type="button" class="vp-item" data-v="pk-choose" data-k="${k}" title="${esc(x.title)}${x.by ? ' – ' + esc(x.by) : ''}"><img src="${esc(x.thumb)}" alt="${esc(x.title)}" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')}</div>
    <div class="vp-own">
      <div class="vp-row"><input type="url" id="vpUrl" placeholder="Hoặc dán link ảnh (https://…)" aria-label="Link ảnh" enterkeyhint="done"><button type="button" class="btn" data-v="pk-url">${icon('link', 'sm')}Dùng link</button></div>
      <div class="vp-row"><label class="btn">${icon('upload', 'sm')}Tải ảnh từ máy / chụp ảnh<input type="file" id="vpFile" accept="image/*" hidden></label>
        ${cur ? `<button type="button" class="btn ghost danger" data-v="pk-remove">${icon('trash', 'sm')}Bỏ hình hiện tại</button>` : ''}</div>
      <p class="tiny muted">Ảnh tải từ máy được thu nhỏ rồi lưu cùng sổ từ vựng trong Google Drive của bạn. Ảnh tìm được thuộc tác giả của ảnh (giấy phép mở), ứng dụng chỉ lưu đường link.</p>
    </div></div>`;
  $('#vpQ').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); visSearch(); } });
  $('#vpSrc').onchange = e => { P.src = e.target.value; visSearch(); };
  $('#vpFile').onchange = e => { const f = e.target.files?.[0]; if (f) visUpload(f); };
  $('#vpUrl').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); visUseUrl(); } });
  $('#vpGq').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); visOpenGoogle(); } });
  const drop = $('#vpDrop');
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); visFromTransfer(e.dataTransfer); });
}
/* ---------- Google Hình ảnh: mở tab tìm theo nghĩa tiếng Việt, rồi dán / kéo thả hình đã chọn ---------- */
function visOpenGoogle() {
  const P = Vis.pick; if (!P) return;
  const q = ($('#vpGq')?.value || '').trim() || P.gq; P.gq = q;
  window.open('https://www.google.com/search?udm=2&hl=vi&q=' + encodeURIComponent(q), '_blank', 'noopener');
  P.wentGoogle = true; visPickRender();
}
// Link Google hay gặp: …/imgres?imgurl=<link thật>… → lấy link thật
function visCleanUrl(t) {
  t = String(t || '').trim().split(/\s+/)[0];
  try { const u = new URL(t); const real = u.searchParams.get('imgurl') || u.searchParams.get('mediaurl'); if (real) return real; } catch { /* không phải URL */ }
  return t;
}
async function visFromText(t) {
  const url = visCleanUrl(t);
  if (/^data:image\//i.test(url)) { const b = await (await fetch(url)).blob(); return visUpload(new File([b], 'google', { type: b.type })); }
  if (/^https?:\/\//i.test(url)) { $('#vpUrl').value = url; return visUseUrl(); }
  toast('Trong bộ nhớ tạm chưa có hình hay link ảnh. Trên Google, chuột phải (hoặc nhấn giữ) vào hình → Sao chép hình ảnh, rồi bấm lại.');
}
async function visFromTransfer(dt) {
  if (!dt) return;
  const f = [...(dt.files || [])].find(x => /^image\//.test(x.type));
  if (f) return visUpload(f);
  const html = dt.getData('text/html'), m = /<img[^>]+src=["']([^"']+)/i.exec(html || '');
  const t = dt.getData('text/uri-list') || (m && m[1].replace(/&amp;/g, '&')) || dt.getData('text/plain');
  if (t) return visFromText(t);
  toast('Chưa nhận được hình. Hãy kéo chính tấm hình (không phải chữ) vào khung.');
}
async function visPaste() {
  // 1) hình đã sao chép (Sao chép hình ảnh)  2) link ảnh đã sao chép
  try {
    if (navigator.clipboard?.read) {
      for (const it of await navigator.clipboard.read()) {
        const type = it.types.find(t => t.startsWith('image/'));
        if (type) { const b = await it.getType(type); return visUpload(new File([b], 'google', { type })); }
        if (it.types.includes('text/plain')) return visFromText(await (await it.getType('text/plain')).text());
      }
    } else if (navigator.clipboard?.readText) return visFromText(await navigator.clipboard.readText());
  } catch { /* trình duyệt không cho đọc bộ nhớ tạm */ }
  toast('Trình duyệt chưa cho đọc bộ nhớ tạm. Hãy nhấn Ctrl+V (điện thoại: nhấn giữ ô link → Dán).');
  $('#vpUrl')?.focus();
}
document.addEventListener('paste', e => {
  if (!Vis.pick || !$('#visPickDlg')?.open) return;
  if (e.target.id === 'vpQ' || e.target.id === 'vpGq') return;   // dán chữ vào ô tìm kiếm như bình thường
  const dt = e.clipboardData;
  const hasImg = [...(dt?.files || [])].some(x => /^image\//.test(x.type));
  const txt = dt?.getData('text/plain') || '';
  if (hasImg || /^(https?:|data:image)/i.test(visCleanUrl(txt))) { e.preventDefault(); visFromTransfer(dt); }
});
function loadImg(src) {
  return new Promise((res, rej) => { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.onload = () => res(im); im.onerror = () => rej(new Error('img')); im.src = src; });
}
async function visUpload(file) {
  const P = Vis.pick; if (!P) return;
  if (!/^image\//.test(file.type)) { toast('File này không phải là ảnh', 'error'); return; }
  const src = URL.createObjectURL(file);
  const fromGoogle = file.name === 'google';
  try {
    const im = await loadImg(src);
    const k = Math.min(1, 480 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(im, 0, 0, c.width, c.height);
    let url = c.toDataURL('image/jpeg', 0.72);
    if (url.length > 160000) url = c.toDataURL('image/jpeg', 0.5);
    visApply(P, fromGoogle ? { url, title: P.gq, src: 'Google Hình ảnh' } : { url, title: file.name.replace(/\.\w+$/, ''), src: 'Ảnh của bạn' });
  } catch { toast('Không đọc được ảnh này. Hãy thử ảnh JPG hoặc PNG khác.', 'error'); }
  finally { URL.revokeObjectURL(src); }
}
async function visUseUrl() {
  const P = Vis.pick; if (!P) return;
  const url = visCleanUrl($('#vpUrl')?.value || '');
  if (!/^https:\/\/\S+$/i.test(url)) { toast('Hãy dán link ảnh bắt đầu bằng https://'); return; }
  try { await loadImg(url); } catch { toast('Không mở được ảnh từ link này (trang gốc có thể chặn). Hãy dùng “Sao chép hình ảnh” rồi bấm Dán hình, hoặc chọn hình khác.', 'error'); return; }
  visApply(P, { url, src: P.wentGoogle ? 'Google Hình ảnh' : 'Link của bạn', link: url });
}

/* ---------- Giao diện ---------- */
function visImgHTML(p, cls = '') {
  return `<img class="${cls}" src="${esc(p.thumb || p.url)}" data-full="${esc(p.url)}" alt="${esc(p.title || '')}" loading="lazy" referrerpolicy="no-referrer">`;
}
function visCredit(p) {
  if (!p) return '';
  const who = [p.by && `Ảnh: ${p.by}`, p.lic, p.src].filter(Boolean).join(' · ');
  return `<div class="vis-credit">${p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">${esc(who || 'Nguồn ảnh')}</a>` : esc(who)}</div>`;
}
function renderVisual() {
  const view = $('#view');
  const w = visWord();
  if (!w) { view.innerHTML = `${backToStudy()}<div class="card empty"><h3>Chưa có từ vựng</h3><p>Hãy thêm vài từ vào sổ trước nhé.</p><button class="btn primary" data-act="add">${icon('plus')}Thêm từ</button></div>`; return; }
  const ss = visSenses(w);
  if (Vis.sense >= ss.length) Vis.sense = 0;
  const list = Vis.ids.map(id => Store.byId(id)).filter(Boolean);
  const syn = splitList(w.synonyms), ant = splitList(w.antonyms);
  view.innerHTML = `<div class="learn-wrap vis-wrap">
    ${backToStudy()}
    <div class="vis-nav card">
      <button type="button" class="btn sm" data-v="prev" ${Vis.idx ? '' : 'disabled'}>${icon('left', 'sm')}Từ trước</button>
      <select id="vWordSel" aria-label="Chọn từ">${list.map((x, k) => `<option value="${k}" ${k === Vis.idx ? 'selected' : ''}>${k + 1}. ${esc(x.word)}</option>`).join('')}</select>
      <span class="small muted">${Vis.idx + 1}/${list.length}</span>
      <button type="button" class="btn sm" data-v="next" ${Vis.idx < list.length - 1 ? '' : 'disabled'}>Từ sau${icon('right', 'sm')}</button>
    </div>

    <section class="card vis-info">
      <div class="vi-top">
        <div class="vi-word"><b>${esc(w.word)}</b>${w.ipa ? `<span class="muted">${esc(w.ipa)}</span>` : ''}${posTag(w.pos)}</div>
        <div class="vi-say">${speakBtn(w.word)}<button type="button" class="icon-btn" data-speak="${esc(w.word)}" data-rate="0.6" title="Đọc chậm" aria-label="Đọc chậm">${icon('snail')}</button>${recControls('vis-w-' + w.id, w.word)}</div>
      </div>
      <ol class="vi-means">${ss.map((s, i) => `<li><span>${esc(s) || '<i class="muted">(chưa có nghĩa – hãy bổ sung trong sổ từ)</i>'}</span></li>`).join('')}</ol>
      ${syn.length || ant.length ? `<div class="vi-rel">${syn.length ? `<div><span class="small muted">Đồng nghĩa:</span> ${syn.map(x => `<span class="chip">${esc(x)}${speakBtn(x, 'sm')}</span>`).join('')}</div>` : ''}${ant.length ? `<div><span class="small muted">Trái nghĩa:</span> ${ant.map(x => `<span class="chip">${esc(x)}${speakBtn(x, 'sm')}</span>`).join('')}</div>` : ''}</div>` : ''}
      ${w.notes ? `<div class="vi-notes">${esc(w.notes).replace(/\n/g, '<br>')}</div>` : ''}
      ${w.examples.length ? `<div class="vi-ex"><span class="small muted">Câu ví dụ:</span>${w.examples.slice(0, 4).map(e => `<div>${speakBtn(e.en)}<span>${esc(e.en)}${e.vi ? `<em> — ${esc(e.vi)}</em>` : ''}</span></div>`).join('')}</div>` : ''}
      <div class="vid-links">${visVideoLinks(w)}</div>
    </section>

    <h3 class="sec-title">${icon('image', 'sm')} Hình ảnh theo từng nghĩa</h3>
    <div class="vis-senses">${ss.map((s, i) => {
      const p = visPic(w, i);
      return `<article class="card vis-sense ${i === Vis.sense ? 'on' : ''}">
        <div class="vs-head"><span class="vs-n">${i + 1}</span><span class="vs-t">${esc(s) || '<i class="muted">(chưa có nghĩa)</i>'}</span></div>
        ${p ? `<button type="button" class="vs-img" data-v="sense" data-i="${i}" aria-label="Đặt câu theo hình ${i + 1}">${visImgHTML(p)}</button>${visCredit(p)}`
          : `<button type="button" class="vs-empty" data-v="pick" data-i="${i}">${icon('image', 'lg')}<span>Thêm hình cho nghĩa này</span></button>`}
        <div class="vs-acts">
          <button type="button" class="btn sm ${i === Vis.sense ? 'primary' : ''}" data-v="sense" data-i="${i}">${icon('chat', 'sm')}${i === Vis.sense ? 'Đang luyện' : 'Đặt câu'}</button>
          <button type="button" class="btn sm ghost" data-v="pick" data-i="${i}">${icon('search', 'sm')}${p ? 'Đổi hình' : 'Tìm hình'}</button>
          ${p ? `<button type="button" class="btn sm ghost danger vs-del" data-v="del" data-i="${i}" title="Xoá hình của nghĩa ${i + 1}" aria-label="Xoá hình của nghĩa ${i + 1}">${icon('trash', 'sm')}</button>` : ''}
        </div>
      </article>`;
    }).join('')}</div>

    ${visPracticeHTML(w, ss)}
  </div>`;
  $('#vWordSel').onchange = e => { Vis.idx = +e.target.value; visReset(); renderVisual(); window.scrollTo({ top: 0 }); };
  $('#vText').addEventListener('input', e => { Vis.text = e.target.value; visTextChanged(); });
  $('#vVi')?.addEventListener('input', e => { Vis.vi = e.target.value; });
  $$('.vis-wrap img').forEach(im => im.addEventListener('error', () => {
    if (im.dataset.full && im.src !== im.dataset.full && !im.dataset.tried) { im.dataset.tried = 1; im.src = im.dataset.full; } else im.closest('.vs-img, .vp-pic')?.classList.add('broken');
  }, { once: false }));
  if (Vis.mode === 'hand') visInitPad();
}
function visPracticeHTML(w, ss) {
  const i = Vis.sense, p = visPic(w, i), s = ss[i];
  const tab = (k, ic, label) => `<button type="button" role="tab" aria-selected="${Vis.mode === k}" class="${Vis.mode === k ? 'on' : ''}" data-v="mode" data-m="${k}">${icon(ic, 'sm')}${label}</button>`;
  return `<section class="card vis-practice" id="visPractice">
    <h3>${icon('chat', 'sm')} Đặt câu theo hình · nghĩa ${i + 1}</h3>
    <div class="vp-task">
      ${p ? `<div class="vp-pic">${visImgHTML(p)}</div>` : `<button type="button" class="vp-pic vs-empty" data-v="pick" data-i="${i}">${icon('image', 'lg')}<span>Thêm hình để luyện</span></button>`}
      <div class="vp-q">
        <p>Nhìn hình và đặt một câu tiếng Anh dùng từ <b>“${esc(w.word)}”</b>${s ? ` với nghĩa <b>“${esc(s)}”</b>` : ''}.</p>
        <p class="small muted">Gợi ý: tả những gì bạn thấy trong hình: ai / cái gì, đang làm gì, ở đâu.</p>
      </div>
    </div>
    <div class="seg" role="tablist" aria-label="Cách nhập câu">${tab('type', 'keyboard', 'Gõ phím')}${tab('hand', 'pen', 'Viết tay')}${tab('voice', 'mic', 'Nói')}</div>
    <div id="vPane">${visPaneHTML()}</div>
    <label class="sent-label" for="vText">Câu của bạn</label>
    <textarea id="vText" rows="3" placeholder="Câu của bạn sẽ hiện ở đây. Có thể sửa trực tiếp." spellcheck="false" autocapitalize="sentences">${esc(Vis.text)}</textarea>
    <div class="sent-actions">
      <button type="button" class="btn primary" data-v="check">${icon('check', 'sm')}Kiểm tra ngữ pháp</button>
      ${agBtnHTML('data-v="ai"')}
      <button type="button" class="btn" data-v="translate">${icon('translate', 'sm')}Dịch nghĩa</button>
      <button type="button" class="btn" data-v="speak">${icon('vol', 'sm')}Đọc to</button>
      <span id="vRecBox">${recControls('vis-say', Vis.text)}</span>
      <button type="button" class="btn" data-v="save">${icon('plus', 'sm')}Lưu làm câu ví dụ</button>
      <button type="button" class="btn ghost" data-v="clear">${icon('trash', 'sm')}Xoá</button>
    </div>
    <p class="tiny muted">Thu âm: bấm <b>Thu âm</b>, đọc câu của bạn, rồi bấm <b>So sánh</b> để nghe giọng chuẩn và giọng bạn liền nhau.</p>
    <div id="vTrans">${visTransHTML()}</div>
    <div id="vResult">${Vis.result ? visResultHTML(w) : ''}</div>
    <div id="vAI">${aiGrammarHTML(Vis.ai, w)}</div>
  </section>`;
}
function visPaneHTML() {
  if (Vis.mode === 'type') return `<p class="pane-tip">${icon('keyboard', 'sm')}<span>Gõ câu vào ô <b>Câu của bạn</b> bên dưới.</span></p>`;
  if (Vis.mode === 'hand') return `<div class="hand-box ${Vis.bigPad ? 'big' : ''}"><canvas id="vPad" aria-label="Bảng viết tay"></canvas><div class="hw-ph" id="vPh">Viết một từ hoặc một cụm từ tiếng Anh vào đây</div></div>
    <div class="hw-tools">
      <button type="button" class="btn sm ghost" data-v="hw-undo">${icon('undo', 'sm')}Hoàn tác</button>
      <button type="button" class="btn sm ghost" data-v="hw-clear">${icon('eraser', 'sm')}Xoá bảng</button>
      <button type="button" class="btn sm ghost" data-v="hw-size" aria-pressed="${Vis.bigPad}">${icon(Vis.bigPad ? 'shrink' : 'expand', 'sm')}${Vis.bigPad ? 'Thu nhỏ bảng' : 'Phóng to bảng'}</button>
      <span class="spacer"></span>
      <button type="button" class="btn sm primary" data-v="hw-rec">${icon('sparkle', 'sm')}Nhận dạng chữ</button>
    </div>
    <div id="vCands" class="hw-cands" aria-live="polite"></div>
    <p class="pane-tip small"><span>Viết từng phần của câu bằng ngón tay hoặc bút. Sau khi nhấc tay, ứng dụng tự nhận dạng; chạm vào chữ đúng để <b>nối vào câu</b>.</span></p>`;
  if (!SR) return `<p class="pane-tip warn">${icon('mic', 'sm')}<span>Trình duyệt này chưa hỗ trợ chuyển giọng nói thành chữ. Hãy dùng <b>Chrome</b> hoặc <b>Edge</b> (máy tính, Android), hoặc <b>Safari</b> trên iPhone.</span></p>`;
  return `<div class="voice-box">
      <button type="button" class="mic-big ${Vis.listening ? 'on' : ''}" data-v="voice" aria-pressed="${Vis.listening}">${icon(Vis.listening ? 'stop' : 'mic', 'lg')}</button>
      <div class="v-txt"><b>${Vis.listening ? 'Đang nghe… nói xong bấm để dừng' : 'Bấm vào micro rồi nói câu tả hình bằng tiếng Anh'}</b>
        <div id="vLive2" class="v-live">${Vis.listening ? '…' : ''}</div></div>
    </div>`;
}
function visSetText(t) { Vis.text = t; const ta = $('#vText'); if (ta) ta.value = t; visTextChanged(); }
function visAppend(t) { t = String(t || '').trim(); if (!t) return; const cur = ($('#vText')?.value ?? Vis.text).trim(); visSetText(cur ? cur + ' ' + t : capFirst(t)); }
function visTextChanged() {
  // câu đã đổi → kết quả cũ không còn đúng; nút So sánh dùng câu mới
  const rb = $('#vRecBox [data-rec-wrap]'); if (rb) rb.dataset.text = Vis.text.trim();
  if (Vis.result) { Vis.result = null; $('#vResult').innerHTML = ''; }
  if (Vis.ai && !Vis.ai.loading && !agKeep) { Vis.ai = null; $('#vAI').innerHTML = ''; }
  if (Vis.trans && Vis.trans.en !== Vis.text.trim()) { Vis.trans = null; Vis.vi = ''; $('#vTrans').innerHTML = ''; }
}

/* ---------- Viết tay & nói ---------- */
function visInitPad() {
  const c = $('#vPad'); if (!c) return;
  Vis.pad = makePad(c, phase => {
    $('#vPh')?.classList.toggle('hidden', Vis.pad?.strokes.length > 0 || phase === 'start');
    clearTimeout(Vis.hwTimer);
    if (phase === 'end') Vis.hwTimer = setTimeout(() => visRecognize(true), 1300);
  });
}
async function visRecognize(auto) {
  const pad = Vis.pad, box = $('#vCands'); if (!pad || !box) return;
  if (!pad.strokes.length) { if (!auto) toast('Hãy viết lên bảng trước'); return; }
  const n = pad.strokes.length;
  box.innerHTML = '<span class="muted small">Đang nhận dạng…</span>';
  try {
    const { w, h } = pad.dims();
    const cands = (await recognizeInk(pad.strokes, w, h)).filter(c => c.trim()).slice(0, 6);
    if (Vis.pad !== pad || pad.strokes.length !== n) return;
    box.innerHTML = cands.length ? `<span class="small muted">Chạm để thêm vào câu:</span>${cands.map((c, i) => `<button type="button" class="cand ${i ? '' : 'top'}" data-v="hw-pick" data-c="${esc(c)}">${esc(c)}</button>`).join('')}`
      : '<span class="small muted">Chưa nhận ra chữ. Hãy viết to, rõ hơn.</span>';
  } catch { box.innerHTML = '<span class="small err">Không nhận dạng được (cần kết nối mạng). Bạn vẫn có thể gõ câu vào ô bên dưới.</span>'; }
}
function visVoice() {
  if (!SR) return;
  if (Vis.listening) { Vis.rec?.stop(); return; }
  const r = new SR();
  r.lang = Store.settings.accent || 'en-US'; r.interimResults = true; r.continuous = false;
  let fin = '';
  r.onresult = ev => {
    let interim = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) { const x = ev.results[i]; if (x.isFinal) fin += x[0].transcript; else interim += x[0].transcript; }
    const live = $('#vLive2'); if (live) live.textContent = (fin + ' ' + interim).trim() || '…';
  };
  r.onerror = ev => {
    const m = { 'not-allowed': 'Bạn chưa cho phép dùng micro.', 'service-not-allowed': 'Bạn chưa cho phép dùng micro.', 'no-speech': 'Không nghe thấy tiếng nói. Hãy thử lại.',
      network: 'Cần kết nối mạng để chuyển giọng nói thành chữ.', 'audio-capture': 'Không tìm thấy micro.' }[ev.error];
    if (m) toast(m, 'error');
  };
  r.onend = () => {
    Vis.listening = false; Vis.rec = null;
    let t = fin.trim();
    if (t) { t = capFirst(t); if (!/[.!?]$/.test(t)) t += '.'; visAppend(t); }
    if (current === 'visual' && Vis.mode === 'voice') $('#vPane').innerHTML = visPaneHTML();
  };
  try { r.start(); } catch (e) { toast('Không bật được micro: ' + e.message, 'error'); return; }
  Vis.listening = true; Vis.rec = r;
  $('#vPane').innerHTML = visPaneHTML();
}

/* ---------- Dịch nghĩa ---------- */
async function translateEnVi(text) {
  try {
    const r = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&q=' + encodeURIComponent(text));
    if (r.ok) { const j = await r.json(); const t = (j?.[0] || []).map(x => x?.[0] || '').join('').trim(); if (t) return { t, by: 'Google Dịch' }; }
  } catch { /* thử dịch vụ dự phòng */ }
  const r = await fetch('https://api.mymemory.translated.net/get?' + new URLSearchParams({ q: text, langpair: 'en|vi' }));
  const j = await r.json();
  const t = String(j?.responseData?.translatedText || '').trim();
  if (!t || +j.responseStatus !== 200) throw new Error('translate');
  return { t, by: 'MyMemory' };
}
async function visTranslate() {
  const text = ($('#vText')?.value || '').trim();
  if (!text) { toast('Hãy đặt câu trước đã'); $('#vText')?.focus(); return; }
  if (Vis.trans?.en === text && !Vis.trans.err && !Vis.trans.loading) return;
  Vis.trans = { en: text, loading: true }; $('#vTrans').innerHTML = visTransHTML();
  try { const r = await translateEnVi(text); if (Vis.trans?.en !== text) return; Object.assign(Vis.trans, { vi: r.t, by: r.by, loading: false }); Vis.vi = r.t; }
  catch { if (Vis.trans?.en !== text) return; Object.assign(Vis.trans, { loading: false, err: true }); }
  if (current === 'visual') $('#vTrans').innerHTML = visTransHTML();
  $('#vVi')?.addEventListener('input', e => { Vis.vi = e.target.value; });
}
function visTransHTML() {
  const T = Vis.trans; if (!T) return '';
  const gt = `https://translate.google.com/?sl=en&tl=vi&op=translate&text=${encodeURIComponent(T.en)}`;
  return `<div class="vis-trans">
    <h4>${icon('translate', 'sm')} Dịch nghĩa câu</h4>
    ${T.loading ? '<p class="muted">Đang dịch…</p>' : T.err ? `<p class="err">Chưa dịch được (cần kết nối mạng). <a href="${esc(gt)}" target="_blank" rel="noopener">Mở Google Dịch</a></p>`
      : `<label class="small muted" for="vVi">Bản dịch (${esc(T.by)}) – bạn có thể sửa cho đúng ý mình:</label>
        <textarea id="vVi" rows="2">${esc(Vis.vi)}</textarea>
        <p class="tiny muted">Đọc bản dịch để kiểm tra câu của bạn có diễn đạt đúng ý của hình không. Máy dịch có thể chưa chính xác. <a href="${esc(gt)}" target="_blank" rel="noopener">Mở trong Google Dịch</a></p>`}
  </div>`;
}

/* ---------- Kiểm tra câu ---------- */
async function visCheck() {
  const w = visWord(); if (!w) return;
  const text = ($('#vText')?.value || '').trim(); Vis.text = text;
  if (!text) { toast('Hãy đặt câu trước đã'); $('#vText')?.focus(); return; }
  Vis.result = { text, local: localChecks(w, text), lt: null, ltErr: '', loading: true, analysis: analyzeGrammar(w.word, w.pos, text) };
  $('#vResult').innerHTML = visResultHTML(w);
  visTranslate();
  try {
    const r = await fetch('https://api.languagetool.org/v2/check', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ text, language: Store.settings.accent === 'en-GB' ? 'en-GB' : 'en-US' })
    });
    if (!r.ok) throw new Error(r.status === 429 ? 'Bạn kiểm tra hơi nhanh. Hãy đợi khoảng một phút rồi thử lại.' : 'Lỗi ' + r.status);
    const j = await r.json();
    if (Vis.result?.text !== text) return;
    Vis.result.lt = j.matches || [];
  } catch (e) {
    if (Vis.result?.text !== text) return;
    Vis.result.ltErr = /đợi/.test(e.message) ? e.message : 'Không kết nối được dịch vụ kiểm tra ngữ pháp (LanguageTool). Kiểm tra mạng rồi thử lại.';
  }
  Vis.result.loading = false;
  if (current === 'visual') $('#vResult').innerHTML = visResultHTML(w);
  logPractice('sentences');
}
function visResultHTML(w) {
  const R = Vis.result; if (!R) return '';
  const lt = R.lt || [];
  let marked = esc(R.text);
  if (lt.length) {
    let out = '', pos = 0;
    [...lt].sort((a, b) => a.offset - b.offset).forEach(m => {
      if (m.offset < pos) return;
      out += esc(R.text.slice(pos, m.offset)) + `<mark class="err-mark t-${esc(m.rule?.issueType || 'other')}" title="${esc(ltVi(m, R.text).msg)}">${esc(R.text.slice(m.offset, m.offset + m.length)) || '␣'}</mark>`;
      pos = m.offset + m.length;
    });
    marked = out + esc(R.text.slice(pos));
  }
  const allOk = R.local.every(c => c.ok) && !R.loading && !R.ltErr && !lt.length;
  return `<div class="sent-res ${allOk ? 'good' : ''}">
    <div class="ag-head"><span class="ag-part">Phần 1</span><span class="small muted">Kiểm tra ngữ pháp thông thường</span></div>
    <div class="sr-head"><h3>${allOk ? '🎉 Câu rất tốt!' : 'Kết quả kiểm tra'}</h3>${speakBtn(R.text, '', 'Đọc to câu')}</div>
    <div class="sr-text">${marked}</div>
    <ul class="checks">${R.local.map(c => `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✔' : '✘'} ${esc(c.t)}</li>`).join('')}</ul>
    <h4>Ngữ pháp &amp; chính tả</h4>
    ${R.loading ? '<p class="muted">Đang kiểm tra ngữ pháp…</p>'
      : R.ltErr ? `<p class="err">${esc(R.ltErr)}</p>`
      : !lt.length ? '<p class="ok-line">✔ Không phát hiện lỗi ngữ pháp hay chính tả.</p>'
      : lt.map((m, i) => `<div class="issue">
          <div><span class="itag t-${esc(m.rule?.issueType || 'other')}">${esc(LT_TYPE[m.rule?.issueType] || 'Lưu ý')}</span>
            <b>“${esc(R.text.slice(m.offset, m.offset + m.length))}”</b></div>
          ${(v => `<div class="msg">${esc(v.msg)}</div>${v.sug ? `<div class="sug">${esc(v.sug)}</div>` : ''}`)(ltVi(m, R.text))}
          <details class="orig"><summary>Thông báo gốc (tiếng Anh)</summary>${esc(m.message)}</details>
          ${m.replacements?.length ? `<div class="fixes"><span class="small muted">Sửa thành:</span>${m.replacements.slice(0, 4).map((r, j) => `<button type="button" class="cand" data-v="fix" data-i="${i}" data-j="${j}">${esc(r.value) || '(bỏ)'}</button>`).join('')}</div>` : ''}
        </div>`).join('')}
    <h4>Cách dùng “${esc(w.word)}” trong câu</h4>
    <div class="sr-ana-open">${esc(R.analysis).replace(/\n/g, '<br>')}</div>
    <p class="tiny muted">Kiểm tra ngữ pháp bởi LanguageTool; lời giải thích được dịch sang tiếng Việt theo loại lỗi. Công cụ tự động có thể bỏ sót lỗi hoặc báo nhầm, hãy dùng như gợi ý.</p>
    ${!R.loading && !Vis.ai ? `<div class="ag-cta"><span class="small">Muốn phân tích sâu hơn (cách dùng từ, cấu trúc câu, độ tự nhiên, câu hay hơn)?</span>${agBtnHTML('data-v="ai"')}</div>` : ''}
  </div>`;
}
function visSave() {
  const w = visWord(); const text = ($('#vText')?.value || '').trim();
  if (!w || !text) { toast('Hãy đặt câu trước đã'); return; }
  if (w.examples.some(e => normAns(e.en) === normAns(text))) { toast('Câu này đã có trong ví dụ của từ'); return; }
  const vi = (Vis.trans?.en === text ? ($('#vVi')?.value ?? Vis.vi) : '').trim();
  w.examples.push({ en: text, vi, gr: analyzeGrammar(w.word, w.pos, text) });
  Store.upsert(w);
  toast(`Đã lưu câu vào ví dụ của “${w.word}”`, 'success');
}

/* ---------- Sự kiện ---------- */
function visAction(a, el) {
  const w = visWord();
  switch (a) {
    case 'prev': case 'next':
      Vis.idx = Math.max(0, Math.min(Vis.ids.length - 1, Vis.idx + (a === 'next' ? 1 : -1))); visReset(); renderVisual(); window.scrollTo({ top: 0 }); break;
    case 'sense':
      if (+el.dataset.i !== Vis.sense) { Vis.text = $('#vText')?.value ?? Vis.text; Vis.sense = +el.dataset.i; Vis.result = null; Vis.ai = null; renderVisual(); }
      $('#visPractice')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); break;
    case 'pick': visOpenPicker(+el.dataset.i); break;
    case 'del': {
      const i = +el.dataset.i; if (!w || !visPic(w, i)) return;
      if (!confirm(`Xoá hình đã gắn cho nghĩa ${i + 1}?`)) return;
      visSetPic(w, i, null); toast('Đã xoá hình'); renderVisual(); break;
    }
    case 'pk-search': visSearch(); break;
    case 'pk-choose': {
      const P = Vis.pick, x = P?.items[+el.dataset.k]; if (!x) return;
      visApply(P, x); break;
    }
    case 'pk-url': visUseUrl(); break;
    case 'pk-google': visOpenGoogle(); break;
    case 'pk-paste': visPaste(); break;
    case 'pk-remove': { const P = Vis.pick; if (!P) return; visApply(P, null); break; }
    case 'mode': if (Vis.listening) Vis.rec?.stop(); Vis.text = $('#vText')?.value ?? Vis.text; Vis.mode = el.dataset.m; renderVisual(); $('#visPractice')?.scrollIntoView({ block: 'start' }); break;
    case 'check': visCheck(); break;
    case 'ai': { const w = visWord(); if (!w) return; const text = ($('#vText')?.value || '').trim(); Vis.text = text; const sn = visSenses(w)[Vis.sense];
      aiGrammarRun(Vis, { w, text, meaning: sn || '', task: 'Describe a picture that illustrates the target word, in one or two English sentences.', box: 'vAI', to: 'v' }); break; }
    case 'translate': visTranslate(); break;
    case 'speak': { const t = ($('#vText')?.value || '').trim(); if (t) TTS.speak(t); else toast('Chưa có câu để đọc'); break; }
    case 'save': visSave(); break;
    case 'clear': visSetText(''); Vis.pad?.clear(); if ($('#vCands')) $('#vCands').innerHTML = ''; break;
    case 'fix': {
      const R = Vis.result, m = R?.lt?.[+el.dataset.i]; if (!m) return;
      visSetText(R.text.slice(0, m.offset) + m.replacements[+el.dataset.j].value + R.text.slice(m.offset + m.length));
      visCheck(); break;
    }
    case 'hw-undo': Vis.pad?.undo(); break;
    case 'hw-clear': Vis.pad?.clear(); $('#vCands').innerHTML = ''; $('#vPh')?.classList.remove('hidden'); break;
    case 'hw-size':
      Vis.bigPad = !Vis.bigPad; $('#vPane .hand-box')?.classList.toggle('big', Vis.bigPad);
      el.setAttribute('aria-pressed', Vis.bigPad);
      el.innerHTML = `${icon(Vis.bigPad ? 'shrink' : 'expand', 'sm')}${Vis.bigPad ? 'Thu nhỏ bảng' : 'Phóng to bảng'}`;
      Vis.pad?.redraw(); break;
    case 'hw-rec': clearTimeout(Vis.hwTimer); visRecognize(false); break;
    case 'hw-pick': visAppend(el.dataset.c); Vis.pad?.clear(); $('#vCands').innerHTML = ''; $('#vPh')?.classList.remove('hidden'); break;
    case 'voice': visVoice(); break;
  }
}
document.addEventListener('click', e => {
  const v = e.target.closest('[data-v]');
  if (v && !v.disabled) visAction(v.dataset.v, v);
});
window.addEventListener('vn:route', e => { if (e.detail !== 'visual' && Vis.listening) Vis.rec?.stop(); });
window.addEventListener('resize', () => { if (current === 'visual' && Vis.mode === 'hand') Vis.pad?.redraw(); });
