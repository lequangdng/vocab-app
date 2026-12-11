/* =========================================================
   VocabNote – Luyện tập nâng cao
   · Đặt câu với từ vựng (gõ phím / viết tay / nói) + đọc to + kiểm tra ngữ pháp
   · Ứng dụng đọc hiểu (đoạn văn chứa từ cần học + đọc mẫu + bài điền từ)
   · 5 trò chơi: Lật thẻ ghép đôi · Mưa từ vựng · Bông hoa từ vựng · Nghe & chọn nghĩa · Xếp câu
   · Giới thiệu & hướng dẫn sử dụng
   File này dùng các hàm chung trong app.js (Store, TTS, icon, esc, toast…).
   ========================================================= */

Object.assign(VIEWS, {
  sentence: { title: 'Đặt câu với từ vựng', icon: 'chat', label: 'Đặt câu', render: renderSentence, nav: false, parent: 'study', noFab: true },
  reading: { title: 'Ứng dụng đọc hiểu', icon: 'article', label: 'Đọc hiểu', render: renderReading, nav: false, parent: 'study', noFab: true },
  games: { title: 'Trò chơi từ vựng', icon: 'game', label: 'Trò chơi', render: renderGames, nav: false, parent: 'study', noFab: true, ownKeys: true },
  help: { title: 'Giới thiệu & hướng dẫn', icon: 'help', label: 'Hướng dẫn', render: renderHelp, nav: 'side' }
});

/* ---------- Tiện ích chung ---------- */
const wordPool = () => Store.words.filter(w => w.word.trim() && w.meaning.trim());
// Từ theo “Học từ nào? / Số lượng từ” của một thẻ (cài đặt chung hoặc riêng của thẻ đó)
const idsToPool = ids => { const ok = new Set(wordPool().map(w => w.id)); return ids.map(id => Store.byId(id)).filter(w => w && ok.has(w.id)); };
const shortMeaning = (w, n = 46) => { const m = w.meaning.split('\n')[0].replace(/^\([^)]*\)\s*/, '').trim(); return m.length > n ? m.slice(0, n - 1).trim() + '…' : m; };
const backToStudy = () => `<div class="sub-head"><button type="button" class="btn ghost sm" data-go="study">${icon('left', 'sm')}Về trang Học</button></div>`;
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PLACEHOLDERS = ['something', 'sth', 'someone', 'somebody', 'sb', "one's", 'oneself', 'smth'];
/* Biểu thức tìm một từ/cụm từ trong câu, kể cả dạng biến đổi (-s, -ed, -ing, bất quy tắc…) */
function wordRegex(word) {
  const W = word.toLowerCase().replace(/[’]/g, "'").trim().split(/\s+/).filter(Boolean);
  if (!W.length) return /$^/;
  const first = Object.keys(gForms(W[0])).filter(f => !f.includes("'") || W[0].includes("'")).sort((a, b) => b.length - a.length).map(reEsc).join('|');
  const rest = W.slice(1).map(w => PLACEHOLDERS.includes(w) ? "(?:\\s+[\\w'’-]+){1,3}?" : '\\s+' + reEsc(w)).join('');
  return new RegExp(`\\b(?:${first})${rest}\\b`, 'gi');
}
/* Bọc các từ cần học trong <mark>. targets: [{id, word}] */
function markHTML(text, targets) {
  const ranges = [];
  for (const t of [...targets].sort((a, b) => b.word.length - a.word.length)) {
    const re = wordRegex(t.word); let m;
    while ((m = re.exec(text))) {
      if (!m[0]) { re.lastIndex++; continue; }
      const a = m.index, b = a + m[0].length;
      if (!ranges.some(r => a < r.b && b > r.a)) ranges.push({ a, b, id: t.id });
    }
  }
  ranges.sort((x, y) => x.a - y.a);
  let out = '', pos = 0;
  for (const r of ranges) { out += esc(text.slice(pos, r.a)) + `<mark class="tw" data-wid="${r.id}">${esc(text.slice(r.a, r.b))}</mark>`; pos = r.b; }
  return out + esc(text.slice(pos));
}
const splitSentences = text => (String(text).replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+["”’')\]]*|[^.!?]+$/g) || []).map(s => s.trim()).filter(Boolean);
const capFirst = s => s ? s[0].toUpperCase() + s.slice(1) : s;
function logPractice(field) { Store.logDay(field); Store.save(); }

/* Đọc nhiều câu liên tiếp, tô sáng câu đang đọc */
const Reader = {
  tok: 0, playing: false,
  play(sentences, onIdx, from = 0) {
    this.stop(); if (!TTS.supported) { toast('Trình duyệt này không hỗ trợ đọc văn bản', 'error'); return; }
    const tok = ++this.tok; this.playing = true;
    const step = i => {
      if (tok !== this.tok) return;
      if (i >= sentences.length) { this.playing = false; onIdx(-1); return; }
      onIdx(i);
      const u = TTS.speak(sentences[i]);
      if (!u) { this.playing = false; onIdx(-1); return; }
      u.onend = () => step(i + 1);
      u.onerror = () => { if (tok === this.tok) step(i + 1); };
    };
    step(from);
  },
  stop() { this.tok++; this.playing = false; if (TTS.supported) speechSynthesis.cancel(); }
};

/* =========================================================
   1. ĐẶT CÂU VỚI TỪ VỰNG
   ========================================================= */
const Sent = { poolIds: null, id: null, mode: 'type', text: '', result: null, hint: false, pad: null, rec: null, listening: false, hwTimer: null };
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function sentPool() {
  if (!Sent.poolIds) Sent.poolIds = modeIds('sentence');
  const p = idsToPool(Sent.poolIds);
  return p.length ? p : wordPool();
}
function sentWord() {
  let w = Sent.id && Store.byId(Sent.id);
  if (!w) {
    const pool = sentPool();
    if (!pool.length) return null;
    const learning = pool.filter(x => status(x) === 'learning' || isDue(x));
    w = shuffle(learning.length ? learning : pool)[0];
    Sent.id = w.id;
  }
  return w;
}
function renderSentence() {
  const view = $('#view');
  const w = sentWord();
  if (!w) { view.innerHTML = `${backToStudy()}<div class="card empty"><h3>Chưa có từ vựng</h3><p>Hãy thêm vài từ vào sổ trước nhé.</p><button class="btn primary" data-act="add">${icon('plus')}Thêm từ</button></div>`; return; }
  const words = [...new Set([...sentPool(), w])].sort((a, b) => a.word.localeCompare(b.word));
  const tab = (k, ic, label) => `<button type="button" role="tab" aria-selected="${Sent.mode === k}" class="${Sent.mode === k ? 'on' : ''}" data-l="s-mode" data-m="${k}">${icon(ic, 'sm')}${label}</button>`;
  view.innerHTML = `<div class="learn-wrap">
    ${backToStudy()}
    <section class="card sent-target">
      <div class="st-top">
        <div class="st-word"><b>${esc(w.word)}</b>${w.ipa ? `<span class="muted">${esc(w.ipa)}</span>` : ''}${posTag(w.pos)}${speakBtn(w.word)}</div>
        <div class="st-pick">
          <select id="sWordSel" aria-label="Chọn từ để đặt câu">${words.map(x => `<option value="${x.id}" ${x.id === w.id ? 'selected' : ''}>${esc(x.word)}</option>`).join('')}</select>
          <button type="button" class="btn sm" data-l="s-next">${icon('shuffle', 'sm')}Từ khác</button>
        </div>
      </div>
      <div class="st-mean">${esc(w.meaning).replace(/\n/g, '<br>')}</div>
      <p class="st-task">${icon('chat', 'sm')}<span>Hãy đặt một câu tiếng Anh có dùng từ <b>“${esc(w.word)}”</b>.</span></p>
      ${w.examples.length ? `<button type="button" class="link-btn" data-l="s-hint">${Sent.hint ? 'Ẩn câu mẫu' : 'Xem câu mẫu để tham khảo'}</button>
        ${Sent.hint ? `<div class="st-hint">${w.examples.slice(0, 2).map(e => `<div>${speakBtn(e.en)}<span>${esc(e.en)}${e.vi ? `<em> — ${esc(e.vi)}</em>` : ''}</span></div>`).join('')}</div>` : ''}` : ''}
    </section>
    <section class="card sent-input">
      <div class="seg" role="tablist" aria-label="Cách nhập câu">${tab('type', 'keyboard', 'Gõ phím')}${tab('hand', 'pen', 'Viết tay')}${tab('voice', 'mic', 'Nói')}</div>
      <div id="sentPane">${sentPaneHTML()}</div>
      <label class="sent-label" for="sText">Câu của bạn</label>
      <textarea id="sText" rows="3" placeholder="Câu của bạn sẽ hiện ở đây. Có thể sửa trực tiếp." spellcheck="false" autocapitalize="sentences">${esc(Sent.text)}</textarea>
      <div class="sent-actions">
        <button type="button" class="btn" data-l="s-speak">${icon('vol', 'sm')}Đọc to</button>
        <button type="button" class="btn primary" data-l="s-check">${icon('check', 'sm')}Kiểm tra ngữ pháp</button>
        <button type="button" class="btn" data-l="s-save">${icon('plus', 'sm')}Lưu làm câu ví dụ</button>
        <button type="button" class="btn ghost" data-l="s-clear">${icon('trash', 'sm')}Xoá</button>
      </div>
    </section>
    <section id="sentResult">${Sent.result ? sentResultHTML(w) : ''}</section>
  </div>`;
  $('#sWordSel').onchange = e => { Sent.id = e.target.value; Sent.text = ''; Sent.result = null; Sent.hint = false; renderSentence(); };
  $('#sText').addEventListener('input', e => { Sent.text = e.target.value; if (Sent.result) { Sent.result = null; $('#sentResult').innerHTML = ''; } });
  if (Sent.mode === 'hand') initHandPad();
  if (Sent.mode === 'type') setTimeout(() => $('#sText')?.focus({ preventScroll: true }), 50);
}
function sentPaneHTML() {
  if (Sent.mode === 'type') return `<p class="pane-tip">${icon('keyboard', 'sm')}<span>Gõ câu vào ô <b>Câu của bạn</b> bên dưới.</span></p>`;
  if (Sent.mode === 'hand') return `<div class="hand-box ${Sent.bigPad ? 'big' : ''}"><canvas id="hwPad" aria-label="Bảng viết tay"></canvas><div class="hw-ph" id="hwPh">Viết một từ hoặc một cụm từ tiếng Anh vào đây</div></div>
    <div class="hw-tools">
      <button type="button" class="btn sm ghost" data-l="hw-undo">${icon('undo', 'sm')}Hoàn tác</button>
      <button type="button" class="btn sm ghost" data-l="hw-clear">${icon('eraser', 'sm')}Xoá bảng</button>
      <button type="button" class="btn sm ghost" data-l="hw-size" aria-pressed="${!!Sent.bigPad}">${icon(Sent.bigPad ? 'shrink' : 'expand', 'sm')}${Sent.bigPad ? 'Thu nhỏ bảng' : 'Phóng to bảng'}</button>
      <span class="spacer"></span>
      <button type="button" class="btn sm primary" data-l="hw-rec">${icon('sparkle', 'sm')}Nhận dạng chữ</button>
    </div>
    <div id="hwCands" class="hw-cands" aria-live="polite"></div>
    <p class="pane-tip small"><span>Viết từng phần của câu. Sau khi nhấc tay, ứng dụng tự nhận dạng; chạm vào chữ đúng để <b>nối vào câu</b> bên dưới. Nét viết được gửi tới dịch vụ nhận dạng chữ viết tay của Google nên cần mạng.</span></p>`;
  if (!SR) return `<p class="pane-tip warn">${icon('mic', 'sm')}<span>Trình duyệt này chưa hỗ trợ chuyển giọng nói thành chữ. Hãy dùng <b>Chrome</b> hoặc <b>Edge</b> (máy tính, Android), hoặc <b>Safari</b> trên iPhone.</span></p>`;
  return `<div class="voice-box">
      <button type="button" class="mic-big ${Sent.listening ? 'on' : ''}" data-l="v-toggle" aria-pressed="${Sent.listening}">${icon(Sent.listening ? 'stop' : 'mic', 'lg')}</button>
      <div class="v-txt"><b>${Sent.listening ? 'Đang nghe… nói xong bấm để dừng' : 'Bấm vào micro rồi nói câu tiếng Anh'}</b>
        <div id="vLive" class="v-live">${Sent.listening ? '…' : ''}</div></div>
    </div>
    <p class="pane-tip small"><span>Giọng nói được trình duyệt chuyển thành chữ (dịch vụ của Google/Apple, cần mạng). Chữ nhận được sẽ hiện trong ô <b>Câu của bạn</b>, bạn có thể sửa lại.</span></p>`;
}
function setSentText(t) { Sent.text = t; const ta = $('#sText'); if (ta) ta.value = t; if (Sent.result) { Sent.result = null; $('#sentResult').innerHTML = ''; } }
function appendSentence(t) { t = String(t || '').trim(); if (!t) return; const cur = ($('#sText')?.value ?? Sent.text).trim(); setSentText(cur ? cur + ' ' + t : capFirst(t)); }

/* ----- Bảng viết tay ----- */
function makePad(canvas, onStroke) {
  const ctx = canvas.getContext('2d');
  const pad = { strokes: [], cur: null };
  const css = () => canvas.getBoundingClientRect();
  pad.dims = () => { const r = css(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
  pad.redraw = () => {
    const r = css(), dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(r.width * dpr) || canvas.height !== Math.round(r.height * dpr)) { canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r.width, r.height);
    const st = getComputedStyle(document.documentElement);
    ctx.strokeStyle = st.getPropertyValue('--border').trim() || '#ddd'; ctx.lineWidth = 1; ctx.setLineDash([6, 6]);
    const base = r.height * 0.7; ctx.beginPath(); ctx.moveTo(12, base); ctx.lineTo(r.width - 12, base); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, r.height * 0.35); ctx.lineTo(r.width - 12, r.height * 0.35); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = st.getPropertyValue('--text').trim() || '#111'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of pad.strokes) { ctx.beginPath(); s[0].forEach((x, i) => i ? ctx.lineTo(x, s[1][i]) : ctx.moveTo(x, s[1][i])); if (s[0].length === 1) ctx.lineTo(s[0][0] + .1, s[1][0]); ctx.stroke(); }
  };
  const pt = e => { const r = css(); return [Math.round(e.clientX - r.left), Math.round(e.clientY - r.top)]; };
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault(); canvas.setPointerCapture(e.pointerId);
    const [x, y] = pt(e); pad.t0 ||= Date.now();
    pad.cur = [[x], [y], [Date.now() - pad.t0]]; pad.strokes.push(pad.cur); pad.redraw(); onStroke('start');
  });
  canvas.addEventListener('pointermove', e => {
    if (!pad.cur) return; e.preventDefault();
    for (const ev of (e.getCoalescedEvents?.() || [e])) { const [x, y] = pt(ev); pad.cur[0].push(x); pad.cur[1].push(y); pad.cur[2].push(Date.now() - pad.t0); }
    pad.redraw();
  });
  const end = () => { if (!pad.cur) return; pad.cur = null; onStroke('end'); };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  pad.clear = () => { pad.strokes = []; pad.t0 = 0; pad.redraw(); };
  pad.undo = () => { pad.strokes.pop(); pad.redraw(); };
  pad.redraw();
  return pad;
}
function initHandPad() {
  const c = $('#hwPad'); if (!c) return;
  Sent.pad = makePad(c, phase => {
    $('#hwPh')?.classList.toggle('hidden', Sent.pad?.strokes.length > 0 || phase === 'start');
    clearTimeout(Sent.hwTimer);
    if (phase === 'end') Sent.hwTimer = setTimeout(() => hwRecognize(true), 1300);
  });
}
async function recognizeInk(strokes, w, h) {
  const r = await fetch('https://inputtools.google.com/request?ime=handwriting&app=mobilesearch&cs=1&oe=UTF-8', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ options: 'enable_pre_space', requests: [{ writing_guide: { writing_area_width: w, writing_area_height: h }, ink: strokes, language: 'en' }] })
  });
  const j = await r.json();
  if (j[0] !== 'SUCCESS') throw new Error('recognize');
  return j[1]?.[0]?.[1] || [];
}
async function hwRecognize(auto) {
  const pad = Sent.pad, box = $('#hwCands');
  if (!pad || !box) return;
  if (!pad.strokes.length) { if (!auto) toast('Hãy viết lên bảng trước'); return; }
  const n = pad.strokes.length;
  box.innerHTML = '<span class="muted small">Đang nhận dạng…</span>';
  try {
    const { w, h } = pad.dims();
    const cands = (await recognizeInk(pad.strokes, w, h)).filter(c => c.trim()).slice(0, 6);
    if (Sent.pad !== pad || pad.strokes.length !== n) return;   // đang viết tiếp
    box.innerHTML = cands.length ? `<span class="small muted">Chạm để thêm vào câu:</span>${cands.map((c, i) => `<button type="button" class="cand ${i ? '' : 'top'}" data-l="hw-pick" data-c="${esc(c)}">${esc(c)}</button>`).join('')}`
      : '<span class="small muted">Chưa nhận ra chữ. Hãy viết to, rõ hơn.</span>';
  } catch { box.innerHTML = '<span class="small err">Không nhận dạng được (cần kết nối mạng). Bạn vẫn có thể gõ câu vào ô bên dưới.</span>'; }
}

/* ----- Nói ----- */
function voiceToggle() {
  if (!SR) return;
  if (Sent.listening) { Sent.rec?.stop(); return; }
  const r = new SR();
  r.lang = Store.settings.accent || 'en-US'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  let fin = '';
  r.onresult = ev => {
    let interim = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) { const x = ev.results[i]; if (x.isFinal) fin += x[0].transcript; else interim += x[0].transcript; }
    const live = $('#vLive'); if (live) live.textContent = (fin + ' ' + interim).trim() || '…';
  };
  r.onerror = ev => {
    const m = { 'not-allowed': 'Bạn chưa cho phép dùng micro.', 'service-not-allowed': 'Bạn chưa cho phép dùng micro.', 'no-speech': 'Không nghe thấy tiếng nói. Hãy thử lại.',
      network: 'Cần kết nối mạng để chuyển giọng nói thành chữ.', 'audio-capture': 'Không tìm thấy micro.' }[ev.error];
    if (m) toast(m, 'error');
  };
  r.onend = () => {
    Sent.listening = false; Sent.rec = null;
    let t = fin.trim();
    if (t) { t = capFirst(t); if (!/[.!?]$/.test(t)) t += '.'; appendSentence(t); }
    if (current === 'sentence' && Sent.mode === 'voice') $('#sentPane').innerHTML = sentPaneHTML();
  };
  try { r.start(); } catch (e) { toast('Không bật được micro: ' + e.message, 'error'); return; }
  Sent.listening = true; Sent.rec = r;
  $('#sentPane').innerHTML = sentPaneHTML();
}

/* ----- Kiểm tra câu ----- */
function localChecks(w, text) {
  const re = wordRegex(w.word); const used = re.test(text);
  const n = text.split(/\s+/).filter(Boolean).length;
  return [
    { ok: used, t: used ? `Có dùng từ “${w.word}”` : `Chưa thấy từ “${w.word}” (hoặc dạng biến đổi của nó) trong câu` },
    { ok: /^["“'‘(]?[A-Z]/.test(text), t: 'Viết hoa chữ cái đầu câu' },
    { ok: /[.!?]["”’')]?$/.test(text), t: 'Kết thúc câu bằng dấu chấm (.), chấm hỏi (?) hoặc chấm than (!)' },
    { ok: n >= 4, t: n >= 4 ? `Câu đủ dài (${n} từ)` : `Câu hơi ngắn (${n} từ). Hãy viết câu đầy đủ chủ ngữ và động từ.` }
  ];
}
const LT_TYPE = { grammar: 'Ngữ pháp', misspelling: 'Chính tả', typographical: 'Dấu câu', style: 'Văn phong', duplication: 'Lặp từ', whitespace: 'Khoảng trắng', 'locale-violation': 'Kiểu Anh/Mỹ', inconsistency: 'Không nhất quán' };
/* Thông báo của LanguageTool là tiếng Anh → dịch sang tiếng Việt theo mã quy tắc (rule id), rồi theo nhóm lỗi */
const LT_RULES_VI = [
  [/^UPPERCASE_SENTENCE_START/, 'Câu phải bắt đầu bằng chữ cái viết hoa.'],
  [/^I_LOWERCASE/, 'Đại từ “I” (tôi) luôn viết hoa, ở bất kỳ vị trí nào trong câu.'],
  [/^(MORFOLOGIK_RULE|HUNSPELL)/, 'Từ này có thể bị viết sai chính tả (không có trong từ điển).'],
  [/^EN_A_VS_AN/, 'Dùng “an” trước từ bắt đầu bằng nguyên âm (theo cách đọc: an apple, an hour), dùng “a” trước phụ âm (a book, a university).'],
  [/^(PERS_PRONOUN_AGREEMENT|HE_VERB_AGR|NON3PRS_VERB|SINGULAR_NOUN_VERB_AGREEMENT|PLURAL_VERB_AFTER_THIS|THIS_NNS_VB|SUBJECT_VERB_AGREEMENT|AGREEMENT_SENT_START|BASE_FORM|DOES_NP_VBZ|SINGULAR_AGREEMENT|PRP_VBZ|NNS_VBZ|NN_VBP|COLLECTIVE_NOUN_VERB_AGREEMENT)/,
    'Động từ chưa hợp với chủ ngữ. Chủ ngữ số ít (he, she, it, một người/vật) đi với động từ số ít (is, has, goes…); chủ ngữ I/you/we/they hoặc số nhiều đi với are/have/go…'],
  [/^(MD_BASEFORM|MD_VBD|MD_PRP|MODAL_OF|CAN_VBZ|MD_JJ)/, 'Sau động từ khuyết thiếu (can, could, will, would, should, must, may, might) phải dùng động từ nguyên mẫu không “to” (ví dụ: can go, không viết can goes / can to go).'],
  [/^(HAVE_PART_AGREEMENT|BEEN_PART_AGREEMENT|HAS_PART|PRP_PAST_PART|PAST_PARTICIPLE|AUXILIARY_DO_WITH_INCORRECT_VERB_FORM|DID_BASEFORM|DOES_BASEFORM|DO_VBZ|DID_PAST|BE_VBP|WAS_VBD|IS_VBZ)/,
    'Dạng động từ chưa đúng: sau have/has/had dùng quá khứ phân từ (V3: gone, seen, written); sau do/does/did dùng động từ nguyên mẫu; câu bị động dùng be + V3.'],
  [/^(THIS_NNS|DT_NNS|THESE_NNS|THOSE_NNS|EN_DT_NNS|DT_PRP|A_NNS|A_PLURAL|CD_NN|NUMBER_NN|NUM_NN|DT_JJ_NO_NOUN|EVERY_NNS|EACH_NNS|ONE_NNS)/,
    'Số ít / số nhiều của danh từ chưa khớp: “a/an, this, that, every, each, one” + danh từ số ít; “these, those, many”, số lớn hơn 1 + danh từ số nhiều.'],
  [/^(MUCH_COUNTABLE|MANY_UNCOUNTABLE|MANY_NN_U|FEWER_LESS|LESS_COMPARATIVE|A_LOT_OF|AMOUNT_OF)/, '“many / few / fewer / number of” dùng với danh từ đếm được; “much / little / less / amount of” dùng với danh từ không đếm được.'],
  [/^(MOST_COMPARATIVE|MORE_COMPARATIVE|MOST_SUPERLATIVE|COMPARATIVE|THAN_|SUPERLATIVE|MORE_ER|MOST_EST|AS_ADJ_AS)/, 'So sánh chưa đúng: tính từ ngắn thêm -er/-est (taller, the tallest), tính từ dài dùng more/most (more beautiful); không dùng cả hai (more taller).'],
  [/^(ENGLISH_WORD_REPEAT|WORD_REPEAT|DOUBLE_WORD|REPEATED)/, 'Một từ bị lặp lại hai lần liên tiếp. Hãy bỏ bớt một từ.'],
  [/^(WHITESPACE_RULE|COMMA_PARENTHESIS_WHITESPACE|CONSECUTIVE_SPACES|SPACE_BEFORE|DOUBLE_SPACE)/, 'Khoảng trắng chưa đúng: không đặt dấu cách trước dấu chấm, dấu phẩy, dấu hỏi; giữa hai từ chỉ dùng một dấu cách.'],
  [/^(DOUBLE_PUNCTUATION|PUNCTUATION_PARAGRAPH_END|EN_UNPAIRED|UNPAIRED|DOUBLE_COMMA|MULTIPLE_PUNCTUATION)/, 'Dấu câu chưa đúng: bị lặp, bị thiếu, hoặc ngoặc / ngoặc kép chưa được đóng.'],
  [/^(IT_IS|ITS_IT_IS|IT_S_ITS|YOUR_YOU_RE|YOUR_YOURE|YOU_RE_YOUR|THEIR_THEYRE|THEY_RE_THEIR|THERE_THEIR|THEIR_IS|WHOSE_WHO_S|TO_TOO|THEN_THAN|THAN_THEN|LOOSE_LOSE|AFFECT_EFFECT|ACCEPT_EXCEPT)/,
    'Có thể bạn nhầm giữa hai từ viết hoặc đọc gần giống nhau (it’s/its, your/you’re, their/there/they’re, then/than, to/too…).'],
  [/^(EN_CONTRACTION_SPELLING|APOSTROPHE|CONTRACTION|DONT_DO_NOT|IM_I_AM)/, 'Dạng viết tắt thiếu dấu nháy ’ (ví dụ: isn’t, don’t, I’m, can’t).'],
  [/^(BE_INTEREST_IN|ED_ING|ING_ED|BORED_BORING|INTERESTED_INTERESTING|EXCITED_EXCITING|BORING_BORED)/, 'Nhầm tính từ đuôi -ed và -ing: -ed nói cảm xúc của người (I am interested, bored); -ing nói tính chất của sự vật (The film is interesting, boring).'],
  [/^(PRP_VBG|IT_VBZ|PRP_VB\b|PRP_JJ|SENTENCE_FRAGMENT|MISSING_VERB|BE_VBG_NN|NN_NOT_JJ|PRP_RB_NO_VB|NO_VERB)/, 'Câu có thể thiếu động từ hoặc động từ chia sai dạng. Một câu tiếng Anh đầy đủ cần có chủ ngữ + động từ đã chia.'],
  [/^(EN_COMPOUNDS|COMPOUND|HYPHEN|NOUN_HYPHEN)/, 'Từ ghép này nên viết liền, viết tách hoặc có dấu gạch nối (-) theo dạng chuẩn.'],
  [/^(MISSING_COMMA|COMMA_|NO_COMMA|SENT_START_CONJUNCTIVE_LINKING_ADVERB_COMMA|INTRODUCTORY)/, 'Nên thêm (hoặc bỏ) dấu phẩy ở chỗ này cho đúng ngữ pháp.'],
  [/^(EN_SPECIFIC_CASE|PROPER_NOUN|EN_UPPER|DAY_OF_WEEK|MONTH|LANGUAGE|NATIONALITY|CAPITALIZATION)/, 'Tên riêng, tên thứ, tháng, ngôn ngữ, quốc tịch… trong tiếng Anh phải viết hoa chữ cái đầu.'],
  [/^(EN_GB_SIMPLE_REPLACE|EN_US_SIMPLE_REPLACE|AMERICAN|BRITISH|MORFOLOGIK_RULE_EN_GB|LOCALE)/, 'Cách viết này thuộc kiểu Anh-Anh / Anh-Mỹ khác với giọng bạn chọn trong Cài đặt (ví dụ: colour – color).'],
  [/^(ADJECTIVE_ADVERB|ADVERB_|JJ_RB|RB_JJ|ADJ_ADV|ADV_ADJ|VERB_NOUN_CONFUSION|NOUN_VERB_CONFUSION|PRP_NN|NN_VB)/, 'Có thể bạn dùng nhầm loại từ: danh từ ↔ động từ, hoặc tính từ ↔ trạng từ (ví dụ: run quick → run quickly).'],
  [/^(EN_ARTICLE|MISSING_ARTICLE|ARTICLE|THE_SUPERLATIVE|A_UNCOUNTABLE|DT_DT|THE_THE)/, 'Mạo từ (a, an, the) có thể bị thiếu, bị thừa hoặc dùng chưa đúng.'],
  [/^(DEPEND_ON|INTERESTED_IN|ARRIVE_IN|LISTEN_TO|PREPOSITION|IN_ON|AT_IN|ON_IN|IN_AT|TO_ON|MARRIED_WITH|DISCUSS_ABOUT|EMPHASIZE_ON)/, 'Giới từ đi kèm chưa đúng (ví dụ: depend on, interested in, listen to; “discuss” không đi với “about”).'],
  [/^(GONNA|WANNA|GOTTA|INFORMAL|SLANG)/, 'Đây là cách nói thân mật / văn nói. Khi viết trang trọng nên dùng dạng đầy đủ (going to, want to…).'],
  [/^(TOO_LONG_SENTENCE|SENTENCE_LENGTH)/, 'Câu khá dài, có thể tách thành hai câu ngắn để dễ đọc hơn.'],
  [/^(PASSIVE_VOICE|PASSIVE)/, 'Câu đang dùng thể bị động; thể chủ động thường rõ ràng hơn.'],
  [/^(TIME_|PAST_TIME|YESTERDAY|PRESENT_PERFECT_FOR_PAST|AGO_)/, 'Thì của động từ có thể chưa hợp với trạng từ thời gian (ví dụ: “yesterday, ago, last…” dùng với thì quá khứ đơn, không dùng hiện tại hoàn thành).']
];
const LT_CAT_VI = {
  TYPOS: 'Có thể bạn viết sai chính tả.', GRAMMAR: 'Có lỗi ngữ pháp ở đây.', PUNCTUATION: 'Dấu câu chưa đúng.',
  CASING: 'Chữ hoa / chữ thường chưa đúng.', TYPOGRAPHY: 'Cách trình bày (khoảng trắng, dấu câu) chưa đúng.',
  STYLE: 'Câu không sai, nhưng cách diễn đạt có thể chưa tự nhiên.', REDUNDANCY: 'Có từ thừa, có thể lược bớt cho gọn.',
  CONFUSED_WORDS: 'Có thể bạn dùng nhầm từ này với một từ có cách viết hoặc cách đọc gần giống.',
  COLLOCATIONS: 'Cách kết hợp từ này chưa tự nhiên trong tiếng Anh.', SEMANTICS: 'Câu có thể chưa hợp lý về nghĩa (ngày tháng, logic…).',
  PLAIN_ENGLISH: 'Có cách diễn đạt đơn giản, dễ hiểu hơn.', NONSTANDARD_PHRASES: 'Cụm từ này không phải cách nói chuẩn.',
  COMPOUNDING: 'Từ ghép nên viết liền, tách hoặc có gạch nối.', REPETITIONS: 'Có từ bị lặp lại.', REPETITIONS_STYLE: 'Một từ được dùng lặp lại nhiều lần, có thể thay bằng từ khác.',
  AMERICAN_ENGLISH_STYLE: 'Cách viết kiểu Anh-Mỹ.', BRITISH_ENGLISH: 'Cách viết kiểu Anh-Anh.', MISC: 'Có điểm cần xem lại ở đây.'
};
function ltVi(m, text) {
  const id = m.rule?.id || '', cat = m.rule?.category?.id || '';
  const bad = text.slice(m.offset, m.offset + m.length);
  let msg = (LT_RULES_VI.find(([re]) => re.test(id)) || [])[1];
  if (!msg && /^(Did you mean|Possible spelling)/i.test(m.message || '') && m.rule?.issueType === 'misspelling') msg = LT_CAT_VI.TYPOS;
  if (!msg) msg = LT_CAT_VI[cat] || ({ grammar: LT_CAT_VI.GRAMMAR, misspelling: LT_CAT_VI.TYPOS, typographical: LT_CAT_VI.TYPOGRAPHY, style: LT_CAT_VI.STYLE, duplication: LT_CAT_VI.REPETITIONS, whitespace: LT_CAT_VI.TYPOGRAPHY })[m.rule?.issueType] || LT_CAT_VI.MISC;
  const r = (m.replacements || []).map(x => x.value).filter(v => v !== undefined).slice(0, 3);
  let sug = '';
  if (r.length && bad.trim()) sug = r[0] === '' ? `Gợi ý: bỏ “${bad}”.` : `Gợi ý: sửa “${bad}” thành ${r.map(v => `“${v}”`).join(' hoặc ')}.`;
  return { msg, sug };
}
async function sentCheck() {
  const w = sentWord(); if (!w) return;
  const text = ($('#sText')?.value || '').trim();
  Sent.text = text;
  if (!text) { toast('Hãy đặt câu trước đã'); $('#sText')?.focus(); return; }
  Sent.result = { text, local: localChecks(w, text), lt: null, ltErr: '', loading: true, analysis: analyzeGrammar(w.word, w.pos, text) };
  $('#sentResult').innerHTML = sentResultHTML(w);
  try {
    const r = await fetch('https://api.languagetool.org/v2/check', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ text, language: Store.settings.accent === 'en-GB' ? 'en-GB' : 'en-US' })
    });
    if (!r.ok) throw new Error(r.status === 429 ? 'Bạn kiểm tra hơi nhanh. Hãy đợi khoảng một phút rồi thử lại.' : 'Lỗi ' + r.status);
    const j = await r.json();
    if (Sent.result?.text !== text) return;
    Sent.result.lt = j.matches || [];
  } catch (e) {
    if (Sent.result?.text !== text) return;
    Sent.result.ltErr = /đợi/.test(e.message) ? e.message : 'Không kết nối được dịch vụ kiểm tra ngữ pháp (LanguageTool). Kiểm tra mạng rồi thử lại.';
  }
  Sent.result.loading = false;
  if (current === 'sentence') { $('#sentResult').innerHTML = sentResultHTML(w); $('#sentResult').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
  logPractice('sentences');
}
function sentResultHTML(w) {
  const R = Sent.result; if (!R) return '';
  const lt = R.lt || [];
  let marked = esc(R.text);
  if (lt.length) {
    let out = '', pos = 0;
    [...lt].sort((a, b) => a.offset - b.offset).forEach((m, i) => {
      if (m.offset < pos) return;
      out += esc(R.text.slice(pos, m.offset)) + `<mark class="err-mark t-${esc(m.rule?.issueType || 'other')}" title="${esc(ltVi(m, R.text).msg)}">${esc(R.text.slice(m.offset, m.offset + m.length)) || '␣'}</mark>`;
      pos = m.offset + m.length;
    });
    marked = out + esc(R.text.slice(pos));
  }
  const allOk = R.local.every(c => c.ok) && !R.loading && !R.ltErr && !lt.length;
  return `<div class="card sent-res ${allOk ? 'good' : ''}">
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
          ${m.replacements?.length ? `<div class="fixes"><span class="small muted">Sửa thành:</span>${m.replacements.slice(0, 4).map((r, j) => `<button type="button" class="cand" data-l="s-fix" data-i="${i}" data-j="${j}">${esc(r.value) || '(bỏ)'}</button>`).join('')}</div>` : ''}
        </div>`).join('')}
    <details class="sr-ana"><summary>Phân tích cách dùng “${esc(w.word)}” trong câu</summary><div>${esc(R.analysis).replace(/\n/g, '<br>')}</div></details>
    <p class="tiny muted">Kiểm tra ngữ pháp bởi LanguageTool; lời giải thích được dịch sang tiếng Việt theo loại lỗi. Công cụ tự động có thể bỏ sót lỗi hoặc báo nhầm, hãy dùng như gợi ý.</p>
  </div>`;
}
function sentSave() {
  const w = sentWord(); const text = ($('#sText')?.value || '').trim();
  if (!w || !text) { toast('Hãy đặt câu trước đã'); return; }
  if (w.examples.some(e => normAns(e.en) === normAns(text))) { toast('Câu này đã có trong ví dụ của từ'); return; }
  w.examples.push({ en: text, vi: '', gr: analyzeGrammar(w.word, w.pos, text) });
  Store.upsert(w);
  toast(`Đã lưu câu vào ví dụ của “${w.word}”`, 'success');
}

/* =========================================================
   2. ỨNG DỤNG ĐỌC HIỂU
   ========================================================= */
const Read = { tab: 'gen', n: 6, passage: null, showVi: false, quiz: null, custom: '', customOut: null, speaking: -1, busy: false };
const CONN = [['Also,', 'Ngoài ra,'], ['Besides,', 'Bên cạnh đó,'], ['In addition,', 'Thêm vào đó,'], ['Moreover,', 'Hơn nữa,'], ['At the same time,', 'Đồng thời,'], ['Meanwhile,', 'Trong khi đó,']];
const LOWER_OK = /^(The|A|An|We|She|He|They|It|This|That|These|Those|My|Our|Your|His|Her|Their|There|Many|Most|Some|People|Children|Everyone|Everybody|Nobody|All|Every|Each|Students|Teachers|Its|Such|Most|Few|Several|Both|No)\b/;
const readSrc = () => modeOpts('reading').source;
function readingPool(src) { return idsToPool(buildQueue(src, 0)); }
async function vdictExample(word) {
  try {
    const v = await Promise.race([vdictLookup(word), sleep(7000).then(() => ({}))]);
    if (!v.found) return null;
    for (const s of v.senses) for (const m of s.items) for (const e of m.examples) if (e.en && wordRegex(word).test(e.en)) return { en: e.en, vi: e.vi };
  } catch { /* bỏ qua */ }
  return null;
}
async function genPassage() {
  const pool = readingPool(readSrc());
  if (pool.length < 2) { toast('Nhóm “Học từ nào?” đang chọn có ít hơn 2 từ. Hãy chọn nhóm khác.'); return; }
  Read.busy = true; Reader.stop(); Read.speaking = -1; Read.quiz = null; renderReading();
  const withEx = shuffle(pool.filter(w => w.examples.some(e => wordRegex(w.word).test(e.en))));
  const noEx = shuffle(pool.filter(w => !withEx.includes(w)));
  const chosen = [...withEx, ...noEx].slice(0, Read.n);
  const items = [], skipped = [];
  let fromVdict = 0;
  await Promise.all(chosen.map(async w => {
    const own = shuffle(w.examples.filter(e => wordRegex(w.word).test(e.en)))[0];
    if (own) { items.push({ w, en: own.en, vi: own.vi }); return; }
    const ex = await vdictExample(w.word);
    if (ex) { items.push({ w, ...ex }); fromVdict++; } else skipped.push(w.word);
  }));
  Read.busy = false;
  if (items.length < 2) { Read.passage = null; renderReading(); toast('Chưa đủ câu ví dụ để tạo đoạn văn. Hãy thêm câu ví dụ cho các từ (hoặc dùng Tra từ điển).', 'error'); return; }
  const order = shuffle(items);
  const conns = shuffle(CONN);
  const sentences = order.map((it, i) => {
    let en = it.en.trim().replace(/\s+/g, ' '); if (!/[.!?]["”’')]?$/.test(en)) en += '.';
    let vi = (it.vi || '').trim();
    const last = i === order.length - 1;
    if (i > 0 && LOWER_OK.test(en) && (last || Math.random() < 0.5)) {
      const [ce, cv] = last ? ['Finally,', 'Cuối cùng,'] : (conns.pop() || ['Also,', 'Ngoài ra,']);
      en = ce + ' ' + en[0].toLowerCase() + en.slice(1);
      if (vi) vi = cv + ' ' + vi[0].toLowerCase() + vi.slice(1);
    }
    return { en, vi, id: it.w.id };
  });
  const tag = readSrc().startsWith('tag:') ? readSrc().slice(4) : '';
  Read.passage = { title: tag ? `Chủ đề: ${tag}` : 'Đoạn văn luyện đọc', sentences, ids: order.map(it => it.w.id), skipped, fromVdict };
  renderReading();
  logPractice('reading');
}
function renderReading() {
  Reader.stop(); Read.speaking = -1;
  const view = $('#view');
  if (wordPool().length < 2) { view.innerHTML = `${backToStudy()}<div class="card empty"><h3>Cần ít nhất 2 từ vựng</h3><p>Hãy thêm từ và câu ví dụ vào sổ trước nhé.</p><button class="btn primary" data-act="add">${icon('plus')}Thêm từ</button></div>`; return; }
  const src = readSrc();
  const tab = (k, label) => `<button type="button" role="tab" aria-selected="${Read.tab === k}" class="${Read.tab === k ? 'on' : ''}" data-l="r-tab" data-t="${k}">${label}</button>`;
  view.innerHTML = `<div class="learn-wrap">
    ${backToStudy()}
    <div class="seg wide" role="tablist">${tab('gen', 'Đoạn văn từ sổ từ vựng')}${tab('custom', 'Dán văn bản của bạn')}</div>
    ${Read.tab === 'gen' ? `
    <section class="card read-opts">
      <div class="field"><label for="rSrc">Học từ nào?</label><select id="rSrc">${srcOptions().map(([v, l]) => `<option value="${esc(v)}" ${src === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
      <div class="field"><label for="rN">Số từ</label><select id="rN">${[4, 6, 8, 10].map(n => `<option ${Read.n === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <button type="button" class="btn primary" data-l="r-gen" ${Read.busy ? 'disabled' : ''}>${icon('sparkle', 'sm')}${Read.busy ? 'Đang tạo…' : Read.passage ? 'Tạo đoạn văn khác' : 'Tạo đoạn văn'}</button>
    </section>
    ${Read.passage ? readingCardHTML() : `<div class="card read-intro"><p>Ứng dụng ghép <b>các câu ví dụ</b> của những từ bạn đang học (lấy từ sổ của bạn, nếu thiếu thì lấy từ vdict.com) thành một đoạn văn ngắn. Các từ cần học được tô màu, chạm vào để xem nghĩa.</p>
      <p>Đọc đoạn văn, bấm <b>Đọc cả đoạn</b> để nghe giọng mẫu, rồi làm <b>Bài tập điền từ</b> để kiểm tra trí nhớ.</p></div>`}`
    : `<section class="card">
      <label class="sent-label" for="rCustom">Dán một đoạn văn tiếng Anh (bài báo, truyện, bài đọc…)</label>
      <textarea id="rCustom" rows="6" placeholder="Paste an English text here…">${esc(Read.custom)}</textarea>
      <div class="sent-actions"><button type="button" class="btn primary" data-l="r-custom">${icon('sparkle', 'sm')}Tìm từ trong sổ &amp; hiển thị</button></div>
    </section>${Read.customOut ? customCardHTML() : ''}`}
  </div>`;
  $('#rSrc')?.addEventListener('change', e => {
    // Chọn ở đây = cài đặt riêng của thẻ Đọc hiểu (trùng cài đặt chung thì bỏ cài đặt riêng)
    const s = Store.settings, g = globalOpts(), v = e.target.value;
    s.modeOpts = { ...(s.modeOpts || {}) };
    if (v === g.source) delete s.modeOpts.reading; else s.modeOpts.reading = { source: v, size: g.size, dir: g.dir };
    Store.saveSettings();
  });
  $('#rN')?.addEventListener('change', e => { Read.n = +e.target.value; });
  $('#rCustom')?.addEventListener('input', e => { Read.custom = e.target.value; });
}
function readTargets(ids) { return ids.map(id => Store.byId(id)).filter(Boolean).map(w => ({ id: w.id, word: w.word })); }
function readingCardHTML() {
  const P = Read.passage, targets = readTargets(P.ids);
  const words = P.ids.map(id => Store.byId(id)).filter(Boolean);
  const body = Read.quiz ? quizPassageHTML() : Read.showVi
    ? `<div class="r-lines">${P.sentences.map((s, i) => `<div class="r-line"><span class="rs" data-ri="${i}">${markHTML(s.en, targets)}</span>${s.vi ? `<div class="vi">${esc(s.vi)}</div>` : ''}</div>`).join('')}</div>`
    : `<p class="r-para">${P.sentences.map((s, i) => `<span class="rs" data-ri="${i}">${markHTML(s.en, targets)}</span>`).join(' ')}</p>`;
  return `<section class="card reading">
    <div class="r-head"><div><h3>${esc(P.title)}</h3><span class="small muted">${words.length} từ cần học · chạm vào câu để nghe riêng câu đó</span></div></div>
    <div class="r-tools">
      ${Read.quiz ? `<button type="button" class="btn sm" data-l="r-quiz-off">${icon('left', 'sm')}Quay lại đoạn văn</button>`
        : `<button type="button" class="btn sm primary" data-l="r-play">${icon('play', 'sm')}<span>Đọc cả đoạn</span></button>
        <button type="button" class="btn sm" data-l="r-vi" aria-pressed="${Read.showVi}">${icon('eye', 'sm')}${Read.showVi ? 'Ẩn dịch nghĩa' : 'Hiện dịch nghĩa'}</button>
        <button type="button" class="btn sm" data-l="r-quiz">${icon('quiz', 'sm')}Bài tập điền từ</button>`}
    </div>
    <div class="r-body" id="rBody">${body}<div class="r-pop hidden" id="rPop"></div></div>
    ${Read.quiz ? '' : `<h4 class="r-gl-title">Từ vựng trong đoạn</h4>
    <div class="r-gloss">${words.map(w => `<div class="g-item">${speakBtn(w.word)}<div><b>${esc(w.word)}</b>${w.ipa ? ` <span class="muted small">${esc(w.ipa)}</span>` : ''} ${posTag(w.pos)}<div class="small">${esc(shortMeaning(w, 80))}</div></div></div>`).join('')}</div>`}
    ${P.skipped.length ? `<p class="tiny muted">Chưa có câu ví dụ nên chưa đưa vào đoạn văn: ${P.skipped.map(esc).join(', ')}.</p>` : ''}
    <p class="tiny muted">Đoạn văn được ghép từ câu ví dụ trong sổ của bạn${P.fromVdict ? ` và ${P.fromVdict} câu từ vdict.com` : ''}, nên các câu có thể không liên quan chặt chẽ với nhau.</p>
  </section>`;
}
function quizPassageHTML() {
  const P = Read.passage, Q = Read.quiz;
  const bank = shuffle(Q.items.map(x => x.word));
  return `<p class="small muted">Chọn từ phù hợp cho mỗi chỗ trống. Trong đoạn văn, từ có thể ở dạng biến đổi (thêm -s, -ed, -ing…); hãy chọn <b>từ gốc</b>.</p>
    <p class="r-para">${P.sentences.map((s, i) => {
      const it = Q.items.find(x => x.si === i);
      if (!it) return esc(s.en);
      const a = Q.answers[it.k] || '', ok = Q.checked && normAns(a) === normAns(it.word);
      const sel = `<select class="blank ${Q.checked ? ok ? 'ok' : 'no' : ''}" data-qk="${it.k}" ${Q.checked ? 'disabled' : ''} aria-label="Chỗ trống ${it.k + 1}"><option value="">(${it.k + 1}) …</option>${bank.map(b => `<option ${normAns(a) === normAns(b) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>${Q.checked && !ok ? `<span class="ans">${esc(it.used)}</span>` : ''}`;
      return esc(s.en.slice(0, it.a)) + sel + esc(s.en.slice(it.b));
    }).join(' ')}</p>
    ${Q.checked ? `<div class="q-score">Bạn điền đúng <b>${Q.score}/${Q.items.length}</b> chỗ trống ${Q.score === Q.items.length ? '🎉' : ''}</div>
      <div class="sent-actions"><button type="button" class="btn" data-l="r-quiz">${icon('repeat', 'sm')}Làm lại</button><button type="button" class="btn primary" data-l="r-gen">${icon('sparkle', 'sm')}Đoạn văn khác</button></div>`
      : `<div class="sent-actions"><button type="button" class="btn primary" data-l="r-quiz-check">${icon('check', 'sm')}Kiểm tra</button></div>`}`;
}
function makeQuiz() {
  const P = Read.passage; const items = [];
  P.sentences.forEach((s, si) => {
    const w = Store.byId(s.id); if (!w) return;
    const re = wordRegex(w.word); const m = re.exec(s.en);
    if (m) items.push({ k: items.length, si, a: m.index, b: m.index + m[0].length, used: m[0], word: w.word });
  });
  Read.quiz = { items, answers: {}, checked: false, score: 0 };
}
function customCardHTML() {
  const O = Read.customOut;
  return `<section class="card reading">
    <div class="r-head"><div><h3>Văn bản của bạn</h3><span class="small muted">${O.ids.length ? `Tìm thấy ${O.ids.length} từ có trong sổ (được tô màu)` : 'Không thấy từ nào có trong sổ của bạn'}</span></div></div>
    <div class="r-tools"><button type="button" class="btn sm primary" data-l="r-play">${icon('play', 'sm')}<span>Đọc cả đoạn</span></button></div>
    <div class="r-body" id="rBody"><p class="r-para">${O.sentences.map((s, i) => `<span class="rs" data-ri="${i}">${markHTML(s, readTargets(O.ids))}</span>`).join(' ')}</p><div class="r-pop hidden" id="rPop"></div></div>
  </section>`;
}
function readSentences() { return Read.tab === 'custom' ? (Read.customOut?.sentences || []) : (Read.passage?.sentences.map(s => s.en) || []); }
function setSpeaking(i) {
  Read.speaking = i;
  $$('#rBody .rs').forEach(el => el.classList.toggle('speaking', +el.dataset.ri === i));
  const b = $('[data-l="r-play"]');
  if (b) b.innerHTML = Reader.playing && i >= 0 ? `${icon('stop', 'sm')}<span>Dừng đọc</span>` : `${icon('play', 'sm')}<span>Đọc cả đoạn</span>`;
}
function showWordPop(mark) {
  const w = Store.byId(mark.dataset.wid), pop = $('#rPop'), body = $('#rBody');
  if (!w || !pop) return;
  pop.innerHTML = `<div class="row"><b>${esc(w.word)}</b>${w.ipa ? `<span class="muted small">${esc(w.ipa)}</span>` : ''}${posTag(w.pos)}<span class="spacer"></span>${speakBtn(w.word)}</div>
    <div class="small">${esc(shortMeaning(w, 120))}</div>
    <button type="button" class="link-btn small" data-l="r-detail" data-wid="${w.id}">Xem chi tiết từ</button>`;
  pop.classList.remove('hidden');
  const r = mark.getBoundingClientRect(), br = body.getBoundingClientRect();
  const left = Math.max(0, Math.min(r.left - br.left, br.width - pop.offsetWidth));
  pop.style.left = left + 'px'; pop.style.top = (r.bottom - br.top + 6) + 'px';
  TTS.speak(w.word);
}

/* =========================================================
   3. TRÒ CHƠI TỪ VỰNG
   ========================================================= */
const GAME_DEF = {
  match: { name: 'Lật thẻ ghép đôi', style: 'Trí nhớ · Giải đố', icon: 'cards', c: 'c1', min: 3,
    desc: 'Lật hai thẻ mỗi lượt để ghép từ tiếng Anh với nghĩa tiếng Việt. Càng ít lượt và càng nhanh thì điểm càng cao.' },
  rain: { name: 'Mưa từ vựng', style: 'Phản xạ · Tốc độ', icon: 'keyboard', c: 'c3', min: 3,
    desc: 'Nghĩa tiếng Việt rơi từ trên xuống. Gõ đúng từ tiếng Anh trước khi nó chạm đất. Bạn có 3 mạng.' },
  guess: { name: 'Bông hoa từ vựng', style: 'Suy luận · Đoán chữ', icon: 'sparkle', c: 'c5', min: 1,
    desc: 'Nhìn nghĩa, đoán từng chữ cái của từ bí ẩn. Mỗi lần đoán sai, bông hoa rụng một cánh.' },
  listen: { name: 'Nghe & chọn nghĩa', style: 'Nghe · Âm thanh', icon: 'headphones', c: 'c6', min: 4,
    desc: 'Không nhìn chữ, chỉ nghe máy đọc một từ tiếng Anh rồi chọn nghĩa đúng trong 4 đáp án. Đúng ngay lần nghe đầu được thưởng thêm điểm.' },
  order: { name: 'Xếp câu', style: 'Xây dựng · Ngữ pháp', icon: 'article', c: 'c7', min: 1,
    desc: 'Các chữ trong một câu ví dụ bị xáo trộn. Chạm vào từng mảnh theo đúng thứ tự để ghép lại câu hoàn chỉnh.' }
};
const Games = { cur: null, st: null, raf: 0, timer: 0, pool: null };
const gPool = () => Games.pool || wordPool();
function gameBest(k, v) {
  let b = {}; try { b = JSON.parse(localStorage.getItem('vn.games') || '{}'); } catch { /* ignore */ }
  if (v === undefined) return b[k] || 0;
  const rec = v > (b[k] || 0); if (rec) { b[k] = v; try { localStorage.setItem('vn.games', JSON.stringify(b)); } catch { /* ignore */ } }
  return rec;
}
function gameCards() {
  return Object.entries(GAME_DEF).map(([k, g]) => `<div class="mode-wrap"><button class="mode game-card" data-game="${k}"><div class="ic ${g.c}">${icon(g.icon)}</div>
    <div><b>${g.name}</b><em>${g.style}</em><span>${g.desc}</span>${gameBest(k) ? `<span class="best">🏆 Kỷ lục: ${gameBest(k)} điểm</span>` : ''}${optLine('g-' + k)}</div></button>${optBtn('g-' + k, g.name)}${pinBtn('g-' + k, g.name)}</div>`).join('');
}
function stopGame() { cancelAnimationFrame(Games.raf); clearInterval(Games.timer); Games.raf = 0; Games.timer = 0; }
function startGame(k) {
  const g = GAME_DEF[k];
  if (wordPool().length < g.min) { toast(`Cần ít nhất ${g.min} từ (có nghĩa) trong sổ để chơi.`); return; }
  const pool = idsToPool(modeIds('g-' + k)), need = k === 'listen' ? 1 : g.min;
  if (pool.length < need) { toast(`Nhóm “Học từ nào?” đang chọn chỉ có ${pool.length} từ, trò này cần ít nhất ${need} từ. Hãy đổi nhóm từ (nút ⚙ trên thẻ hoặc cài đặt chung).`); return; }
  stopGame();
  Games.pool = pool;
  const st = ({ match: matchInit, rain: rainInit, guess: guessInit, listen: listenInit, order: orderInit })[k]();
  if (!st) { toast('Trò Xếp câu cần các từ có câu ví dụ tiếng Anh (4–14 chữ). Hãy thêm câu ví dụ cho vài từ trước nhé.'); return; }
  Games.cur = k;
  Games.st = st;
  if (current !== 'games') go('games'); else renderGames();
  if (k === 'listen') listenRender(true);
}
function renderGames() {
  const view = $('#view');
  if (!Games.cur) {
    view.innerHTML = `<div class="learn-wrap">${backToStudy()}<p class="muted">Chọn một trò chơi. Các từ được lấy theo mục <b>Học từ nào?</b> và <b>Số lượng từ muốn học</b> (cài đặt chung ở trang Học, hoặc cài đặt riêng qua nút ⚙ trên từng thẻ).</p><div class="mode-grid">${gameCards()}</div></div>`;
    return;
  }
  const g = GAME_DEF[Games.cur];
  view.innerHTML = `<div class="learn-wrap game-wrap">
    <div class="sub-head"><button type="button" class="btn ghost sm" data-l="g-hub">${icon('left', 'sm')}Các trò chơi</button>
      <b class="g-title">${g.name}</b><span class="spacer"></span><span class="small muted">🏆 ${gameBest(Games.cur)}</span></div>
    <div id="gameBox"></div></div>`;
  ({ match: matchRender, rain: rainRender, guess: guessRender, listen: listenRender, order: orderRender })[Games.cur]();
}
function gameOverHTML(k, score, extra, list) {
  const rec = gameBest(k, score);
  logPractice('games');
  return `<div class="card g-over">
    <div class="g-trophy">${icon('trophy', 'lg')}</div>
    <h2>${rec ? 'Kỷ lục mới! 🎉' : 'Kết thúc!'}</h2>
    <div class="score">${score} điểm</div>
    <div class="muted">${extra}</div>
    ${list?.length ? `<ul class="g-list">${list.map(x => `<li class="${x.ok === false ? 'no' : ''}">${speakBtn(x.w.word)}<b>${esc(x.w.word)}</b><span class="muted">${esc(shortMeaning(x.w, 60))}</span></li>`).join('')}</ul>` : ''}
    <div class="row" style="justify-content:center;margin-top:16px">
      <button type="button" class="btn primary" data-game="${k}">${icon('repeat', 'sm')}Chơi lại</button>
      <button type="button" class="btn" data-l="g-hub">Trò chơi khác</button></div></div>`;
}

/* ----- 3a. Lật thẻ ghép đôi ----- */
function matchInit() {
  const ws = shuffle(gPool()).slice(0, 6);
  const cards = shuffle(ws.flatMap(w => [{ id: w.id, k: 'w', t: w.word }, { id: w.id, k: 'm', t: shortMeaning(w, 40) }]));
  return { ws, cards, open: [], done: new Set(), moves: 0, t0: 0, time: 0, lock: false, over: false };
}
function matchRender() {
  const S = Games.st, box = $('#gameBox');
  if (S.over) { box.innerHTML = gameOverHTML('match', S.score, `${S.ws.length} cặp · ${S.moves} lượt lật · ${S.time} giây`, S.ws.map(w => ({ w }))); return; }
  box.innerHTML = `<div class="g-stats"><span>⏱ <b id="mTime">${S.time}</b> giây</span><span>🔁 <b>${S.moves}</b> lượt</span><span>✅ <b>${S.done.size}</b>/${S.ws.length} cặp</span></div>
    <div class="m-grid">${S.cards.map((c, i) => {
      const up = S.open.includes(i) || S.done.has(c.id);
      return `<button type="button" class="mcard ${up ? 'up' : ''} ${S.done.has(c.id) ? 'done' : ''} k-${c.k}" data-l="m-flip" data-i="${i}" aria-label="${up ? esc(c.t) : 'Thẻ úp'}">
        <span class="face back" aria-hidden="true">?</span><span class="face front"><small>${c.k === 'w' ? 'EN' : 'VI'}</small>${esc(c.t)}</span></button>`;
    }).join('')}</div>
    <p class="small muted center">Lật 2 thẻ: một thẻ <b>từ tiếng Anh (EN)</b> và một thẻ <b>nghĩa (VI)</b> của cùng một từ.</p>`;
}
function matchFlip(i) {
  const S = Games.st; const c = S.cards[i];
  if (S.over || S.lock || S.open.includes(i) || S.done.has(c.id)) return;
  if (!S.t0) { S.t0 = Date.now(); Games.timer = setInterval(() => { S.time = Math.round((Date.now() - S.t0) / 1000); const el = $('#mTime'); if (el) el.textContent = S.time; }, 500); }
  S.open.push(i);
  if (c.k === 'w') TTS.speak(c.t);
  if (S.open.length === 2) {
    S.moves++;
    const [a, b] = S.open.map(x => S.cards[x]);
    if (a.id === b.id && a.k !== b.k) {
      S.done.add(a.id); S.open = [];
      if (S.done.size === S.ws.length) {
        clearInterval(Games.timer); S.time = Math.max(1, Math.round((Date.now() - S.t0) / 1000));
        S.score = Math.max(50, Math.round(1000 - S.time * 4 - Math.max(0, S.moves - S.ws.length) * 25));
        S.over = true; setTimeout(() => { if (Games.st === S && current === 'games') matchRender(); }, 500);
      }
    } else { S.lock = true; setTimeout(() => { S.open = []; S.lock = false; if (Games.st === S && current === 'games') matchRender(); }, 950); }
  }
  matchRender();
}

/* ----- 3b. Mưa từ vựng ----- */
function rainInit() { return { drops: [], score: 0, combo: 0, lives: 3, level: 1, popped: 0, missed: [], caught: [], spawnIn: 0, last: 0, started: false, over: false, paused: false, pool: shuffle(gPool()), pi: 0, nid: 1 }; }
function rainRender() {
  const S = Games.st, box = $('#gameBox');
  if (S.over) {
    box.innerHTML = gameOverHTML('rain', S.score, `Cấp độ ${S.level} · gõ đúng ${S.popped} từ · bỏ lỡ ${S.missed.length} từ`, [...S.missed.map(w => ({ w, ok: false })), ...S.caught.slice(-6).map(w => ({ w }))]);
    return;
  }
  box.innerHTML = `<div class="g-stats"><span>⭐ <b id="rScore">${S.score}</b></span><span id="rLives">${'❤️'.repeat(S.lives)}${'🤍'.repeat(3 - S.lives)}</span><span>Cấp <b id="rLevel">${S.level}</b></span><span id="rCombo" class="combo"></span></div>
    <form id="rainForm" class="rain-form" autocomplete="off"><input id="rainIn" placeholder="Gõ từ tiếng Anh rồi nhấn Enter" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Gõ từ tiếng Anh"></form>
    <div class="rain-area" id="rainArea">${S.started ? '' : `<div class="rain-start"><p>Mỗi “giọt mưa” là <b>nghĩa tiếng Việt</b> của một từ.<br>Gõ đúng từ tiếng Anh trước khi giọt mưa chạm đất.</p>
      <button type="button" class="btn primary lg" data-l="rain-go">${icon('play')}Bắt đầu</button></div>`}<div class="rain-ground"></div></div>`;
  const inp = $('#rainIn');
  inp.addEventListener('input', () => rainTry(false));
  $('#rainForm').addEventListener('submit', e => { e.preventDefault(); rainTry(true); });
  if (S.started) { S.drops.forEach(d => $('#rainArea').appendChild(d.el)); inp.focus(); }
}
function rainStart() {
  const S = Games.st; S.started = true; S.last = 0;
  $('.rain-start')?.remove(); $('#rainIn')?.focus();
  Games.raf = requestAnimationFrame(rainLoop);
}
function rainSpawn() {
  const S = Games.st, area = $('#rainArea'); if (!area) return;
  const onScreen = new Set(S.drops.map(d => d.w.id));
  let w, tries = 0;
  do { if (S.pi >= S.pool.length) { S.pool = shuffle(S.pool); S.pi = 0; } w = S.pool[S.pi++]; } while (onScreen.has(w.id) && tries++ < S.pool.length);
  if (onScreen.has(w.id)) return;
  const el = document.createElement('div');
  el.className = 'drop';
  el.innerHTML = `<span class="dm">${esc(shortMeaning(w, 34))}</span>${w.pos ? `<span class="dp">${esc(POS_SHORT[w.pos] || w.pos)}</span>` : ''}<span class="dh"></span>`;
  area.appendChild(el);
  const x = Math.random() * Math.max(0, area.clientWidth - el.offsetWidth - 8) + 4;
  const d = { id: S.nid++, w, el, x, y: -el.offsetHeight, speed: 22 + S.level * 6 + Math.random() * 10, hinted: false };
  el.style.transform = `translate(${x}px,${d.y}px)`;
  S.drops.push(d);
}
function rainLoop(ts) {
  const S = Games.st; if (!S || S.over || Games.cur !== 'rain' || current !== 'games') return;
  const area = $('#rainArea'); if (!area) return;
  const dt = S.last ? Math.min(100, ts - S.last) : 16; S.last = ts;
  if (!S.paused) {
    S.spawnIn -= dt;
    if (S.spawnIn <= 0) { rainSpawn(); S.spawnIn = Math.max(1150, 2900 - S.level * 180); }
    const H = area.clientHeight - 6;
    for (const d of [...S.drops]) {
      d.y += d.speed * dt / 1000;
      d.el.style.transform = `translate(${d.x}px,${d.y}px)`;
      if (!d.hinted && d.y > H * 0.55) { d.hinted = true; d.el.querySelector('.dh').textContent = d.w.word[0] + '…'; }
      if (d.y + d.el.offsetHeight >= H) rainMiss(d);
    }
  }
  if (!S.over) Games.raf = requestAnimationFrame(rainLoop);
}
function rainTry(enter) {
  const S = Games.st, inp = $('#rainIn'); if (!S?.started || S.over) return;
  const v = normAns(inp.value); if (!v) return;
  const d = S.drops.find(x => normAns(x.w.word) === v);
  if (d) {
    S.drops = S.drops.filter(x => x !== d);
    S.combo++; S.popped++; S.score += 10 + Math.min(S.combo - 1, 10) * 2; S.caught.push(d.w);
    if (S.popped % 5 === 0) S.level++;
    d.el.classList.add('pop'); d.el.innerHTML = `<span class="dm">${esc(d.w.word)}</span>`; setTimeout(() => d.el.remove(), 450);
    inp.value = ''; TTS.speak(d.w.word);
    $('#rScore').textContent = S.score; $('#rLevel').textContent = S.level;
    $('#rCombo').textContent = S.combo > 1 ? `🔥 x${S.combo}` : '';
  } else if (enter) { S.combo = 0; $('#rCombo').textContent = ''; inp.classList.remove('shake'); void inp.offsetWidth; inp.classList.add('shake'); }
}
function rainMiss(d) {
  const S = Games.st;
  S.drops = S.drops.filter(x => x !== d);
  S.lives--; S.combo = 0; S.missed.push(d.w);
  d.el.classList.add('miss'); d.el.innerHTML = `<span class="dm">${esc(d.w.word)}</span>`; setTimeout(() => d.el.remove(), 900);
  $('#rLives').textContent = '❤️'.repeat(Math.max(0, S.lives)) + '🤍'.repeat(3 - Math.max(0, S.lives));
  $('#rCombo').textContent = '';
  if (S.lives <= 0) { S.over = true; cancelAnimationFrame(Games.raf); setTimeout(() => { if (Games.st === S && current === 'games') rainRender(); }, 900); }
}

/* ----- 3c. Bông hoa từ vựng (đoán chữ) ----- */
const PETALS = 6;
function guessInit() {
  let ws = shuffle(gPool().filter(w => /[a-z]/i.test(w.word) && w.word.length <= 22));
  ws = [...ws.filter(w => !/\s/.test(w.word)), ...ws.filter(w => /\s/.test(w.word))].slice(0, 5);
  return { ws: shuffle(ws), i: 0, guessed: new Set(), wrong: 0, hint: false, state: 'play', score: 0, results: [], over: false };
}
const gLetters = w => [...new Set(w.word.toLowerCase().replace(/[^a-z]/g, ''))];
function flowerSVG(left) {
  return `<svg class="flower" viewBox="0 0 120 150" aria-label="Bông hoa còn ${left} cánh">
    <path d="M60 78 C60 110 58 125 60 148" stroke="#16a34a" stroke-width="4" fill="none"/>
    <path d="M60 118 C44 106 32 110 28 118 C40 124 52 124 60 118Z" fill="#22c55e"/><path d="M60 128 C76 116 88 120 92 128 C80 134 68 134 60 128Z" fill="#22c55e"/>
    ${[...Array(PETALS)].map((_, i) => `<ellipse class="petal ${i >= left ? 'gone' : ''}" cx="60" cy="30" rx="13" ry="24" transform="rotate(${i * 60} 60 52)" />`).join('')}
    <circle cx="60" cy="52" r="13" fill="#f59e0b"/></svg>`;
}
function guessRender() {
  const S = Games.st, box = $('#gameBox');
  if (S.over) { box.innerHTML = gameOverHTML('guess', S.score, `Đoán đúng ${S.results.filter(r => r.ok).length}/${S.results.length} từ`, S.results); return; }
  const w = S.ws[S.i];
  const solved = gLetters(w).every(c => S.guessed.has(c));
  const show = S.state !== 'play';
  const slots = [...w.word].map(ch => /[a-z]/i.test(ch) ? `<span class="slot ${S.guessed.has(ch.toLowerCase()) || show ? 'on' : ''} ${show && !S.guessed.has(ch.toLowerCase()) ? 'miss' : ''}">${S.guessed.has(ch.toLowerCase()) || show ? esc(ch) : ''}</span>` : ch === ' ' ? '<span class="gap"></span>' : `<span class="slot on sym">${esc(ch)}</span>`).join('');
  const ex = w.examples.find(e => wordRegex(w.word).test(e.en));
  box.innerHTML = `<div class="g-stats"><span>Từ <b>${S.i + 1}</b>/${S.ws.length}</span><span>⭐ <b>${S.score}</b></span><span>🌸 ${PETALS - S.wrong}/${PETALS} cánh</span></div>
    <div class="guess-top">${flowerSVG(PETALS - S.wrong)}
      <div class="g-clue card"><div class="small muted">Nghĩa của từ bí ẩn ${posTag(w.pos)}</div><div class="g-mean">${esc(shortMeaning(w, 90))}</div>
        ${S.hint || show ? `${w.ipa ? `<div class="muted">${esc(w.ipa)}</div>` : ''}${ex ? `<div class="small g-ex">“${esc(ex.en.replace(wordRegex(w.word), m => '_'.repeat(Math.min(m.length, 10))))}”</div>` : ''}`
          : `<button type="button" class="link-btn small" data-l="gu-hint">💡 Gợi ý (phiên âm, câu ví dụ): −5 điểm</button>`}</div></div>
    <div class="slots">${slots}</div>
    ${show ? `<div class="g-reveal ${S.state}"><b>${S.state === 'won' ? '🎉 Chính xác!' : '🥀 Hết cánh hoa rồi!'}</b> Từ cần tìm là <b>${esc(w.word)}</b> ${speakBtn(w.word)}
        <button type="button" class="btn primary" data-l="gu-next">${S.i + 1 < S.ws.length ? 'Từ tiếp theo' : 'Xem kết quả'} ${icon('right', 'sm')}</button></div>`
      : `<div class="keys">${'qwertyuiopasdfghjklzxcvbnm'.split('').map(c => `<button type="button" class="key ${S.guessed.has(c) ? (w.word.toLowerCase().includes(c) ? 'hit' : 'bad') : ''}" data-l="gu-key" data-k="${c}" ${S.guessed.has(c) ? 'disabled' : ''}>${c}</button>`).join('')}</div>
        <p class="small muted center">Chạm vào chữ cái (hoặc gõ trên bàn phím) để đoán.</p>`}`;
  if (solved && S.state === 'play') guessEnd(true);
}
function guessKey(c) {
  const S = Games.st; if (!S || S.over || S.state !== 'play' || S.guessed.has(c)) return;
  const w = S.ws[S.i];
  S.guessed.add(c);
  if (!w.word.toLowerCase().includes(c)) { S.wrong++; if (S.wrong >= PETALS) return guessEnd(false); }
  else if (gLetters(w).every(x => S.guessed.has(x))) return guessEnd(true);
  guessRender();
}
function guessEnd(won) {
  const S = Games.st, w = S.ws[S.i];
  S.state = won ? 'won' : 'lost';
  if (won) S.score += Math.max(5, 10 + (PETALS - S.wrong) * 5 - (S.hint ? 5 : 0));
  S.results.push({ w, ok: won });
  TTS.speak(w.word);
  guessRender();
}
function guessNext() {
  const S = Games.st;
  if (S.i + 1 >= S.ws.length) { S.over = true; return guessRender(); }
  Object.assign(S, { i: S.i + 1, guessed: new Set(), wrong: 0, hint: false, state: 'play' });
  guessRender();
}

/* ----- 3d. Nghe & chọn nghĩa (luyện nghe) ----- */
const HAS_TTS = 'speechSynthesis' in window;
function listenInit() {
  const pool = wordPool();   // đáp án nhiễu lấy từ cả sổ
  const ws = shuffle(gPool()).slice(0, 8);
  const rounds = ws.map(w => {
    const mean = shortMeaning(w, 60), seen = new Set([mean.toLowerCase()]);
    const others = shuffle(pool.filter(x => x.id !== w.id)).filter(x => { const k = shortMeaning(x, 60).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3);
    return { w, opts: shuffle([w, ...others]) };
  });
  return { rounds, i: 0, score: 0, streak: 0, plays: 0, picked: null, results: [], over: false };
}
function listenSay(slow) {
  const S = Games.st, w = S?.rounds[S.i]?.w; if (!w) return;
  S.plays++; TTS.speak(w.word, slow ? 0.55 : undefined);
  const el = $('#liPlays'); if (el) el.textContent = S.plays;
}
function listenRender(autoplay) {
  const S = Games.st, box = $('#gameBox');
  if (S.over) { box.innerHTML = gameOverHTML('listen', S.score, `Nghe đúng ${S.results.filter(r => r.ok).length}/${S.results.length} từ`, S.results); return; }
  const R = S.rounds[S.i], done = S.picked !== null;
  box.innerHTML = `<div class="g-stats"><span>Câu <b>${S.i + 1}</b>/${S.rounds.length}</span><span>⭐ <b>${S.score}</b></span>${S.streak > 1 ? `<span class="combo">🔥 ${S.streak} liên tiếp</span>` : ''}</div>
    <div class="card li-stage">
      <button type="button" class="li-play" data-l="li-play" aria-label="Nghe từ">${icon('vol', 'lg')}</button>
      <div class="li-side">
        ${done ? `<div class="li-word">${esc(R.w.word)} ${R.w.ipa ? `<span class="muted">${esc(R.w.ipa)}</span>` : ''}</div>`
          : HAS_TTS ? '<div class="li-q">Bạn nghe thấy từ gì? Chọn nghĩa đúng.</div>' : `<div class="li-q">Trình duyệt không đọc được âm thanh. Từ cần đoán: <b>${esc(R.w.word)}</b></div>`}
        <div class="row small"><button type="button" class="btn sm ghost" data-l="li-slow">${icon('snail', 'sm')}Nghe chậm</button><span class="muted">Đã nghe <b id="liPlays">${S.plays}</b> lần</span></div>
      </div>
    </div>
    <div class="li-opts">${R.opts.map((o, j) => {
      const cls = !done ? '' : o.id === R.w.id ? 'ok' : j === S.picked ? 'no' : 'dim';
      return `<button type="button" class="li-opt ${cls}" data-l="li-pick" data-j="${j}" ${done ? 'disabled' : ''}><kbd>${j + 1}</kbd><span class="lo-t">${esc(shortMeaning(o, 60))}</span>${posTag(o.pos)}</button>`;
    }).join('')}</div>
    ${done ? `<div class="g-reveal ${S.results[S.results.length - 1].ok ? 'won' : 'lost'}"><b>${S.results[S.results.length - 1].ok ? '🎉 Chính xác!' : '😅 Chưa đúng.'}</b> “${esc(R.w.word)}” nghĩa là <b>${esc(shortMeaning(R.w, 60))}</b>
        <button type="button" class="btn primary" data-l="li-next">${S.i + 1 < S.rounds.length ? 'Từ tiếp theo' : 'Xem kết quả'} ${icon('right', 'sm')}</button></div>`
      : '<p class="small muted center">Bấm loa để nghe lại · phím 1–4 để chọn · phím cách để nghe lại</p>'}`;
  if (autoplay && HAS_TTS) setTimeout(() => { if (Games.st === S && current === 'games' && S.picked === null) listenSay(); }, 350);
}
function listenPick(j) {
  const S = Games.st; if (!S || S.over || S.picked !== null) return;
  const R = S.rounds[S.i]; const ok = R.opts[j]?.id === R.w.id; if (!R.opts[j]) return;
  S.picked = j;
  if (ok) { S.streak++; S.score += 10 + (S.plays <= 1 ? 5 : 0) + Math.min(S.streak - 1, 5) * 2; } else S.streak = 0;
  S.results.push({ w: R.w, ok });
  listenRender();
  if (!ok) TTS.speak(R.w.word);
}
function listenNext() {
  const S = Games.st;
  if (S.i + 1 >= S.rounds.length) { S.over = true; return listenRender(); }
  Object.assign(S, { i: S.i + 1, plays: 0, picked: null });
  listenRender(true);
}

/* ----- 3e. Xếp câu (ghép lại câu ví dụ) ----- */
function orderInit() {
  const cands = shuffle(gPool()).map(w => {
    const exs = shuffle(w.examples.filter(e => e.en && wordRegex(w.word).test(e.en)).filter(e => { const n = e.en.trim().split(/\s+/).length; return n >= 4 && n <= 14; }));
    return exs.length ? { w, ex: exs[0] } : null;
  }).filter(Boolean).slice(0, 5);
  if (!cands.length) return null;
  const items = cands.map(({ w, ex }) => {
    const full = ex.en.trim().replace(/\s+/g, ' ');
    const m = full.match(/^(.*?)([.!?]+["”’')]*)?$/);
    const body = m[1], end = m[2] || '';
    const toks = body.split(' ');
    const shown = toks.map((t, i) => i === 0 && !/^(I|I'm|I’m|I've|I’ll|I'll|I’d|I'd)$/.test(t) && !/^[A-Z]{2,}/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
    let order = shuffle(shown.map((t, i) => i));
    for (let k = 0; k < 4 && order.every((v, i) => shown[v] === shown[i]); k++) order = shuffle(order);
    return { w, full, vi: ex.vi || '', end, answer: shown, tiles: order.map(i => ({ t: shown[i] })) };
  });
  return { items, i: 0, pick: [], tries: 0, state: 'play', marks: null, score: 0, results: [], over: false };
}
function orderRender() {
  const S = Games.st, box = $('#gameBox');
  if (S.over) { box.innerHTML = gameOverHTML('order', S.score, `Xếp đúng ${S.results.filter(r => r.ok).length}/${S.results.length} câu`, S.results); return; }
  const it = S.items[S.i], done = S.state !== 'play';
  const ans = S.pick.map((k, p) => `<button type="button" class="tile in ${S.marks ? (S.marks[p] ? 'ok' : 'no') : ''}" data-l="or-un" data-p="${p}" ${done ? 'disabled' : ''}>${esc(it.tiles[k].t)}</button>`).join('');
  box.innerHTML = `<div class="g-stats"><span>Câu <b>${S.i + 1}</b>/${S.items.length}</span><span>⭐ <b>${S.score}</b></span>${S.tries ? `<span class="muted">Sai ${S.tries}/3 lần</span>` : ''}</div>
    <div class="card or-clue"><div class="small muted">Câu có dùng từ <b class="tw-c">${esc(it.w.word)}</b> ${posTag(it.w.pos)} · ${esc(shortMeaning(it.w, 50))}</div>
      ${it.vi ? `<div class="or-vi">🇻🇳 ${esc(it.vi)}</div>` : '<div class="small muted">Câu này chưa có bản dịch, hãy dựa vào ngữ pháp để xếp.</div>'}</div>
    <div class="or-line ${done ? S.state : ''}" aria-label="Câu bạn đang ghép">${ans || '<span class="muted small">Chạm vào các mảnh bên dưới theo thứ tự đúng…</span>'}${it.end && S.pick.length ? `<span class="or-end">${esc(it.end)}</span>` : ''}</div>
    ${done ? `<div class="g-reveal ${S.state}"><div><b>${S.state === 'won' ? '🎉 Chính xác!' : '📖 Câu đúng là:'}</b> ${esc(it.full)} ${speakBtn(it.full, '', 'Đọc câu')}</div>
        <button type="button" class="btn primary" data-l="or-next">${S.i + 1 < S.items.length ? 'Câu tiếp theo' : 'Xem kết quả'} ${icon('right', 'sm')}</button></div>`
      : `<div class="or-bank">${it.tiles.map((x, k) => `<button type="button" class="tile ${S.pick.includes(k) ? 'used' : ''}" data-l="or-add" data-k="${k}" ${S.pick.includes(k) ? 'disabled' : ''}>${esc(x.t)}</button>`).join('')}</div>
        <div class="row" style="justify-content:center;flex-wrap:wrap">
          <button type="button" class="btn ghost" data-l="or-reset" ${S.pick.length ? '' : 'disabled'}>${icon('undo', 'sm')}Làm lại</button>
          <button type="button" class="btn ghost" data-l="or-skip">Bỏ qua</button>
          <button type="button" class="btn primary" data-l="or-check" ${S.pick.length === it.tiles.length ? '' : 'disabled'}>${icon('check', 'sm')}Kiểm tra</button></div>
        <p class="small muted center">Chạm vào mảnh đã chọn để trả nó về chỗ cũ.</p>`}`;
}
function orderCheck() {
  const S = Games.st, it = S.items[S.i];
  const got = S.pick.map(k => it.tiles[k].t);
  if (got.join(' ').toLowerCase() === it.answer.join(' ').toLowerCase()) {
    S.state = 'won'; S.score += Math.max(5, 20 - S.tries * 5); S.results.push({ w: it.w, ok: true }); S.marks = null;
    TTS.speak(it.full);
  } else {
    S.tries++;
    S.marks = got.map((t, p) => t.toLowerCase() === it.answer[p].toLowerCase());
    if (S.tries >= 3) { S.state = 'lost'; S.results.push({ w: it.w, ok: false }); TTS.speak(it.full); }
    else toast(`Chưa đúng. Các mảnh màu xanh đã đúng vị trí. Còn ${3 - S.tries} lần thử.`);
  }
  orderRender();
}
function orderNext() {
  const S = Games.st;
  if (S.i + 1 >= S.items.length) { S.over = true; return orderRender(); }
  Object.assign(S, { i: S.i + 1, pick: [], tries: 0, state: 'play', marks: null });
  orderRender();
}

/* =========================================================
   4. GIỚI THIỆU & HƯỚNG DẪN
   ========================================================= */
function helpHTML() {
  const mail = CFG.contactEmail ? `<a href="mailto:${esc(CFG.contactEmail)}">${esc(CFG.contactEmail)}</a>` : '';
  return `<div class="help">
  <section class="card help-hero">
    <img src="icons/icon.svg" width="56" height="56" alt="">
    <div><h2>VocabNote – Sổ từ vựng tiếng Anh</h2>
      <p>Sổ tay từ vựng cá nhân giúp bạn <b>lưu</b> từ mới cùng nghĩa, phiên âm, câu ví dụ; <b>ôn tập</b> đúng lúc sắp quên; luyện <b>viết</b>, <b>đặt câu</b>, <b>đọc hiểu</b> và <b>chơi trò chơi</b> với chính những từ bạn đang học.
      Dữ liệu nằm trong Google Drive của bạn, dùng chung trên máy tính và điện thoại.</p></div>
  </section>

  <section class="card"><h3>🚀 Bắt đầu nhanh</h3>
    <ol class="steps">
      <li><b>Tạo Google OAuth Client ID</b> (chỉ làm 1 lần), xem mục <i>Kết nối Google Drive</i> bên dưới.</li>
      <li>Mở ứng dụng. Ở <b>bước ①</b>, bấm <b>Chọn file Client ID…</b> (hoặc <b>Tạo file mới</b> rồi dán mã), sau đó bấm <b>Đưa mã này vào ô kết nối</b>.</li>
      <li>Ở <b>bước ②</b>, bấm <b>Kết nối &amp; tải dữ liệu</b> rồi đăng nhập Google.</li>
      <li>Bấm <b>+ Thêm từ</b>, gõ từ, bấm <b>Tra từ điển</b> rồi <b>Điền tự động</b>, sau đó bấm <b>Lưu</b>.</li>
      <li>Mỗi ngày vào mục <b>Học</b> để ôn các từ đến hạn và học từ mới.</li>
      <li>Muốn mở nhanh như ứng dụng: <b>Cài đặt → Cài ứng dụng</b> (hoặc menu trình duyệt → <i>Thêm vào màn hình chính</i>).</li>
    </ol></section>

  <section class="card"><h3>📚 Các tính năng</h3>
    <details open><summary>Sổ từ vựng</summary>
      <p>Danh sách mọi từ đã lưu: tìm kiếm, lọc theo nhóm (<b>Đến hạn ôn</b>, <b>Mới</b>, <b>Đang học</b>, <b>Đã thuộc</b>, <b>★ Đánh dấu</b>), chủ đề; xem số lần học và tỉ lệ đúng.
      Bấm <b>Các nhóm từ này là gì?</b> ngay dưới hàng nhóm để xem mỗi nhóm hình thành thế nào và giúp gì cho việc học.
      Chạm vào một từ để xem chi tiết, nghe phát âm (bình thường và chậm), <b>thu âm giọng của bạn</b> để so sánh với giọng chuẩn.</p></details>
    <details><summary>Thêm / sửa từ</summary>
      <p>Gõ từ rồi bấm <b>Tra từ điển</b> để xem nội dung từ vdict.com (nghĩa, phiên âm, ví dụ, cụm từ). Bấm <b>+ Nghĩa</b>, <b>+ Ví dụ</b> để chèn từng phần, hoặc <b>Điền tự động</b>.
      Mỗi câu ví dụ có 3 phần: câu tiếng Anh, dịch nghĩa và <b>phân tích ngữ pháp</b>. Nút <b>✨ Gợi ý</b> tạo bản nháp phân tích cho bạn chỉnh sửa.</p></details>
    <details><summary>Cài đặt chung &amp; cài đặt riêng cho từng thẻ</summary>
      <p>Khung màu tím ở đầu trang <b>Học</b> là <b>cài đặt chung</b>: <i>Học từ nào?</i>, <i>Số lượng từ muốn học</i> và <i>Chiều hỏi</i> (Anh → Việt, Việt → Anh, trộn lẫn). Thay đổi ở đây áp dụng cho <b>mọi thẻ</b>: các kiểu ghi nhớ, đặt câu, đọc hiểu, học qua hình ảnh và trò chơi.</p>
      <p>Muốn một thẻ học khác đi, bấm nút <b>⚙</b> ở góc thẻ đó, chọn <b>Dùng cài đặt riêng cho thẻ này</b> rồi bấm <b>Lưu</b> (hoặc <b>Lưu &amp; bắt đầu</b>). Thẻ có cài đặt riêng hiện dòng chữ màu cam “Riêng: …”. Chọn lại <b>Dùng cài đặt chung</b> để bỏ.</p>
      <p class="small muted">Thẻ chỉ hiện những mục nó dùng: Chiều hỏi chỉ có ở Thẻ ghi nhớ, Trắc nghiệm, Gõ từ; Đọc hiểu chỉ có Học từ nào? (số từ của đoạn văn chọn trong trang Đọc hiểu). Cài đặt lưu trên từng thiết bị.</p></details>
    <details><summary>Ghi nhớ từ vựng (thẻ ghi nhớ, trắc nghiệm, gõ từ, nghe &amp; chép, viết tay)</summary>
      <p>Chọn kiểu học trong nhóm <b>Ghi nhớ từ vựng</b>. Với <b>Thẻ ghi nhớ</b>, sau khi xem đáp án bạn tự chấm mức nhớ:</p>
      <table class="rate-table"><thead><tr><th>Nút</th><th>Chọn khi</th><th>Điều gì xảy ra</th></tr></thead><tbody>
        <tr><td class="t0">😵 Quên</td><td>Không nhớ ra hoặc nhớ sai</td><td>Từ được hỏi lại ngay trong buổi học này và học lại từ đầu</td></tr>
        <tr><td class="t1">😓 Khó</td><td>Nhớ ra nhưng phải nghĩ rất lâu</td><td>Hẹn ôn lại sớm; khoảng cách tăng chậm</td></tr>
        <tr><td class="t2">🙂 Nhớ</td><td>Nhớ đúng sau một chút suy nghĩ</td><td>Hẹn ôn lại theo nhịp bình thường (lựa chọn phổ biến nhất)</td></tr>
        <tr><td class="t3">🤩 Dễ</td><td>Nhớ ngay, rất chắc chắn</td><td>Khoảng cách tăng nhanh, lâu sau mới hỏi lại</td></tr></tbody></table>
      <p class="small muted">Dòng chữ nhỏ dưới mỗi nút cho biết khi nào từ quay lại. Trên máy tính có thể nhấn phím 1–4. Các kiểu trắc nghiệm, gõ từ, nghe &amp; chép thì ứng dụng tự chấm.</p></details>
    <details><summary>Học qua hình ảnh, video</summary>
      <p>Vào <b>Học</b>, chọn từ cần học ở mục <i>Học từ nào?</i>, rồi bấm <b>Học qua hình ảnh, video</b> (nhóm <i>Luyện dùng từ trong câu</i>). Mỗi từ có:</p>
      <ul><li><b>Thông tin từ</b>: phiên âm, các nghĩa, đồng nghĩa / trái nghĩa, câu ví dụ; nút đọc, đọc chậm và <b>Thu âm</b> để so sánh với giọng chuẩn.</li>
        <li><b>Hình ảnh theo từng nghĩa</b> (mỗi dòng nghĩa trong sổ từ là một nghĩa): bấm <b>Tìm hình</b> để chọn ảnh từ kho ảnh miễn phí (Openverse, Wikimedia Commons). Thêm từ tiếng Anh vào ô tìm cho đúng nghĩa, ví dụ “river bank”. Cũng có thể dán link ảnh hoặc tải ảnh từ máy / chụp ảnh. Hình được lưu cùng sổ từ trên Google Drive. Bấm nút <b>thùng rác</b> dưới hình để xoá hình đó.</li>
        <li><b>Đặt câu theo hình</b>: chọn một hình, nhìn hình rồi đặt câu bằng <b>Gõ phím</b>, <b>Viết tay</b> hoặc <b>Nói</b>. Bấm <b>Kiểm tra câu</b> để xem lỗi ngữ pháp, chính tả, cách dùng từ trong câu và bản dịch tiếng Việt. Bấm <b>Thu âm</b> rồi <b>So sánh</b> để luyện đọc câu. Câu tốt có thể <b>Lưu làm câu ví dụ</b> (kèm bản dịch).</li>
        <li><b>Video</b>: <b>YouGlish</b> cho nghe từ trong hàng nghìn video thật; các nút <b>YouTube</b> mở video về nghĩa, cách phát âm và câu ví dụ.</li></ul></details>
    <details><summary>Đặt câu với từ vựng</summary>
      <p>Trong mục <b>Học</b>, chọn <b>Đặt câu với từ vựng</b>. Ứng dụng đưa ra một từ; bạn đặt câu bằng 1 trong 3 cách:</p>
      <ul><li><b>Gõ phím</b>: gõ thẳng vào ô <i>Câu của bạn</i>.</li>
        <li><b>Viết tay</b>: viết lên bảng bằng ngón tay/bút; ứng dụng nhận dạng chữ, chạm vào chữ đúng để nối vào câu.</li>
        <li><b>Nói</b>: bấm micro và nói, lời nói được chuyển thành chữ.</li></ul>
      <p>Sau đó bấm <b>Đọc to</b> để nghe câu, <b>Kiểm tra ngữ pháp</b> để xem lỗi và gợi ý sửa (chạm vào gợi ý để sửa ngay), hoặc <b>Lưu làm câu ví dụ</b> cho từ đó.</p></details>
    <details><summary>Ứng dụng đọc hiểu</summary>
      <p>Chọn nhóm từ (<i>Học từ nào?</i>) rồi bấm <b>Tạo đoạn văn</b>. Ứng dụng ghép các câu ví dụ của những từ đó thành đoạn văn, tô màu từ cần học (chạm để xem nghĩa).
      Bấm <b>Đọc cả đoạn</b> để nghe (câu đang đọc được tô sáng), <b>Hiện dịch nghĩa</b> để xem bản dịch từng câu, và <b>Bài tập điền từ</b> để tự kiểm tra.
      Thẻ <b>Dán văn bản của bạn</b>: dán bài báo/truyện bất kỳ, ứng dụng tô màu các từ có trong sổ và đọc to cho bạn.</p></details>
    <details><summary>Trò chơi từ vựng</summary>
      <ul><li><b>Lật thẻ ghép đôi</b> (trí nhớ): ghép thẻ từ tiếng Anh với thẻ nghĩa tiếng Việt.</li>
        <li><b>Mưa từ vựng</b> (phản xạ): gõ nhanh từ tiếng Anh cho các nghĩa đang rơi xuống.</li>
        <li><b>Bông hoa từ vựng</b> (đoán chữ): đoán từng chữ cái; sai một lần, hoa rụng một cánh.</li>
        <li><b>Nghe &amp; chọn nghĩa</b> (luyện nghe): chỉ nghe máy đọc từ, không nhìn chữ, rồi chọn nghĩa đúng trong 4 đáp án.</li>
        <li><b>Xếp câu</b> (ngữ pháp): ghép các mảnh bị xáo trộn thành câu ví dụ hoàn chỉnh. Cần có câu ví dụ trong sổ.</li></ul>
      <p class="small muted">Các từ trong trò chơi lấy theo <i>Học từ nào?</i> và <i>Số lượng từ muốn học</i> (cài đặt chung hoặc nút ⚙ của từng trò). Kỷ lục điểm được lưu trên từng thiết bị.</p></details>
    <details><summary>Luyện viết tay</summary>
      <p>Viết lại từ trên bảng bằng ngón tay hoặc bút. Chọn số dòng để chữ to/nhỏ, bật <b>Toàn màn hình</b> để có bảng viết lớn nhất. Mở từ mục <b>Học</b> → <b>Luyện viết tay</b>.</p></details>
    <details><summary>Ghim tính năng yêu thích vào menu</summary>
      <p>Mỗi thẻ trong <b>Học &amp; ôn tập</b> (các kiểu học, đặt câu, đọc hiểu, trò chơi) có nút <b>ghim</b> ở góc trên bên phải. Bấm ghim để tính năng đó hiện thêm ở menu bên trái (máy tính) hoặc thanh menu phía dưới (điện thoại, vuốt ngang nếu có nhiều mục). Bấm lại ghim, hoặc dấu × cạnh mục trong menu trái, để bỏ ghim. </p>
      <p><b>Máy tính và điện thoại có danh sách ghim riêng</b>: ghim ở màn hình rộng (menu trái) không làm đổi thanh dưới của điện thoại, và ngược lại.
      Danh sách ghim được lưu cùng sổ từ vựng trong <b>Google Drive</b> nên không mất khi thoát ra, xoá dữ liệu trình duyệt hay đổi máy. Chỉ khi bạn bỏ ghim thì mục đó mới mất, trên mọi máy cùng loại.</p></details>
    <details><summary>Thống kê</summary>
      <ul><li><b>Gợi ý cho bạn hôm nay</b>: việc nên làm tiếp theo (ôn từ đến hạn, ôn từ hay quên, học từ mới, đặt câu cho từ chưa có ví dụ…), mỗi gợi ý có nút để bắt đầu ngay.</li>
        <li><b>Hôm nay, chuỗi ngày học, tổng số từ, tỉ lệ nhớ đúng</b>, kèm thanh tiến độ.</li>
        <li><b>Lượt ôn tập 14 ngày qua</b>: cột xanh là nhớ đúng, đỏ là chưa đúng. Rê chuột / chạm vào cột để xem số liệu.</li>
        <li><b>Mức độ ghi nhớ</b>: số từ Đã thuộc / Đang học / Mới; chạm vào từng dòng để mở danh sách từ đó. Bên dưới là <b>Từ hay quên nhất</b> và nút <b>Ôn lại các từ này</b>.</li>
        <li><b>Lịch ôn tập 7 ngày tới</b>: mỗi ngày có bao nhiêu từ được hẹn ôn.</li>
        <li><b>Hoạt động 12 tuần</b>: mỗi ô là một ngày, màu càng đậm là học càng nhiều.</li></ul></details>
  </section>

  <section class="card"><h3>☁️ Kết nối Google Drive &amp; dữ liệu</h3>
    <details open><summary>Dữ liệu được lưu ở đâu?</summary>
      <p>Toàn bộ sổ từ vựng nằm trong <b>một file duy nhất</b>: <code>Google Drive › Vocab-app-folder › vocab-data.json</code> của tài khoản bạn đăng nhập. Máy tính và điện thoại dùng chung file này.
      Ứng dụng tự đồng bộ sau mỗi thay đổi; bạn cũng có thể bấm nút đồng bộ ở góc trên. Khi mất mạng vẫn học được với dữ liệu đã tải; có mạng lại sẽ tự đồng bộ.</p></details>
    <details><summary>Tạo Google OAuth Client ID &amp; kết nối Google Drive</summary>${cidGuideHTML()}</details>
    <details><summary>Đăng nhập ứng dụng &amp; tài khoản được cấp quyền</summary>
      <p>Ứng dụng chỉ dành cho tài khoản Google đã được quản trị viên cấp quyền. Khi mở ứng dụng, bạn đăng nhập Google ở trang <b>Đăng nhập VocabNote</b>. Nếu tài khoản chưa đăng ký, trang sẽ hiện thông tin liên hệ để bạn xin cấp quyền.
      Sau khi đăng nhập, bạn chỉ kết nối được Google Drive của <b>chính tài khoản đó</b>, bằng file Client ID do quản trị viên gửi. Đăng xuất ở <b>Cài đặt › Tài khoản ứng dụng</b>.</p></details>
    <details><summary>Đổi tài khoản Google</summary>
      <p>Muốn dùng tài khoản khác: đăng xuất ứng dụng rồi đăng nhập bằng tài khoản đó. Nếu ứng dụng chạy không có cổng đăng nhập: ở bước ② màn hình kết nối, chọn <b>Dùng tài khoản Google khác</b>. Ứng dụng tìm thư mục <code>Vocab-app-folder</code> và file <code>vocab-data.json</code> trong Drive của tài khoản đó: đã có thì tải lên, chưa có thì tự tạo mới.
      Mỗi Client ID dùng với mỗi tài khoản Google ứng với đúng 1 thư mục và 1 file. Đổi sang Client ID khác thì ứng dụng không thấy file cũ và sẽ tạo file mới.</p></details>
    <details><summary>File Client ID</summary>
      <p>Client ID được lưu trong file <code>vocabnote-client-id.txt</code> trên máy bạn (không lưu trong trình duyệt). Trên Chrome/Edge máy tính, ứng dụng nhớ file và tự đọc lại; trên điện thoại, file nằm trong thư mục <b>Tải về</b> và bạn chọn lại mỗi lần mở.
      Quản lý file ở <b>Cài đặt → File Google OAuth Client ID</b> (chọn file khác, sửa mã, xoá file). Khi xoá, ứng dụng hỏi lại và cho tải bản sao trước, vì file bị xoá vĩnh viễn.</p></details>
    <details><summary>Nhập / xuất Excel, sao lưu</summary>
      <p><b>Cài đặt → Dữ liệu</b>: tải <b>file Excel mẫu</b>, điền từ rồi <b>Nhập từ Excel</b>; <b>Xuất Excel</b> để có toàn bộ sổ từ kèm tiến độ; <b>Tải bản sao lưu (JSON)</b> để lưu trữ đầy đủ.</p></details>
    <details><summary>Dùng máy tính công cộng</summary>
      <p>Học xong, vào <b>Cài đặt</b> bấm <b>Đăng xuất &amp; xoá dữ liệu trên máy này</b>. Dữ liệu trên Drive vẫn còn nguyên. Đừng để lại file Client ID trên máy người khác.</p></details>
  </section>

  <section class="card"><h3>⌨️ Phím tắt trên máy tính</h3>
    <ul class="kbd-list"><li><kbd>N</kbd> Thêm từ mới</li><li><kbd>/</kbd> Tìm trong sổ từ vựng</li><li><kbd>Cách</kbd> Lật thẻ / xem đáp án</li>
      <li><kbd>1</kbd>–<kbd>4</kbd> Chấm Quên · Khó · Nhớ · Dễ (thẻ ghi nhớ) hoặc chọn đáp án (trắc nghiệm)</li><li><kbd>Enter</kbd> Sang câu tiếp theo</li>
      <li><kbd>A</kbd>–<kbd>Z</kbd> Đoán chữ trong trò chơi Bông hoa từ vựng</li>
      <li><kbd>1</kbd>–<kbd>4</kbd> chọn đáp án, <kbd>Space</kbd> nghe lại trong trò Nghe &amp; chọn nghĩa</li></ul></section>

  <section class="card"><h3>❓ Câu hỏi thường gặp</h3>
    <details><summary>Người khác có xem được dữ liệu của tôi không?</summary><p>Không. Dữ liệu nằm trong Google Drive của chính bạn. Ứng dụng chỉ có quyền với các file do nó tạo ra (quyền <code>drive.file</code>).</p></details>
    <details><summary>Vì sao nhận dạng viết tay, giọng nói và kiểm tra ngữ pháp cần mạng?</summary>
      <p>Các tính năng này dùng dịch vụ trực tuyến: nhận dạng chữ viết tay của Google, nhận dạng giọng nói của trình duyệt (Google/Apple) và LanguageTool để kiểm tra ngữ pháp. Nội dung bạn viết/nói được gửi tới các dịch vụ đó để xử lý.</p></details>
    <details><summary>Kiểm tra ngữ pháp có chính xác tuyệt đối không?</summary><p>Không. Đây là công cụ tự động nên có thể bỏ sót hoặc báo nhầm. Hãy xem như gợi ý và tự suy nghĩ thêm.</p></details>
    <details><summary>Đổi sang điện thoại / máy tính mới thì làm sao?</summary><p>Mở ứng dụng trên máy mới, chọn (hoặc tạo) file Client ID, rồi đăng nhập cùng tài khoản Google. Toàn bộ dữ liệu sẽ được tải về.</p></details>
    <details><summary>Không nghe thấy giọng đọc?</summary><p>Kiểm tra âm lượng và chế độ im lặng của máy. Có thể chọn giọng khác trong <b>Cài đặt → Phát âm</b>.</p></details>
  </section>

  <p class="small muted center">VocabNote v${APP_VERSION}${mail ? ` · Góp ý, hỗ trợ: ${mail}` : ''}</p>
  </div>`;
}
function renderHelp() { $('#view').innerHTML = helpHTML(); }
function openHelpDialog() {
  let d = $('#helpDlg');
  if (!d) { d = document.createElement('dialog'); d.id = 'helpDlg'; d.className = 'dlg help-dlg'; document.body.appendChild(d); }
  d.innerHTML = `<div class="dlg-head"><h2>Giới thiệu &amp; hướng dẫn</h2><button type="button" class="icon-btn" data-close aria-label="Đóng">${icon('x')}</button></div><div class="dlg-body">${helpHTML()}</div>`;
  d.querySelector('[data-close]').onclick = () => d.close();
  d.showModal();
}

/* =========================================================
   SỰ KIỆN
   ========================================================= */
function learnAction(a, el) {
  switch (a) {
    // Đặt câu
    case 's-mode': if (Sent.listening) Sent.rec?.stop(); Sent.text = $('#sText')?.value ?? Sent.text; Sent.mode = el.dataset.m; renderSentence(); break;
    case 's-next': { const pool = sentPool().filter(w => w.id !== Sent.id); if (pool.length) { Sent.id = shuffle(pool)[0].id; Sent.text = ''; Sent.result = null; Sent.hint = false; renderSentence(); } break; }
    case 's-hint': Sent.hint = !Sent.hint; Sent.text = $('#sText')?.value ?? Sent.text; renderSentence(); break;
    case 's-speak': { const t = ($('#sText')?.value || '').trim(); if (t) TTS.speak(t); else toast('Chưa có câu để đọc'); break; }
    case 's-check': sentCheck(); break;
    case 's-save': sentSave(); break;
    case 's-clear': setSentText(''); Sent.pad?.clear(); $('#hwCands') && ($('#hwCands').innerHTML = ''); break;
    case 's-fix': {
      const R = Sent.result; const m = R?.lt?.[+el.dataset.i]; if (!m) return;
      const rep = m.replacements[+el.dataset.j].value;
      setSentText(R.text.slice(0, m.offset) + rep + R.text.slice(m.offset + m.length));
      sentCheck(); break;
    }
    case 'hw-undo': Sent.pad?.undo(); break;
    case 'hw-size': {
      Sent.bigPad = !Sent.bigPad;
      $('.hand-box')?.classList.toggle('big', Sent.bigPad);
      el.setAttribute('aria-pressed', Sent.bigPad);
      el.innerHTML = `${icon(Sent.bigPad ? 'shrink' : 'expand', 'sm')}${Sent.bigPad ? 'Thu nhỏ bảng' : 'Phóng to bảng'}`;
      Sent.pad?.redraw();
      if (Sent.bigPad) $('.hand-box')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      break;
    }
    case 'hw-clear': Sent.pad?.clear(); $('#hwCands').innerHTML = ''; $('#hwPh')?.classList.remove('hidden'); break;
    case 'hw-rec': clearTimeout(Sent.hwTimer); hwRecognize(false); break;
    case 'hw-pick': appendSentence(el.dataset.c); Sent.pad?.clear(); $('#hwCands').innerHTML = ''; $('#hwPh')?.classList.remove('hidden'); break;
    case 'v-toggle': voiceToggle(); break;
    // Đọc hiểu
    case 'r-tab': Read.tab = el.dataset.t; renderReading(); break;
    case 'r-gen': if (!Read.busy) genPassage(); break;
    case 'r-vi': Read.showVi = !Read.showVi; renderReading(); break;
    case 'r-play': if (Reader.playing) { Reader.stop(); setSpeaking(-1); } else Reader.play(readSentences(), setSpeaking); break;
    case 'r-quiz': Reader.stop(); makeQuiz(); renderReading(); break;
    case 'r-quiz-off': Read.quiz = null; renderReading(); break;
    case 'r-quiz-check': {
      const Q = Read.quiz; $$('#rBody select.blank').forEach(s => { Q.answers[s.dataset.qk] = s.value; });
      Q.checked = true; Q.score = Q.items.filter(it => normAns(Q.answers[it.k] || '') === normAns(it.word)).length;
      renderReading(); logPractice('reading'); break;
    }
    case 'r-custom': {
      const text = ($('#rCustom')?.value || '').trim(); Read.custom = text;
      if (!text) { toast('Hãy dán một đoạn văn tiếng Anh'); return; }
      const sentences = splitSentences(text);
      const ids = wordPool().filter(w => wordRegex(w.word).test(text)).map(w => w.id);
      Read.customOut = { sentences, ids }; renderReading(); break;
    }
    case 'r-detail': openDetail(el.dataset.wid); break;
    // Trò chơi
    case 'g-hub': stopGame(); Games.cur = null; Games.st = null; renderGames(); break;
    case 'm-flip': matchFlip(+el.dataset.i); break;
    case 'rain-go': rainStart(); break;
    case 'gu-key': guessKey(el.dataset.k); break;
    case 'gu-hint': Games.st.hint = true; guessRender(); break;
    case 'gu-next': guessNext(); break;
    case 'li-play': listenSay(); break;
    case 'li-slow': listenSay(true); break;
    case 'li-pick': listenPick(+el.dataset.j); break;
    case 'li-next': listenNext(); break;
    case 'or-add': { const S = Games.st; const k = +el.dataset.k; if (S.state === 'play' && !S.pick.includes(k)) { S.pick.push(k); S.marks = null; orderRender(); } break; }
    case 'or-un': { const S = Games.st; if (S.state === 'play') { S.pick.splice(+el.dataset.p, 1); S.marks = null; orderRender(); } break; }
    case 'or-reset': Games.st.pick = []; Games.st.marks = null; orderRender(); break;
    case 'or-skip': { const S = Games.st; S.state = 'lost'; S.results.push({ w: S.items[S.i].w, ok: false }); orderRender(); break; }
    case 'or-check': orderCheck(); break;
    case 'or-next': orderNext(); break;
  }
}
document.addEventListener('click', e => {
  const t = e.target;
  const g = t.closest('[data-go]');
  if (g) { e.preventDefault(); if (g.dataset.go === 'games') { stopGame(); Games.cur = null; } go(g.dataset.go); return; }
  if (t.closest('[data-help-dlg]')) { openHelpDialog(); return; }
  const gm = t.closest('[data-game]');
  if (gm) { startGame(gm.dataset.game); return; }
  const l = t.closest('[data-l]');
  if (l) { learnAction(l.dataset.l, l); return; }
  // Đọc hiểu: chạm vào từ được tô màu → xem nghĩa; chạm vào câu → nghe câu đó
  if (current === 'reading') {
    const mk = t.closest('mark.tw');
    if (mk && !Read.quiz) { showWordPop(mk); return; }
    if (!t.closest('#rPop')) $('#rPop')?.classList.add('hidden');
    const rs = t.closest('#rBody .rs');
    if (rs && !Read.quiz && !t.closest('button')) { const i = +rs.dataset.ri; Reader.play([readSentences()[i]], k => setSpeaking(k < 0 ? -1 : i)); }
  }
});
document.addEventListener('keydown', e => {
  if (current !== 'games' || Games.cur !== 'listen' || document.querySelector('dialog[open]')) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  const S = Games.st; if (!S || S.over) return;
  if (/^[1-4]$/.test(e.key) && S.picked === null) { e.preventDefault(); listenPick(+e.key - 1); }
  else if (e.key === ' ' && S.picked === null) { e.preventDefault(); listenSay(); }
  else if (e.key === 'Enter' && S.picked !== null) { e.preventDefault(); listenNext(); }
});
document.addEventListener('keydown', e => {
  if (current !== 'games' || Games.cur !== 'guess' || document.querySelector('dialog[open]')) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  const S = Games.st; if (!S) return;
  if (/^[a-z]$/i.test(e.key) && S.state === 'play' && !S.over) { e.preventDefault(); guessKey(e.key.toLowerCase()); }
  else if (e.key === 'Enter' && S.state !== 'play' && !S.over) { e.preventDefault(); guessNext(); }
});
window.addEventListener('vn:route', e => {
  if (e.detail !== 'games') stopGame();
  if (e.detail !== 'sentence' && Sent.listening) Sent.rec?.stop();
  if (e.detail !== 'reading') Reader.stop();
});
document.addEventListener('visibilitychange', () => { if (Games.st && Games.cur === 'rain') Games.st.paused = document.visibilityState !== 'visible'; });
window.addEventListener('resize', () => { if (current === 'sentence' && Sent.mode === 'hand') Sent.pad?.redraw(); });
