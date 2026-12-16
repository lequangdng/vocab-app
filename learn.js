/* =========================================================
   VocabNote – Luyện tập nâng cao
   · Đặt câu với từ vựng (gõ phím / viết tay / nói) + đọc to + kiểm tra ngữ pháp
   · Ứng dụng đọc hiểu (ghép câu ví dụ hoặc AI viết truyện + đọc mẫu + dịch + bài điền từ + câu hỏi đọc hiểu)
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
function markHTML(text, targets, wrapWords = false) {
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
  // wrapWords: bọc các từ khác trong <span class="wd"> để chạm vào tra nhanh (Ứng dụng đọc hiểu)
  const plain = t => wrapWords ? t.split(/([A-Za-z](?:[A-Za-z'’-]*[A-Za-z])?)/).map((x, i) => i % 2 ? `<span class="wd">${esc(x)}</span>` : esc(x)).join('') : esc(t);
  for (const r of ranges) { out += plain(text.slice(pos, r.a)) + `<mark class="tw" data-wid="${r.id}">${esc(text.slice(r.a, r.b))}</mark>`; pos = r.b; }
  return out + plain(text.slice(pos));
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
        ${agBtnHTML('data-l="s-ai"')}
        <button type="button" class="btn" data-l="s-save">${icon('plus', 'sm')}Lưu làm câu ví dụ</button>
        <button type="button" class="btn ghost" data-l="s-clear">${icon('trash', 'sm')}Xoá</button>
      </div>
    </section>
    <section id="sentResult">${Sent.result ? sentResultHTML(w) : ''}</section>
    <section id="sentAI">${aiGrammarHTML(Sent.ai, w)}</section>
  </div>`;
  $('#sWordSel').onchange = e => { Sent.id = e.target.value; Sent.text = ''; Sent.result = null; Sent.ai = null; Sent.hint = false; renderSentence(); };
  $('#sText').addEventListener('input', e => { Sent.text = e.target.value; if (Sent.result) { Sent.result = null; $('#sentResult').innerHTML = ''; } if (Sent.ai && !Sent.ai.loading) { Sent.ai = null; $('#sentAI').innerHTML = ''; } });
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
function setSentText(t) { Sent.text = t; const ta = $('#sText'); if (ta) ta.value = t; if (Sent.result) { Sent.result = null; $('#sentResult').innerHTML = ''; } if (Sent.ai && !Sent.ai.loading && !agKeep) { Sent.ai = null; $('#sentAI').innerHTML = ''; } }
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
          ${m.replacements?.length ? `<div class="fixes"><span class="small muted">Sửa thành:</span>${m.replacements.slice(0, 4).map((r, j) => `<button type="button" class="cand" data-l="s-fix" data-i="${i}" data-j="${j}">${esc(r.value) || '(bỏ)'}</button>`).join('')}</div>` : ''}
        </div>`).join('')}
    <details class="sr-ana"><summary>Phân tích cách dùng “${esc(w.word)}” trong câu</summary><div>${esc(R.analysis).replace(/\n/g, '<br>')}</div></details>
    <p class="tiny muted">Kiểm tra ngữ pháp bởi LanguageTool; lời giải thích được dịch sang tiếng Việt theo loại lỗi. Công cụ tự động có thể bỏ sót lỗi hoặc báo nhầm, hãy dùng như gợi ý.</p>
    ${!R.loading && !Sent.ai ? `<div class="ag-cta"><span class="small">Muốn phân tích sâu hơn (cách dùng từ, cấu trúc câu, độ tự nhiên, câu hay hơn)?</span>${agBtnHTML('data-l="s-ai"')}</div>` : ''}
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
const Read = {
  tab: 'gen', method: 'ex', n: 6, level: 'B1', genre: 'story', length: 'medium', topic: '',
  passage: null, custom: '', customOut: null, speaking: -1, busy: false, ai: null, aiChecking: false
};
(() => { try { Object.assign(Read, JSON.parse(localStorage.getItem('vn-read') || '{}')); } catch { /* bỏ qua */ } })();
function saveReadPrefs() { try { localStorage.setItem('vn-read', JSON.stringify({ method: Read.method, n: Read.n, level: Read.level, genre: Read.genre, length: Read.length })); } catch { /* bỏ qua */ } }
Object.assign(ICONS, {
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  paste: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h4"/>',
  link2: '<path d="M8 12h8M10 8H7a4 4 0 0 0 0 8h3M14 8h3a4 4 0 0 1 0 8h-3"/>'
});
const AI_LEVELS = [['A2', 'A2 · Sơ cấp'], ['B1', 'B1 · Trung cấp'], ['B2', 'B2 · Trung cao cấp'], ['C1', 'C1 · Nâng cao']];
const AI_GENRES = [['story', 'Truyện ngắn'], ['daily', 'Đời sống hằng ngày'], ['dialogue', 'Hội thoại'], ['news', 'Bài báo / thông tin'], ['letter', 'Thư / email'], ['diary', 'Nhật ký']];
const AI_LENGTHS = [['short', 'Ngắn (~110 từ)'], ['medium', 'Vừa (~180 từ)'], ['long', 'Dài (~300 từ)']];
const AI_TOPICS = ['Trường học', 'Du lịch', 'Gia đình', 'Công việc', 'Sức khoẻ', 'Thể thao', 'Công nghệ', 'Môi trường'];
const optLabel = (list, k) => (list.find(x => x[0] === k) || [k, k])[1];
const CONN = [['Also,', 'Ngoài ra,'], ['Besides,', 'Bên cạnh đó,'], ['In addition,', 'Thêm vào đó,'], ['Moreover,', 'Hơn nữa,'], ['At the same time,', 'Đồng thời,'], ['Meanwhile,', 'Trong khi đó,']];
const LOWER_OK = /^(The|A|An|We|She|He|They|It|This|That|These|Those|My|Our|Your|His|Her|Their|There|Many|Most|Some|People|Children|Everyone|Everybody|Nobody|All|Every|Each|Students|Teachers|Its|Such|Most|Few|Several|Both|No)\b/;
const readSrc = () => modeOpts('reading').source;
const curP = () => Read.tab === 'custom' ? Read.customOut : Read.passage;
function readingPool(src) { return idsToPool(buildQueue(src, 0)); }
async function dictExample(word) {
  // Câu ví dụ có dịch từ từ điển của ứng dụng (Wiktionary tiếng Việt, hoặc mục AI đã có người tra) – xem app.js dictFetch
  try {
    const D = await Promise.race([dictFetch(word, 7000), sleep(7000).then(() => null)]);
    for (const r of D?.sources || []) for (const s of r.senses || []) for (const m of s.items) for (const e of m.examples) if (e.en && e.vi && wordRegex(word).test(e.en)) return { en: e.en, vi: e.vi };
  } catch { /* bỏ qua */ }
  return null;
}
/* ---------- Trạng thái AI (máy chủ) ---------- */
async function aiCheck(force = false) {
  if (Read.aiChecking || (Read.ai && !force)) return;
  Read.aiChecking = true;
  try {
    const r = await fetch('/api/ai/status', { credentials: 'same-origin', cache: 'no-store' });
    const ct = r.headers.get('content-type') || '';
    Read.ai = ct.includes('json') && r.ok ? await r.json() : { enabled: false, reason: r.status === 401 ? 'login' : 'no_server' };
  } catch { Read.ai = { enabled: false, reason: 'offline' }; }
  Read.aiChecking = false;
  if (current === 'reading' && Read.tab === 'gen' && !Read.busy) renderReading();
}
function aiNote() {
  const A = Read.ai;
  if (!A) return 'Đang kiểm tra…';
  if (A.enabled) return `Còn <b>${A.left}/${A.limit}</b> lượt hôm nay`;
  return { no_key: 'Quản trị viên chưa bật AI', off: 'Quản trị viên đang tắt AI', not_allowed: 'Chưa được cấp quyền dùng AI – hãy liên hệ quản trị viên', offline: 'Cần kết nối mạng', login: 'Cần đăng nhập lại', no_server: 'Chỉ có trên sotaytuvung.io.vn' }[A.reason] || 'Chưa dùng được';
}
const aiReady = () => !!(Read.ai?.enabled && Read.ai.left > 0);

/* ---------- Tạo đoạn văn ---------- */
function genPassage() { return Read.method === 'ai' ? genAI() : genExamples(); }
async function genExamples() {
  const pool = readingPool(readSrc());
  if (pool.length < 2) { toast('Nhóm “Học từ nào?” đang chọn có ít hơn 2 từ. Hãy chọn nhóm khác.'); return; }
  Read.busy = true; Reader.stop(); Read.speaking = -1; renderReading();
  const withEx = shuffle(pool.filter(w => w.examples.some(e => wordRegex(w.word).test(e.en))));
  const noEx = shuffle(pool.filter(w => !withEx.includes(w)));
  const chosen = [...withEx, ...noEx].slice(0, Read.n);
  const items = [], skipped = [];
  let fromDict = 0;
  await Promise.all(chosen.map(async w => {
    const own = shuffle(w.examples.filter(e => wordRegex(w.word).test(e.en)))[0];
    if (own) { items.push({ w, en: own.en, vi: own.vi }); return; }
    const ex = await dictExample(w.word);
    if (ex) { items.push({ w, ...ex }); fromDict++; } else skipped.push(w.word);
  }));
  Read.busy = false;
  if (items.length < 2) { Read.passage = null; renderReading(); toast('Chưa đủ câu ví dụ để tạo đoạn văn. Hãy thêm câu ví dụ cho các từ (hoặc dùng Tra từ điển), hoặc chọn cách “AI viết truyện”.', 'error'); return; }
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
    return { en, vi };
  });
  const tag = readSrc().startsWith('tag:') ? readSrc().slice(4) : '';
  Read.passage = newPassage({ kind: 'ex', title: tag ? `Chủ đề: ${tag}` : 'Đoạn văn ghép từ câu ví dụ', sentences, ids: order.map(it => it.w.id), skipped, fromDict });
  renderReading();
  logPractice('reading');
}
async function genAI() {
  if (!aiReady()) { toast(Read.ai?.enabled ? 'Bạn đã dùng hết lượt AI hôm nay. Hãy dùng cách “Ghép câu ví dụ”.' : 'Tính năng AI chưa dùng được: ' + aiNote().replace(/<[^>]+>/g, '')); return; }
  const pool = readingPool(readSrc());
  if (pool.length < 2) { toast('Nhóm “Học từ nào?” đang chọn có ít hơn 2 từ. Hãy chọn nhóm khác.'); return; }
  const chosen = shuffle(pool).slice(0, Read.n);
  Read.busy = true; Reader.stop(); Read.speaking = -1; renderReading();
  let r, j = {};
  try {
    r = await fetch('/api/ai/story', {
      method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ words: chosen.map(w => ({ word: w.word, pos: w.pos || '', meaning: shortMeaning(w, 110) })), level: Read.level, genre: Read.genre, length: Read.length, topic: Read.topic })
    });
    j = await r.json().catch(() => ({}));
  } catch { j = { message: 'Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.' }; }
  Read.busy = false;
  if (j && Number.isFinite(j.left) && Read.ai) Read.ai.left = j.left;
  if (!r?.ok || !Array.isArray(j.sentences)) { renderReading(); toast(j?.message || 'AI chưa tạo được đoạn văn. Hãy thử lại.', 'error'); return; }
  const text = j.sentences.map(s => s.en).join(' ');
  const missing = chosen.filter(w => !wordRegex(w.word).test(text)).map(w => w.word);
  Read.passage = newPassage({
    kind: 'ai', title: j.title, titleVi: j.title_vi, sentences: j.sentences.map(s => ({ en: s.en, vi: s.vi || '' })),
    ids: chosen.filter(w => !missing.includes(w.word)).map(w => w.id), missing, questions: j.questions || [],
    meta: [optLabel(AI_LEVELS, j.level || Read.level).split(' · ')[0], optLabel(AI_GENRES, j.genre || Read.genre)]
  });
  renderReading();
  logPractice('reading');
}
function newPassage(o) { return { skipped: [], fromDict: 0, missing: [], questions: [], meta: [], showVi: false, quiz: null, comp: null, ...o }; }

/* ---------- Văn bản của bạn ---------- */
function analyzeCustom() {
  const text = ($('#rCustom')?.value ?? Read.custom).trim(); Read.custom = text;
  if (!text) { toast('Hãy dán một đoạn văn tiếng Anh'); $('#rCustom')?.focus(); return; }
  if (!/[a-z]{2}/i.test(text)) { toast('Văn bản cần có chữ tiếng Anh'); return; }
  const paras = text.split(/\n\s*\n|\n(?=\s*[A-Z“"])/).map(p => splitSentences(p)).filter(p => p.length);
  const sentences = []; paras.forEach((p, pi) => p.forEach((s, k) => sentences.push({ en: s, vi: '', br: pi > 0 && k === 0 })));
  const ids = wordPool().filter(w => wordRegex(w.word).test(text)).map(w => w.id);
  const nWords = (text.match(/[A-Za-z][\w'’-]*/g) || []).length;
  Read.customOut = newPassage({ kind: 'custom', title: 'Văn bản của bạn', sentences, ids, nWords, mins: Math.max(1, Math.round(nWords / 150)) });
  Read.editing = false;
  renderReading();
  logPractice('reading');
}
async function translatePassage(P) {
  if (P.translating) return;
  const todo = P.sentences.filter(s => !s.vi);
  if (!todo.length) return;
  P.translating = true; P.transErr = 0; renderReadingCard();
  let i = 0;
  const worker = async () => {
    while (i < todo.length) {
      const s = todo[i++];
      try { const r = await translateEnVi(s.en); s.vi = r.t; P.transBy = r.by; } catch { P.transErr++; }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  P.translating = false;
  if (P.transErr) toast(`Chưa dịch được ${P.transErr} câu. Hãy bấm “Hiện dịch nghĩa” lần nữa để thử lại.`, 'error');
  if (curP() === P) renderReadingCard();
}

/* ---------- Giao diện ---------- */
function renderReading() {
  Reader.stop(); Read.speaking = -1;
  const view = $('#view');
  if (wordPool().length < 2 && Read.tab === 'gen') { view.innerHTML = `${backToStudy()}<div class="card empty"><h3>Cần ít nhất 2 từ vựng</h3><p>Hãy thêm từ và câu ví dụ vào sổ trước nhé.</p><button class="btn primary" data-act="add">${icon('plus')}Thêm từ</button></div>`; return; }
  const tab = (k, ic, label) => `<button type="button" role="tab" aria-selected="${Read.tab === k}" class="${Read.tab === k ? 'on' : ''}" data-l="r-tab" data-t="${k}">${icon(ic, 'sm')}${label}</button>`;
  view.innerHTML = `<div class="learn-wrap read-wrap">
    ${backToStudy()}
    <div class="seg wide r-tabs" role="tablist">${tab('gen', 'book', 'Đoạn văn từ sổ từ vựng')}${tab('custom', 'article', 'Dán văn bản của bạn')}</div>
    ${Read.tab === 'gen' ? genSetupHTML() : customSetupHTML()}
    <div id="rCard">${readingResultHTML()}</div>
  </div>`;
  bindReading();
  if (Read.tab === 'gen' && !Read.ai) aiCheck();
}
function renderReadingCard() { const c = $('#rCard'); if (c && current === 'reading') { Reader.stop(); Read.speaking = -1; c.innerHTML = readingResultHTML(); } }
function sel(id, list, cur) { return `<select id="${id}">${list.map(([v, l]) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`; }
function genSetupHTML() {
  const src = readSrc(), ai = Read.method === 'ai';
  const pool = readingPool(src);
  const nEx = pool.filter(w => w.examples.some(e => wordRegex(w.word).test(e.en))).length;
  const m = (k, ic, title, desc, note, dis) => `<button type="button" class="r-method ${Read.method === k ? 'on' : ''}" data-l="r-method" data-m="${k}" role="radio" aria-checked="${Read.method === k}" ${dis ? 'aria-disabled="true"' : ''}>
      <span class="rm-ic">${icon(ic)}</span><span class="rm-txt"><b>${title}</b><span>${desc}</span><span class="rm-note">${note}</span></span><span class="rm-dot" aria-hidden="true"></span></button>`;
  return `<section class="card read-setup">
    <div class="rs-step"><span class="rs-num">1</span><h3>Chọn cách tạo đoạn văn</h3></div>
    <div class="r-methods" role="radiogroup" aria-label="Cách tạo đoạn văn">
      ${m('ex', 'link2', 'Ghép câu ví dụ', 'Nối các câu ví dụ có sẵn của từng từ thành một đoạn văn. Nhanh, không cần mạng AI.', `${nEx}/${pool.length} từ đã có câu ví dụ`)}
      ${m('ai', 'sparkle', 'AI viết truyện', 'AI viết một câu chuyện mạch lạc, logic dùng các từ đang học, kèm dịch nghĩa và câu hỏi đọc hiểu.', aiNote(), !aiReady())}
    </div>
    <div class="rs-step"><span class="rs-num">2</span><h3>Tuỳ chọn</h3></div>
    <div class="r-grid">
      <div class="field"><label for="rSrc">Học từ nào?</label><select id="rSrc">${srcOptions().map(([v, l]) => `<option value="${esc(v)}" ${src === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
      <div class="field"><label for="rN">Số từ</label>${sel('rN', (ai ? [4, 6, 8, 10, 12] : [4, 6, 8, 10]).map(n => [n, n + ' từ']), Read.n)}</div>
      ${ai ? `<div class="field"><label for="rLevel">Trình độ</label>${sel('rLevel', AI_LEVELS, Read.level)}</div>
      <div class="field"><label for="rGenre">Thể loại</label>${sel('rGenre', AI_GENRES, Read.genre)}</div>
      <div class="field"><label for="rLen">Độ dài</label>${sel('rLen', AI_LENGTHS, Read.length)}</div>
      <div class="field r-topic"><label for="rTopic">Chủ đề <span class="muted">(không bắt buộc)</span></label><input id="rTopic" maxlength="100" placeholder="VD: chuyến đi Đà Lạt, một ngày ở trường…" value="${esc(Read.topic)}">
        <div class="chips">${AI_TOPICS.map(t => `<button type="button" class="chip ${Read.topic === t ? 'on' : ''}" data-l="r-topic" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>` : ''}
    </div>
    <div class="r-go">
      <button type="button" class="btn primary lg" data-l="r-gen" ${Read.busy || (ai && !aiReady()) ? 'disabled' : ''}>${icon('sparkle', 'sm')}${Read.busy ? (ai ? 'AI đang viết…' : 'Đang tạo…') : Read.passage ? 'Tạo đoạn văn khác' : 'Tạo đoạn văn'}</button>
      <span class="small muted">${ai ? 'AI viết trong khoảng 10–30 giây. Nội dung do AI tạo có thể chưa hoàn hảo.' : 'Thiếu câu ví dụ thì lấy câu có dịch từ từ điển của ứng dụng.'}</span>
    </div>
  </section>`;
}
function customSetupHTML() {
  const O = Read.customOut;
  if (O && !Read.editing) return `<section class="card r-custom-bar"><div><b>${icon('article', 'sm')} Văn bản của bạn</b><span class="small muted">${O.sentences.length} câu · ${O.nWords} từ · khoảng ${O.mins} phút đọc</span></div>
    <div class="row"><button type="button" class="btn sm" data-l="r-edit">${icon('pen', 'sm')}Sửa văn bản</button><button type="button" class="btn sm" data-l="r-new">${icon('plus', 'sm')}Văn bản mới</button></div></section>`;
  const n = (Read.custom.match(/[A-Za-z][\w'’-]*/g) || []).length;
  return `<section class="card read-setup">
    <div class="rs-step"><span class="rs-num">1</span><h3>Dán đoạn văn tiếng Anh</h3></div>
    <p class="small muted r-sub">Bài báo, truyện, bài đọc trong sách, lời bài hát… Ứng dụng tô màu các từ có trong sổ của bạn, đọc mẫu, dịch từng câu và tạo bài tập điền từ.</p>
    <div class="r-paste">
      <textarea id="rCustom" rows="9" placeholder="Paste an English text here…" spellcheck="false">${esc(Read.custom)}</textarea>
      <div class="r-paste-bar">
        <button type="button" class="btn sm ghost" data-l="r-clip">${icon('paste', 'sm')}Dán từ bộ nhớ</button>
        <button type="button" class="btn sm ghost" data-l="r-clear" ${Read.custom ? '' : 'disabled'}>${icon('eraser', 'sm')}Xoá</button>
        <span class="spacer"></span><span class="tiny muted" id="rCount">${n} từ</span>
      </div>
    </div>
    <div class="r-go"><button type="button" class="btn primary lg" data-l="r-custom">${icon('sparkle', 'sm')}Phân tích & luyện đọc</button>${O ? `<button type="button" class="btn" data-l="r-edit-cancel">Huỷ</button>` : ''}</div>
  </section>`;
}
function bindReading() {
  $('#rSrc')?.addEventListener('change', e => {
    // Chọn ở đây = cài đặt riêng của thẻ Đọc hiểu (trùng cài đặt chung thì bỏ cài đặt riêng)
    const s = Store.settings, g = globalOpts(), v = e.target.value;
    s.modeOpts = { ...(s.modeOpts || {}) };
    if (v === g.source) delete s.modeOpts.reading; else s.modeOpts.reading = { source: v, size: g.size, dir: g.dir };
    Store.saveSettings();
    if (Read.method === 'ex') { const y = scrollY; renderReading(); scrollTo(0, y); }
  });
  const bind = (id, k, num) => $('#' + id)?.addEventListener('change', e => { Read[k] = num ? +e.target.value : e.target.value; saveReadPrefs(); });
  bind('rN', 'n', true); bind('rLevel', 'level'); bind('rGenre', 'genre'); bind('rLen', 'length');
  $('#rTopic')?.addEventListener('input', e => { Read.topic = e.target.value; $$('.r-topic .chip').forEach(c => c.classList.toggle('on', c.dataset.t === Read.topic)); });
  $('#rCustom')?.addEventListener('input', e => {
    Read.custom = e.target.value;
    const c = $('#rCount'); if (c) c.textContent = (Read.custom.match(/[A-Za-z][\w'’-]*/g) || []).length + ' từ';
    const cl = $('[data-l="r-clear"]'); if (cl) cl.disabled = !Read.custom;
  });
}
function readingResultHTML() {
  if (Read.tab === 'gen') {
    if (Read.busy) return `<section class="card reading r-wait"><div class="r-skel"><span></span><span></span><span></span><span></span></div><p class="small muted">${Read.method === 'ai' ? 'AI đang viết câu chuyện với các từ bạn đang học…' : 'Đang ghép các câu ví dụ…'}</p></section>`;
    if (!Read.passage) return `<section class="card read-intro">
      <h4>Cách luyện đọc hiệu quả</h4>
      <ol><li>Đọc lướt cả đoạn một lượt để nắm ý chính.</li><li>Bấm <b>Đọc cả đoạn</b> để nghe giọng mẫu, đọc nhẩm theo.</li><li>Chạm vào <b>từ bất kỳ</b> để xem nghĩa, nghe từ hoặc nghe lại cả câu.</li><li>Làm <b>Bài tập điền từ</b>${Read.method === 'ai' ? ' và <b>Câu hỏi đọc hiểu</b>' : ''} để kiểm tra trí nhớ.</li></ol></section>`;
    return readingCardHTML(Read.passage);
  }
  return Read.customOut && !Read.editing ? readingCardHTML(Read.customOut) : '';
}
function readTargets(ids) { return ids.map(id => Store.byId(id)).filter(Boolean).map(w => ({ id: w.id, word: w.word })); }
const markWordsHTML = (text, targets) => markHTML(text, targets, true);
function readingCardHTML(P) {
  const targets = readTargets(P.ids);
  const words = P.ids.map(id => Store.byId(id)).filter(Boolean);
  const Q = P.quiz;
  const sub = P.kind === 'custom' ? `${P.ids.length ? `Có <b>${P.ids.length}</b> từ trong sổ của bạn (tô màu)` : 'Chưa thấy từ nào có trong sổ của bạn'}`
    : `${words.length} từ cần học`;
  let body;
  if (Q) body = quizPassageHTML(P);
  else if (P.showVi) body = `<div class="r-lines">${P.sentences.map((s, i) => `<div class="r-line"><span class="rs" data-ri="${i}">${markWordsHTML(s.en, targets)}</span><div class="vi">${s.vi ? esc(s.vi) : P.translating ? '<span class="muted">Đang dịch…</span>' : ''}</div></div>`).join('')}</div>`;
  else body = paraHTML(P, (s, i) => `<span class="rs" data-ri="${i}">${markWordsHTML(s.en, targets)}</span>`);
  const viBy = P.kind === 'custom' && P.showVi && P.transBy ? `<p class="tiny muted">Dịch máy bởi ${esc(P.transBy)} – chỉ để tham khảo.</p>` : '';
  return `<section class="card reading">
    <div class="r-head">
      <div class="r-meta">${P.kind === 'ai' ? `<span class="badge ai">${icon('sparkle', 'sm')}AI viết</span>` : P.kind === 'ex' ? `<span class="badge">${icon('link2', 'sm')}Ghép câu ví dụ</span>` : `<span class="badge">${icon('article', 'sm')}Văn bản dán vào</span>`}${P.meta.map(x => `<span class="badge soft">${esc(x)}</span>`).join('')}</div>
      <h3>${esc(P.title)}</h3>${P.titleVi ? `<div class="small muted r-title-vi">${esc(P.titleVi)}</div>` : ''}
      <span class="small muted">${sub} · chạm vào một từ để xem nghĩa hoặc nghe câu</span>
    </div>
    <div class="r-tools" role="toolbar">
      ${Q ? `<button type="button" class="btn sm" data-l="r-quiz-off">${icon('left', 'sm')}Quay lại đoạn văn</button>`
        : `<button type="button" class="btn sm primary" data-l="r-play">${icon('play', 'sm')}<span>Đọc cả đoạn</span></button>
        <button type="button" class="btn sm" data-l="r-vi" aria-pressed="${P.showVi}">${icon('eye', 'sm')}${P.showVi ? 'Ẩn dịch nghĩa' : 'Hiện dịch nghĩa'}</button>
        ${quizItems(P).length >= 1 ? `<button type="button" class="btn sm" data-l="r-quiz">${icon('quiz', 'sm')}Bài tập điền từ</button>` : ''}
        ${P.questions.length ? `<button type="button" class="btn sm" data-l="r-goq">${icon('check', 'sm')}Câu hỏi đọc hiểu</button>` : ''}
        <button type="button" class="btn sm ghost" data-l="r-copy" title="Sao chép đoạn văn">${icon('copy', 'sm')}Sao chép</button>`}
    </div>
    <div class="r-body" id="rBody">${body}<div class="r-pop hidden" id="rPop"></div></div>
    ${viBy}
    ${Q ? '' : `${P.questions.length ? compHTML(P) : ''}
    ${words.length ? `<h4 class="r-gl-title">Từ vựng trong đoạn</h4>
    <div class="r-gloss">${words.map(w => `<div class="g-item">${speakBtn(w.word)}<div><b>${esc(w.word)}</b>${w.ipa ? ` <span class="muted small">${esc(w.ipa)}</span>` : ''} ${posTag(w.pos)}<div class="small">${esc(shortMeaning(w, 80))}</div></div></div>`).join('')}</div>` : ''}`}
    ${P.skipped.length ? `<p class="tiny muted">Chưa có câu ví dụ nên chưa đưa vào đoạn văn: ${P.skipped.map(esc).join(', ')}.</p>` : ''}
    ${P.missing.length ? `<p class="tiny muted">AI chưa dùng được các từ: ${P.missing.map(esc).join(', ')}.</p>` : ''}
    ${P.kind === 'ex' ? `<p class="tiny muted">Đoạn văn được ghép từ câu ví dụ trong sổ của bạn${P.fromDict ? ` và ${P.fromDict} câu từ từ điển (Wiktionary tiếng Việt / AI)` : ''}, nên các câu có thể không liên quan chặt chẽ với nhau. Muốn một câu chuyện liền mạch, hãy chọn <b>AI viết truyện</b>.</p>` : ''}
    ${P.kind === 'ai' ? `<p class="tiny muted">Đoạn văn do AI viết từ danh sách từ của bạn – có thể còn sai sót nhỏ.</p>` : ''}
  </section>`;
}
/* Đoạn văn có xuống dòng (hội thoại, văn bản nhiều đoạn) */
function paraHTML(P, fn) {
  const groups = [[]];
  P.sentences.forEach((s, i) => { if ((s.br || (P.kind === 'ai' && /^[A-Z][\w .'-]{0,20}:\s/.test(s.en))) && groups[groups.length - 1].length) groups.push([]); groups[groups.length - 1].push(fn(s, i)); });
  return groups.map(g => `<p class="r-para">${g.join(' ')}</p>`).join('');
}
function compHTML(P) {
  const C = P.comp || (P.comp = { answers: {}, checked: false });
  const score = P.questions.filter((q, i) => C.answers[i] === q.answer).length;
  return `<section class="r-comp" id="rComp"><h4 class="r-gl-title">${icon('check', 'sm')} Câu hỏi đọc hiểu</h4>
    ${P.questions.map((q, i) => `<div class="rq"><div class="rq-q"><b>${i + 1}.</b> ${esc(q.q)}</div>
      <div class="rq-opts">${q.options.map((o, k) => {
        const st = C.checked ? (k === q.answer ? 'ok' : C.answers[i] === k ? 'no' : '') : C.answers[i] === k ? 'on' : '';
        return `<button type="button" class="rq-opt ${st}" data-l="r-ans" data-q="${i}" data-k="${k}" ${C.checked ? 'disabled' : ''}><span>${'ABCD'[k]}</span>${esc(o)}</button>`;
      }).join('')}</div>
      ${C.checked && q.explain ? `<div class="small rq-ex">${C.answers[i] === q.answer ? '✓' : '✗'} ${esc(q.explain)}</div>` : ''}</div>`).join('')}
    ${C.checked ? `<div class="q-score">Bạn trả lời đúng <b>${score}/${P.questions.length}</b> câu ${score === P.questions.length ? '🎉' : ''}</div><div class="sent-actions"><button type="button" class="btn" data-l="r-comp-again">${icon('repeat', 'sm')}Làm lại</button></div>`
      : `<div class="sent-actions"><button type="button" class="btn primary" data-l="r-comp-check">${icon('check', 'sm')}Kiểm tra</button></div>`}
  </section>`;
}
/* Bài tập điền từ: mỗi từ cần học được khoét một chỗ trống (lần xuất hiện đầu tiên) */
function quizItems(P) {
  const items = [];
  for (const w of P.ids.map(id => Store.byId(id)).filter(Boolean).sort((a, b) => b.word.length - a.word.length)) {
    let found = false;
    for (let si = 0; si < P.sentences.length && !found; si++) {
      const re = wordRegex(w.word); let m;
      while ((m = re.exec(P.sentences[si].en))) {
        if (!m[0]) { re.lastIndex++; continue; }
        const a = m.index, b = a + m[0].length;
        if (items.some(x => x.si === si && a < x.b && b > x.a)) continue;
        items.push({ si, a, b, used: m[0], word: w.word }); found = true; break;
      }
    }
  }
  return items.sort((x, y) => x.si - y.si || x.a - y.a).map((x, k) => ({ ...x, k }));
}
function makeQuiz(P) { P.quiz = { items: quizItems(P), answers: {}, checked: false, score: 0 }; }
function quizPassageHTML(P) {
  const Q = P.quiz;
  const bank = shuffle([...new Set(Q.items.map(x => x.word))]);
  return `<p class="small muted">Chọn từ phù hợp cho mỗi chỗ trống. Trong đoạn văn, từ có thể ở dạng biến đổi (thêm -s, -ed, -ing…); hãy chọn <b>từ gốc</b>.</p>
    ${paraHTML(P, (s, i) => {
      const its = Q.items.filter(x => x.si === i);
      if (!its.length) return esc(s.en);
      let out = '', pos = 0;
      for (const it of its) {
        const a = Q.answers[it.k] || '', ok = Q.checked && normAns(a) === normAns(it.word);
        out += esc(s.en.slice(pos, it.a)) + `<select class="blank ${Q.checked ? ok ? 'ok' : 'no' : ''}" data-qk="${it.k}" ${Q.checked ? 'disabled' : ''} aria-label="Chỗ trống ${it.k + 1}"><option value="">(${it.k + 1}) …</option>${bank.map(b => `<option ${normAns(a) === normAns(b) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>${Q.checked && !ok ? `<span class="ans">${esc(it.used)}</span>` : ''}`;
        pos = it.b;
      }
      return out + esc(s.en.slice(pos));
    })}
    ${Q.checked ? `<div class="q-score">Bạn điền đúng <b>${Q.score}/${Q.items.length}</b> chỗ trống ${Q.score === Q.items.length ? '🎉' : ''}</div>
      <div class="sent-actions"><button type="button" class="btn" data-l="r-quiz">${icon('repeat', 'sm')}Làm lại</button>${Read.tab === 'gen' ? `<button type="button" class="btn primary" data-l="r-gen">${icon('sparkle', 'sm')}Đoạn văn khác</button>` : ''}</div>`
      : `<div class="sent-actions"><button type="button" class="btn primary" data-l="r-quiz-check">${icon('check', 'sm')}Kiểm tra</button></div>`}`;
}
function readSentences() { return (curP()?.sentences || []).map(s => s.en); }
function setSpeaking(i) {
  Read.speaking = i;
  $$('#rBody .rs').forEach(el => el.classList.toggle('speaking', +el.dataset.ri === i));
  const b = $('[data-l="r-play"]');
  if (b) b.innerHTML = Reader.playing && i >= 0 ? `${icon('stop', 'sm')}<span>Dừng đọc</span>` : `${icon('play', 'sm')}<span>Đọc cả đoạn</span>`;
}
function placePop(pop, el) {
  const body = $('#rBody');
  pop.classList.remove('hidden');
  const r = el.getBoundingClientRect(), br = body.getBoundingClientRect();
  const left = Math.max(0, Math.min(r.left - br.left, br.width - pop.offsetWidth));
  pop.style.left = left + 'px'; pop.style.top = (r.bottom - br.top + 6) + 'px';
}
const sentBtn = el => { const rs = el.closest('.rs'); return rs ? `<button type="button" class="btn sm ghost" data-l="r-say" data-ri="${rs.dataset.ri}">${icon('play', 'sm')}Nghe câu này</button>` : ''; };
function showWordPop(mark) {
  const w = Store.byId(mark.dataset.wid), pop = $('#rPop');
  if (!w || !pop) return;
  pop.innerHTML = `<div class="row"><b>${esc(w.word)}</b>${w.ipa ? `<span class="muted small">${esc(w.ipa)}</span>` : ''}${posTag(w.pos)}<span class="spacer"></span>${speakBtn(w.word)}</div>
    <div class="small">${esc(shortMeaning(w, 120))}</div>
    <div class="row wrap">${sentBtn(mark)}<button type="button" class="btn sm ghost" data-l="r-detail" data-wid="${w.id}">${icon('book', 'sm')}Xem chi tiết</button></div>`;
  placePop(pop, mark);
  TTS.speak(w.word);
}
function showFreeWordPop(span) {
  const pop = $('#rPop'); if (!pop) return;
  const raw = span.textContent.replace(/[’]/g, "'").replace(/'s$/i, '');
  const known = wordPool().find(w => wordRegex(w.word).test(raw) && w.word.split(/\s+/).length === 1);
  const base = known ? known.word : raw.toLowerCase();
  pop.innerHTML = `<div class="row"><b>${esc(raw)}</b><span class="spacer"></span>${speakBtn(raw)}</div>
    ${known ? `<div class="small">${esc(shortMeaning(known, 120))}</div>` : `<div class="small muted">Từ này chưa có trong sổ của bạn.</div>`}
    <div class="row wrap">${sentBtn(span)}
      ${known ? `<button type="button" class="btn sm ghost" data-l="r-detail" data-wid="${known.id}">${icon('book', 'sm')}Xem chi tiết</button>`
        : `<button type="button" class="btn sm primary" data-l="r-addword" data-w="${esc(base)}">${icon('plus', 'sm')}Thêm vào sổ</button>
        <a class="btn sm ghost" href="https://translate.google.com/?sl=en&tl=vi&text=${encodeURIComponent(base)}" target="_blank" rel="noopener">${icon('ext', 'sm')}Google Dịch</a>`}</div>`;
  placePop(pop, span);
  TTS.speak(raw);
}

/* =========================================================
   KIỂM TRA NGỮ PHÁP BẰNG AI (dùng chung: Đặt câu với từ vựng, Học qua hình ảnh & video)
   ========================================================= */
let agKeep = false;   // đang thay câu bằng gợi ý của AI → giữ lại bảng phân tích
const AG_TYPE = { grammar: 'Ngữ pháp', spelling: 'Chính tả', word_choice: 'Chọn từ', collocation: 'Kết hợp từ', punctuation: 'Dấu câu', word_order: 'Trật tự từ', article: 'Mạo từ', tense: 'Thì', agreement: 'Hoà hợp chủ – động', preposition: 'Giới từ', style: 'Văn phong', other: 'Lưu ý' };
/* st: đối tượng trạng thái (Sent / Vis) – kết quả lưu ở st.ai; box: id khung hiển thị; to: 's' | 'v' (ô nhập câu) */
async function aiGrammarRun(st, { w, text, meaning, task, box, to, onUse }) {
  if (!text) { toast('Hãy đặt câu trước đã'); return; }
  if (!Read.ai) await aiCheck();
  if (!aiReady()) { toast(Read.ai?.enabled ? 'Bạn đã dùng hết lượt AI hôm nay. Hãy dùng “Kiểm tra ngữ pháp” thông thường.' : 'Kiểm tra bằng AI chưa dùng được: ' + aiNote().replace(/<[^>]+>/g, ''), 'error'); return; }
  st.ai = { text, loading: true, to };
  const paint = () => { const el = $('#' + box); if (el) el.innerHTML = aiGrammarHTML(st.ai, w); };
  paint(); $('#' + box)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  let r, j = {};
  try {
    r = await fetch('/api/ai/grammar', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, word: w.word, pos: w.pos || '', meaning: meaning || shortMeaning(w, 150), task }) });
    j = await r.json().catch(() => ({}));
  } catch { j = { message: 'Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.' }; }
  if (st.ai?.text !== text) return;
  if (Number.isFinite(j.left) && Read.ai) Read.ai.left = j.left;
  st.ai = r?.ok && Number.isFinite(j.score) ? { text, to, data: j } : { text, to, err: j.message || 'AI chưa phân tích được câu này. Hãy thử lại.' };
  paint();
  logPractice('sentences');
}
function aiGrammarHTML(A, w) {
  if (!A) return '';
  const head = `<div class="ag-head"><span class="ag-part">Phần 2</span><h3>${icon('sparkle', 'sm')} Phân tích sâu bằng AI</h3></div>`;
  if (A.loading) return `<div class="card ag-card">${head}<div class="r-skel"><span></span><span></span><span></span></div><p class="small muted">AI đang phân tích câu của bạn…</p></div>`;
  if (A.err) return `<div class="card ag-card">${head}<p class="err">${esc(A.err)}</p></div>`;
  const D = A.data, same = normAns(D.corrected) === normAns(A.text);
  const tone = D.score >= 8 ? 'good' : D.score >= 5 ? 'mid' : 'low';
  const useBtn = (txt, label) => `<button type="button" class="btn sm" data-ag="use" data-to="${A.to}" data-txt="${esc(txt)}">${icon('check', 'sm')}${label}</button>`;
  return `<div class="card ag-card">${head}
    <div class="ag-score ${tone}"><div class="ag-num"><b>${D.score}</b><span>/10</span></div><div>${esc(D.verdict)}</div></div>
    <div class="ag-sec"><h4>Câu của bạn</h4><div class="sr-text">${esc(A.text)}</div>${D.translation ? `<div class="small muted">${esc(D.translation)}</div>` : ''}</div>
    ${same ? '<p class="ok-line">✔ AI không thấy lỗi nào trong câu.</p>' : `<div class="ag-sec"><h4>Câu đã sửa</h4><div class="ag-fixed">${speakBtn(D.corrected)}<span>${esc(D.corrected)}</span></div>${useBtn(D.corrected, 'Dùng câu đã sửa')}</div>`}
    ${D.errors.length ? `<div class="ag-sec"><h4>Lỗi cần sửa (${D.errors.length})</h4>${D.errors.map(e => `<div class="issue">
        <div><span class="itag t-${e.type === 'spelling' ? 'misspelling' : e.type === 'style' ? 'style' : 'grammar'}">${esc(AG_TYPE[e.type] || 'Lưu ý')}</span>
        ${e.wrong ? `<s class="ag-wrong">${esc(e.wrong)}</s>` : ''}${e.fix ? ` → <b class="ag-right">${esc(e.fix)}</b>` : ''}</div>
        <div class="msg">${esc(e.explain)}</div></div>`).join('')}</div>` : ''}
    <div class="ag-sec"><h4>${D.word_usage.ok ? '✔' : '✘'} Cách dùng “${esc(w.word)}”</h4><p>${esc(D.word_usage.explain)}</p></div>
    ${D.structure ? `<div class="ag-sec"><h4>Cấu trúc câu</h4><p>${esc(D.structure)}</p></div>` : ''}
    ${D.naturalness ? `<div class="ag-sec"><h4>Độ tự nhiên & văn phong</h4><p>${esc(D.naturalness)}</p></div>` : ''}
    ${D.better.length ? `<div class="ag-sec"><h4>Gợi ý câu hay hơn</h4>${D.better.map((b, i) => `<div class="ag-better">${speakBtn(b.en)}<div><div>${esc(b.en)}</div>${b.vi ? `<div class="small muted">${esc(b.vi)}</div>` : ''}</div>${useBtn(b.en, 'Dùng câu này')}</div>`).join('')}</div>` : ''}
    <p class="tiny muted">Phân tích bởi AI (Claude) – có thể còn sai sót, hãy dùng như gợi ý. ${Read.ai?.enabled ? `Còn ${Read.ai.left}/${Read.ai.limit} lượt AI hôm nay.` : ''}</p>
  </div>`;
}
const agBtnHTML = attr => `<button type="button" class="btn ai-btn" ${attr}>${icon('sparkle', 'sm')}Kiểm tra bằng AI</button>`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ag="use"]'); if (!b) return;
  const txt = b.dataset.txt;
  agKeep = true;
  try { if (b.dataset.to === 'v') { visSetText(txt); } else { setSentText(txt); } } finally { agKeep = false; }
  if (b.dataset.to === 'v') $('#vText')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  else $('#sText')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  toast('Đã thay câu – bấm kiểm tra lại nếu muốn', 'success');
});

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
    desc: 'Các chữ trong một câu ví dụ bị xáo trộn. Chạm vào từng mảnh theo đúng thứ tự để ghép lại câu hoàn chỉnh.' },
  tf: { name: 'Đúng hay Sai?', style: 'Chớp nhoáng · Phán đoán', icon: 'check', c: 'c2', min: 4,
    desc: 'Một từ tiếng Anh đi kèm một nghĩa hoặc một hình. Trong 60 giây, chạm thật nhanh: ghép như vậy Đúng hay Sai?' },
  ws: { name: 'Tìm từ ẩn', style: 'Quan sát · Tìm kiếm', icon: 'search', c: 'c4', min: 3,
    desc: 'Các từ tiếng Anh nằm ẩn trong bảng chữ cái (ngang, dọc, chéo). Đọc nghĩa hoặc xem hình rồi khoanh đúng từ.' },
  pic: { name: 'Hình ảnh bí ẩn', style: 'Hình ảnh · Suy đoán', icon: 'image', c: 'c8', min: 4,
    desc: 'Một bức hình bị che kín, mở dần từng ô. Đoán xem hình nói về từ nào trong 4 đáp án. Đoán càng sớm càng nhiều điểm.' }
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
  const st = ({ match: matchInit, rain: rainInit, guess: guessInit, listen: listenInit, order: orderInit, tf: tfInit, ws: wsInit, pic: prInit })[k]();
  if (!st && k === 'ws') { toast('Trò Tìm từ ẩn cần ít nhất 3 từ dài 3–10 chữ cái trong nhóm từ đã chọn.'); return; }
  if (!st) { toast('Trò Xếp câu cần các từ có câu ví dụ tiếng Anh (4–14 chữ). Hãy thêm câu ví dụ cho vài từ trước nhé.'); return; }
  Games.cur = k;
  Games.st = st;
  st.pending = k === 'listen' || k === 'pic';   // tự đọc từ đầu tiên / tìm hình đầu tiên khi khung trò chơi đã hiện
  if (current !== 'games') go('games'); else renderGames();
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
  const st = Games.st;
  if (st?.pending) {
    st.pending = false;
    if (Games.cur === 'pic') return prRound();
    if (Games.cur === 'listen') return listenRender(true);
  }
  ({ match: matchRender, rain: rainRender, guess: guessRender, listen: listenRender, order: orderRender, tf: tfRender, ws: wsRender, pic: prRender })[Games.cur]();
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
  if (!box || !S) return;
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
  if (!box || !S) return;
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
  if (!box || !S) return;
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
  if (!box || !S) return;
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
  if (!box || !S) return;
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


/* ----- 3f. Đúng hay Sai? (phản xạ 60 giây) ----- */
const picOf = w => w?.pics?.find(p => p.url) || null;
const picURL = p => p ? (p.thumb || p.url) : '';
function tfInit() {
  return { pool: shuffle(gPool()), pi: 0, q: null, score: 0, streak: 0, best: 0, left: 60, started: false, over: false, results: [], fb: null };
}
function tfQuestion(S) {
  if (S.pi >= S.pool.length) { S.pool = shuffle(S.pool); S.pi = 0; }
  const w = S.pool[S.pi++];
  const truth = Math.random() < 0.5;
  const others = wordPool().filter(x => x.id !== w.id && shortMeaning(x, 60).toLowerCase() !== shortMeaning(w, 60).toLowerCase());
  const claimW = truth || !others.length ? w : shuffle(others)[0];
  // Có hình thì đôi khi hỏi bằng hình: “Hình này là ‘word’?”
  const usePic = !!picOf(claimW) && Math.random() < 0.5;
  S.q = { w, truth: claimW.id === w.id, claimW, usePic };
}
function tfStart() {
  const S = Games.st; S.started = true; tfQuestion(S); tfRender();
  clearInterval(Games.timer);
  Games.timer = setInterval(() => {
    if (Games.st !== S || current !== 'games') { clearInterval(Games.timer); return; }
    S.left--; const el = $('#tfLeft'); if (el) el.textContent = S.left;
    $('#tfBar')?.style.setProperty('width', (100 * S.left / 60) + '%');
    if (S.left <= 0) { clearInterval(Games.timer); S.over = true; tfRender(); }
  }, 1000);
}
function tfRender() {
  const S = Games.st, box = $('#gameBox');
  if (!box || !S) return;
  if (S.over) {
    const ok = S.results.filter(r => r.ok).length;
    box.innerHTML = gameOverHTML('tf', S.score, `${ok}/${S.results.length} câu đúng · chuỗi dài nhất ${S.best}`, S.results.slice(-12)); return;
  }
  if (!S.started) {
    box.innerHTML = `<div class="card tf-intro"><div class="tf-big">⚡</div><h3>Đúng hay Sai?</h3>
      <p>Mỗi lượt hiện <b>một từ tiếng Anh</b> kèm <b>một nghĩa hoặc một hình</b>. Bạn có <b>60 giây</b> để phán đoán nhanh: ghép như vậy là <b>Đúng</b> hay <b>Sai</b>?</p>
      <p class="small muted">Trả lời đúng liên tiếp được cộng thêm điểm. Trên máy tính: phím ← là Sai, → là Đúng.</p>
      <button type="button" class="btn primary lg" data-l="tf-start">${icon('play', 'sm')}Bắt đầu</button></div>`;
    return;
  }
  const { w, claimW, usePic } = S.q;
  box.innerHTML = `<div class="g-stats"><span>⏱ <b id="tfLeft">${S.left}</b> giây</span><span>⭐ <b>${S.score}</b></span>${S.streak > 1 ? `<span class="combo">🔥 ${S.streak} liên tiếp</span>` : ''}</div>
    <div class="tf-time"><i id="tfBar" style="width:${100 * S.left / 60}%"></i></div>
    <div class="card tf-card ${S.fb ? 'fb-' + S.fb : ''}">
      <div class="tf-word">${esc(w.word)}${speakBtn(w.word, 'sm')}</div>
      <div class="tf-eq">có nghĩa là</div>
      ${usePic ? `<div class="tf-pic"><img src="${esc(picURL(picOf(claimW)))}" alt="" referrerpolicy="no-referrer"></div>` : `<div class="tf-mean">${esc(shortMeaning(claimW, 80))}</div>`}
    </div>
    <div class="tf-btns">
      <button type="button" class="tf-no" data-l="tf-ans" data-v="0">✘ Sai<small>phím ←</small></button>
      <button type="button" class="tf-yes" data-l="tf-ans" data-v="1">✔ Đúng<small>phím →</small></button>
    </div>`;
}
function tfAnswer(v) {
  const S = Games.st; if (!S || S.over || !S.started || !S.q) return;
  const ok = (v === 1) === S.q.truth;
  if (ok) { S.streak++; S.best = Math.max(S.best, S.streak); S.score += 10 + Math.min(S.streak - 1, 10) * 2; }
  else { S.streak = 0; S.left = Math.max(0, S.left - 3); }
  S.results.push({ w: S.q.w, ok });
  S.fb = ok ? 'ok' : 'no';
  tfQuestion(S); tfRender();
  if (!ok) toast(`Chưa đúng: “${S.results[S.results.length - 1].w.word}” = ${shortMeaning(S.results[S.results.length - 1].w, 50)} (−3 giây)`);
  setTimeout(() => { if (Games.st === S) { S.fb = null; $('.tf-card')?.classList.remove('fb-ok', 'fb-no'); } }, 250);
}

/* ----- 3g. Tìm từ ẩn (bảng chữ cái) ----- */
const wsKey = w => w.word.toUpperCase().replace(/[^A-Z]/g, '');
function wsInit() {
  const cand = shuffle(gPool()).filter(w => { const k = wsKey(w); return k.length >= 3 && k.length <= 10; });
  const seen = new Set(), ws = [];
  for (const w of cand) { const k = wsKey(w); if (!seen.has(k)) { seen.add(k); ws.push(w); } if (ws.length === 6) break; }
  if (ws.length < 3) return null;
  const N = Math.min(11, Math.max(8, ...ws.map(w => wsKey(w).length + 1)));
  const dirs = [[0, 1], [1, 0], [1, 1], [-1, 1]];
  for (let attempt = 0; attempt < 40; attempt++) {
    const g = Array.from({ length: N }, () => Array(N).fill(''));
    const placed = [];
    let fail = false;
    for (const w of [...ws].sort((a, b) => wsKey(b).length - wsKey(a).length)) {
      const k = wsKey(w); let ok = false;
      for (let t = 0; t < 200 && !ok; t++) {
        const [dr, dc] = dirs[Math.floor(Math.random() * dirs.length)];
        const r0 = Math.floor(Math.random() * N), c0 = Math.floor(Math.random() * N);
        const r1 = r0 + dr * (k.length - 1), c1 = c0 + dc * (k.length - 1);
        if (r1 < 0 || r1 >= N || c1 < 0 || c1 >= N) continue;
        if ([...k].every((ch, i) => { const x = g[r0 + dr * i][c0 + dc * i]; return !x || x === ch; })) {
          [...k].forEach((ch, i) => { g[r0 + dr * i][c0 + dc * i] = ch; });
          placed.push({ w, k, cells: [...k].map((_, i) => (r0 + dr * i) * N + c0 + dc * i) }); ok = true;
        }
      }
      if (!ok) { fail = true; break; }
    }
    if (fail) continue;
    const AZ = 'ABCDEFGHIJKLMNOPRSTUWY';
    const grid = g.flat().map(ch => ch || AZ[Math.floor(Math.random() * AZ.length)]);
    return { N, grid, items: shuffle(placed), found: new Set(), sel: null, flash: null, hints: 0, t0: 0, time: 0, over: false, gaveUp: false };
  }
  return null;
}
function wsRender() {
  const S = Games.st, box = $('#gameBox');
  if (!box || !S) return;
  if (!S.t0) {
    S.t0 = Date.now(); clearInterval(Games.timer);
    Games.timer = setInterval(() => { if (Games.st !== S || S.over) { clearInterval(Games.timer); return; } S.time = Math.round((Date.now() - S.t0) / 1000); const el = $('#wsTime'); if (el) el.textContent = S.time; }, 1000);
  }
  if (S.over) {
    const nf = S.found.size, score = Math.max(0, nf * 20 + (S.gaveUp ? 0 : Math.max(0, 120 - S.time)) - S.hints * 10);
    box.innerHTML = gameOverHTML('ws', score, `${nf}/${S.items.length} từ · ${S.time} giây${S.hints ? ` · ${S.hints} gợi ý` : ''}`, S.items.map((it, i) => ({ w: it.w, ok: S.found.has(i) }))); return;
  }
  const foundCells = new Set([...S.found].flatMap(i => S.items[i].cells));
  box.innerHTML = `<div class="g-stats"><span>⏱ <b id="wsTime">${S.time}</b> giây</span><span>✅ <b>${S.found.size}</b>/${S.items.length} từ</span></div>
    <div class="ws-wrap">
      <div class="ws-grid" style="--n:${S.N}">${S.grid.map((ch, i) => `<button type="button" class="ws-c ${foundCells.has(i) ? 'found' : ''} ${S.sel === i ? 'sel' : ''} ${S.flash?.includes(i) ? 'flash' : ''}" data-l="ws-tap" data-i="${i}" aria-label="${ch}">${ch}</button>`).join('')}</div>
      <div class="ws-clues"><p class="small muted">Tìm các từ tiếng Anh có nghĩa dưới đây. Chạm vào <b>chữ đầu</b> rồi <b>chữ cuối</b> của từ (ngang, dọc hoặc chéo).</p>
        <ul>${S.items.map((it, i) => { const p = picOf(it.w); return `<li class="${S.found.has(i) ? 'done' : ''}">${p ? `<img src="${esc(picURL(p))}" alt="" referrerpolicy="no-referrer">` : `<span class="ws-n">${it.k.length}</span>`}
          <span class="ws-m">${S.found.has(i) ? `<b>${esc(it.w.word)}</b> · ` : ''}${esc(shortMeaning(it.w, 50))}${p ? '' : ''}</span><span class="small muted">${it.k.length} chữ</span></li>`; }).join('')}</ul>
        <div class="row"><button type="button" class="btn sm ghost" data-l="ws-hint">${icon('sparkle', 'sm')}Gợi ý chữ đầu</button><button type="button" class="btn sm ghost" data-l="ws-quit">Xem đáp án</button></div></div>
    </div>`;
}
function wsTap(i) {
  const S = Games.st; if (!S || S.over) return;
  if (S.sel === null) { S.sel = i; return wsRender(); }
  const a = S.sel; S.sel = null;
  if (a === i) return wsRender();
  const N = S.N, r0 = Math.floor(a / N), c0 = a % N, r1 = Math.floor(i / N), c1 = i % N;
  const dr = Math.sign(r1 - r0), dc = Math.sign(c1 - c0), len = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0)) + 1;
  if (!(r0 === r1 || c0 === c1 || Math.abs(r1 - r0) === Math.abs(c1 - c0))) { toast('Hãy chọn theo hàng ngang, dọc hoặc chéo'); return wsRender(); }
  const cells = Array.from({ length: len }, (_, k) => (r0 + dr * k) * N + c0 + dc * k);
  const key = cells.join(','), rev = [...cells].reverse().join(',');
  const hit = S.items.findIndex((it, j) => !S.found.has(j) && (it.cells.join(',') === key || it.cells.join(',') === rev));
  if (hit >= 0) {
    S.found.add(hit); TTS.speak(S.items[hit].w.word); toast(`Tìm thấy “${S.items[hit].w.word}”!`, 'success');
    if (S.found.size === S.items.length) { S.over = true; S.time = Math.round((Date.now() - S.t0) / 1000); }
  } else { S.flash = cells; setTimeout(() => { if (Games.st === S) { S.flash = null; wsRender(); } }, 450); }
  wsRender();
}
function wsHint() {
  const S = Games.st; const j = S.items.findIndex((_, k) => !S.found.has(k)); if (j < 0) return;
  S.hints++; S.sel = null; S.flash = [S.items[j].cells[0]]; wsRender();
  toast(`Từ “${shortMeaning(S.items[j].w, 30)}” bắt đầu ở ô đang nhấp nháy (−10 điểm)`);
  setTimeout(() => { if (Games.st === S) { S.flash = null; wsRender(); } }, 1600);
}

/* ----- 3h. Hình ảnh bí ẩn (hình mở dần, đoán từ) ----- */
const PicCache = new Map();
// Hình cho một từ: hình bạn đã gắn → Openverse → Wikimedia Commons (mỗi nguồn chờ tối đa 4 giây)
function picFor(w) {
  const own = picOf(w); if (own) return Promise.resolve(picURL(own));
  if (!PicCache.has(w.id)) PicCache.set(w.id, (async () => {
    for (const find of [typeof searchOpenverse === 'function' && searchOpenverse, typeof searchWikimedia === 'function' && searchWikimedia]) {
      if (!find) continue;
      try { const u = (await Promise.race([find(w.word), sleep(4000).then(() => [])]))[0]?.thumb; if (u) return u; } catch { /* nguồn này lỗi / bị giới hạn → thử nguồn khác */ }
    }
    return '';
  })());
  return PicCache.get(w.id);
}
const PR_TILES = 16;
function prInit() {
  const all = wordPool();
  const ws = [...shuffle(gPool().filter(w => picOf(w))), ...shuffle(gPool().filter(w => !picOf(w)))].slice(0, 6);
  const rounds = ws.map(w => {
    const others = shuffle(all.filter(x => x.id !== w.id && x.word.toLowerCase() !== w.word.toLowerCase())).slice(0, 3);
    return { w, opts: shuffle([w, ...others]) };
  });
  return { rounds, i: 0, score: 0, open: new Set(), order: [], img: null, loading: true, picked: null, results: [], over: false };
}
async function prRound() {
  const S = Games.st, R = S.rounds[S.i];
  Object.assign(S, { open: new Set(), order: shuffle([...Array(PR_TILES).keys()]), img: null, loading: true, picked: null });
  clearInterval(Games.timer);
  prRender();
  let url = '';
  try { url = await Promise.race([picFor(R.w), sleep(9000).then(() => '')]); } catch { url = ''; }
  if (Games.st !== S || S.rounds[S.i] !== R) return;
  const nx = S.rounds[S.i + 1]; if (nx) picFor(nx.w).catch(() => {});   // tìm sẵn hình của câu sau
  if (!S.loading) return;   // người chơi đã bấm “Không chờ”
  S.img = url; S.loading = false; prRender(); prTick();
}
function prTick() {
  const S = Games.st; clearInterval(Games.timer);
  Games.timer = setInterval(() => {
    if (Games.st !== S || current !== 'games' || S.picked !== null) { clearInterval(Games.timer); return; }
    prOpen(1);
  }, 1500);
}
function prOpen(n) {
  const S = Games.st; if (S.picked !== null) return;
  for (let k = 0; k < n && S.order.length; k++) S.open.add(S.order.shift());
  $$('.pr-tile').forEach(t => t.classList.toggle('off', S.open.has(+t.dataset.t)));
  const el = $('#prLeft'); if (el) el.textContent = PR_TILES - S.open.size;
  if (!S.order.length) clearInterval(Games.timer);
}
function prRender() {
  const S = Games.st, box = $('#gameBox');
  if (!box || !S) return;
  if (S.over) { box.innerHTML = gameOverHTML('pic', S.score, `Đoán đúng ${S.results.filter(r => r.ok).length}/${S.results.length} hình`, S.results); return; }
  const R = S.rounds[S.i], done = S.picked !== null;
  const clue = S.img ? `<img src="${esc(S.img)}" alt="" referrerpolicy="no-referrer">` : `<div class="pr-text">${esc(shortMeaning(R.w, 70))}</div>`;
  box.innerHTML = `<div class="g-stats"><span>Hình <b>${S.i + 1}</b>/${S.rounds.length}</span><span>⭐ <b>${S.score}</b></span><span>🧩 còn <b id="prLeft">${PR_TILES - S.open.size}</b> ô che</span></div>
    <div class="pr-stage card">
      ${S.loading ? `<div class="pr-load">${icon('image', 'lg')}<span>Đang tìm hình…</span><button type="button" class="link-btn" data-l="pr-skip">Không chờ, dùng nghĩa làm gợi ý</button></div>` : `<div class="pr-pic">${clue}
        <div class="pr-cover">${[...Array(PR_TILES).keys()].map(t => `<i class="pr-tile ${done || S.open.has(t) ? 'off' : ''}" data-t="${t}"></i>`).join('')}</div></div>`}
      ${!S.loading && !S.img ? '<p class="small muted center">Từ này chưa có hình nên dùng nghĩa làm gợi ý. Thêm hình ở <b>Học qua hình ảnh, video</b>.</p>' : ''}
    </div>
    <div class="li-opts pr-opts">${R.opts.map((o, j) => {
      const cls = !done ? '' : o.id === R.w.id ? 'ok' : j === S.picked ? 'no' : 'dim';
      return `<button type="button" class="li-opt ${cls}" data-l="pr-pick" data-j="${j}" ${done || S.loading ? 'disabled' : ''}><kbd>${j + 1}</kbd><span class="lo-t"><b>${esc(o.word)}</b></span></button>`;
    }).join('')}</div>
    ${done ? `<div class="g-reveal ${S.results[S.results.length - 1].ok ? 'won' : 'lost'}"><b>${S.results[S.results.length - 1].ok ? '🎉 Chính xác!' : '😅 Chưa đúng.'}</b> Đây là “${esc(R.w.word)}”: ${esc(shortMeaning(R.w, 60))}
        <button type="button" class="btn primary" data-l="pr-next">${S.i + 1 < S.rounds.length ? 'Hình tiếp theo' : 'Xem kết quả'} ${icon('right', 'sm')}</button></div>`
      : `<p class="small muted center">Hình được mở dần từng ô. Đoán càng sớm càng nhiều điểm. <button type="button" class="link-btn" data-l="pr-more">Mở thêm 2 ô</button></p>`}`;
  // Hình không tải được → dùng nghĩa làm gợi ý (giữ nguyên các ô đã mở)
  box.querySelector('.pr-pic img')?.addEventListener('error', () => { if (Games.st === S && S.rounds[S.i] === R) { S.img = ''; prRender(); } }, { once: true });
}
function prPick(j) {
  const S = Games.st; if (!S || S.over || S.picked !== null || S.loading) return;
  const R = S.rounds[S.i]; if (!R.opts[j]) return;
  const ok = R.opts[j].id === R.w.id;
  S.picked = j; clearInterval(Games.timer);
  if (ok) S.score += 5 + (PR_TILES - S.open.size) * 2;
  S.results.push({ w: R.w, ok });
  TTS.speak(R.w.word);
  prRender();
}
function prNext() {
  const S = Games.st;
  if (S.i + 1 >= S.rounds.length) { S.over = true; return prRender(); }
  S.i++; prRound();
}

/* =========================================================
   4. GIỚI THIỆU & HƯỚNG DẪN
   ========================================================= */
const CONTACT = { email: 'lequang.dng@gmail.com', zalo: '0849 366 669' };
function helpHTML() {
  const zaloNum = CONTACT.zalo.replace(/\D/g, '');
  const benefit = (ic, t, d) => `<div class="hb"><span class="hb-ic">${ic}</span><b>${t}</b><p>${d}</p></div>`;
  return `<div class="help">
  <section class="card help-hero">
    <img src="icons/icon.svg" width="56" height="56" alt="">
    <div><h2>VocabNote – Sổ tay từ vựng tiếng Anh của riêng bạn</h2>
      <p>Gặp từ mới ở đâu, ghi ngay vào sổ. VocabNote lo phần còn lại: tra nghĩa, phát âm, câu ví dụ, rồi <b>nhắc bạn ôn đúng lúc sắp quên</b>
      và cho bạn luyện từ đó theo nhiều cách: lật thẻ, nghe, viết, nói, đặt câu, đọc, xem hình, xem video và chơi trò chơi.</p></div>
  </section>

  <section class="card"><h3>🌟 Vì sao nên dùng VocabNote?</h3>
    <div class="help-benefits">
      ${benefit('🧠', 'Nhớ lâu, ít mất công', 'Ứng dụng dùng phương pháp <b>ôn tập ngắt quãng</b>: từ nào sắp quên mới được hỏi lại. Mỗi ngày chỉ cần 10–15 phút.')}
      ${benefit('🎯', 'Học đúng từ của bạn', 'Không phải bộ từ có sẵn: bạn học chính những từ gặp trong sách, phim, công việc, kỳ thi.')}
      ${benefit('🖼️', 'Nhìn, nghe, nói, viết', 'Mỗi nghĩa một hình, video người bản xứ, thu âm so sánh giọng, viết tay, đặt câu có kiểm tra ngữ pháp.')}
      ${benefit('🎮', 'Vui như chơi', '8 trò chơi nhỏ: lật thẻ, mưa từ, đoán chữ, nghe, xếp câu, đúng hay sai, tìm từ ẩn, hình ảnh bí ẩn.')}
      ${benefit('📈', 'Thấy rõ tiến bộ', 'Thống kê trực quan và <b>gợi ý việc nên học hôm nay</b>, bấm một nút là bắt đầu.')}
      ${benefit('☁️', 'Dữ liệu là của bạn', 'Sổ từ nằm trong <b>Google Drive của bạn</b>, dùng chung trên máy tính và điện thoại, không lo mất.')}
    </div></section>

  <section class="card"><h3>🚀 Bắt đầu trong 3 bước</h3>
    <ol class="steps big">
      <li><b>Kết nối.</b> Mở ứng dụng, đăng nhập bằng tài khoản Google đã được cấp quyền, rồi bấm <b>Kết nối Google Drive</b>. Trong cửa sổ Google nhớ <b>tích ô Google Drive</b>.</li>
      <li><b>Thêm từ.</b> Bấm <b>+ Thêm từ</b>, gõ từ, bấm <b>Tra từ điển</b> rồi <b>Điền tự động</b>: nghĩa, phiên âm, ví dụ được điền sẵn. Sửa lại theo ý bạn rồi bấm <b>Lưu</b>.</li>
      <li><b>Học mỗi ngày.</b> Vào <b>Học</b>, để <i>Học từ nào?</i> là <b>Đến hạn ôn + từ mới</b> rồi chọn <b>Thẻ ghi nhớ</b>. Ứng dụng tự biết hôm nay bạn cần ôn từ nào.</li>
    </ol>
    <p class="small muted">Mẹo: muốn mở nhanh như một ứng dụng trên điện thoại, vào <b>Cài đặt → Cài ứng dụng</b> (hoặc menu trình duyệt → <i>Thêm vào màn hình chính</i>).</p></section>

  <section class="card"><h3>☀️ Gợi ý một buổi học 15 phút</h3>
    <ul class="routine">
      <li><span>5′</span><div><b>Ôn bài đến hạn</b> bằng <i>Thẻ ghi nhớ</i>. Thành thật tự chấm Quên / Khó / Nhớ / Dễ.</div></li>
      <li><span>5′</span><div><b>Dùng từ</b>: chọn một từ ở <i>Học qua hình ảnh, video</i> hoặc <i>Đặt câu với từ vựng</i>, tự đặt một câu và nói to câu đó.</div></li>
      <li><span>5′</span><div><b>Chơi một trò</b> để thư giãn mà vẫn nhớ từ. Xong thì xem <i>Thống kê</i> để biết mai cần ôn bao nhiêu từ.</div></li>
    </ul></section>

  <section class="card"><h3>📚 Hướng dẫn từng phần</h3>
    <details open><summary>Sổ từ vựng: tìm, lọc và các nhóm từ</summary>
      <p>Mục <b>Từ vựng</b> là nơi chứa mọi từ của bạn. Gõ vào ô tìm kiếm để tìm theo từ, nghĩa, ghi chú hay ví dụ; lọc theo chủ đề hoặc sắp xếp theo ý muốn. Chạm vào một từ để xem đầy đủ: nghĩa, phát âm (thường và chậm), ghi chú cách dùng, đồng nghĩa, câu ví dụ, và nút <b>Thu âm</b> để so giọng của bạn với giọng chuẩn.</p>
      <p>Các từ được tự xếp vào nhóm <b>Mới</b> → <b>Đang học</b> → <b>Đã thuộc</b>, cùng nhóm <b>Đến hạn ôn</b> (hôm nay cần ôn) và <b>★ Đánh dấu</b> (từ bạn gắn sao). Bấm <b>Các nhóm từ này là gì?</b> ngay dưới hàng nhóm để xem giải thích chi tiết.</p></details>
    <details><summary>Thêm và sửa từ</summary>
      <p>Bấm <b>+ Thêm từ</b> (hoặc phím <kbd>N</kbd> trên máy tính). <b>Tra từ điển</b> lấy dữ liệu mở (Wiktionary tiếng Việt, Free Dictionary) và, nếu tài khoản được dùng AI, nhờ AI soạn thêm nghĩa tiếng Việt, ví dụ có dịch, ghi chú cách dùng. Nghĩa được nhiều nguồn cùng nêu xếp lên trước (nhãn <b>2/3</b> kèm tên nguồn), mỗi mục ghi rõ nguồn. Các nút Cambridge Anh–Việt, Oxford, Google Dịch, YouGlish để tự đối chiếu. Mục <b>Nguồn gốc của từ</b> (tuỳ chọn) lưu đoạn văn bản và/hoặc đường link nơi bạn gặp từ; khi xem từ, bấm <b>Nguồn gốc của từ</b> để đọc lại đúng ngữ cảnh, từ cần học được tô sáng. Bấm <b>+ Nghĩa</b>, <b>+ Ví dụ</b>, <b>+ Kết hợp</b>, <b>+ Họ từ</b> để chèn từng phần hoặc <b>Điền tự động</b> để điền hết. Mỗi câu ví dụ có câu tiếng Anh, dịch nghĩa và phân tích ngữ pháp (nút <b>✨ Gợi ý</b> viết sẵn bản nháp). Thêm <b>chủ đề</b> để sau này học theo chủ đề.</p>
      <p><b>Nghĩa &amp; hình ảnh:</b> mỗi nghĩa một ô (nhấn Enter để thêm ô, nút ↑ để đưa nghĩa hay dùng lên đầu). Bấm ô vuông bên trái một nghĩa để gắn <b>hình minh hoạ cho nghĩa đó</b> (Google Hình ảnh, ảnh giấy phép mở, link hoặc ảnh từ máy). Hình dùng chung với <i>Học qua hình ảnh, video</i> và hiện ở trang chi tiết, thẻ ôn tập.</p>
      <p><b>Cách dùng:</b> <i>Kết hợp từ &amp; cụm từ</i>, <i>Họ từ</i> (vd resilience (n): khả năng phục hồi), <i>Ghi chú &amp; mẹo nhớ</i>. <b>Cấp độ</b> A1–C2 cho biết độ khó của từ.</p>
      <p><b>Từ liên quan:</b> ngoài đồng nghĩa, trái nghĩa, ô <i>Liên kết với từ đã lưu</i> nối từ này với các từ khác trong sổ (ứng dụng tự gợi ý). Ở trang chi tiết, mục <i>Từ liên quan trong sổ</i> cho bấm sang từ kia; từ chưa có trong sổ có nút <i>Thêm vào sổ</i>.</p></details>
    <details><summary>Trang Học: chọn từ để học</summary>
      <p>Khung màu tím ở đầu trang là <b>cài đặt chung</b> cho mọi thẻ học và trò chơi:</p>
      <ul><li><b>Học từ nào?</b>: nhóm từ muốn học (đến hạn ôn, chưa thuộc, hay sai, mới thêm, đã đánh dấu, theo chủ đề…). Số trong ngoặc là số từ của nhóm. Dòng chữ nhỏ dưới ô cho biết nhóm đang chọn gồm những từ nào; bấm <b>Các nhóm này là gì, vì sao có?</b> để xem giải thích đầy đủ và khi nào nên dùng từng nhóm. Bấm <b>Xem danh sách … từ</b> ngay bên dưới để xem các từ đó; chạm vào một từ để mở thông tin của từ.</li>
        <li><b>Số lượng từ muốn học</b> mỗi lượt, và <b>Chiều hỏi</b> (Anh → Việt, Việt → Anh hoặc trộn lẫn).</li></ul>
      <p>Muốn một thẻ học khác đi, bấm nút <b>⚙</b> trên thẻ đó và chọn <b>Dùng cài đặt riêng cho thẻ này</b>. Thẻ có cài đặt riêng hiện dòng chữ cam “Riêng: …”.</p></details>
    <details><summary>Ghi nhớ từ vựng: thẻ ghi nhớ, trắc nghiệm, gõ từ, nghe &amp; chép, viết tay</summary>
      <p><b>Thẻ ghi nhớ</b>: cố nhớ nghĩa trước, rồi lật thẻ và tự chấm mức nhớ. Ứng dụng dựa vào đó để hẹn ngày ôn lại:</p>
      <table class="rate-table"><thead><tr><th>Nút</th><th>Chọn khi</th><th>Điều gì xảy ra</th></tr></thead><tbody>
        <tr><td class="t0">😵 Quên</td><td>Không nhớ ra hoặc nhớ sai</td><td>Hỏi lại ngay trong buổi học, học lại từ đầu</td></tr>
        <tr><td class="t1">😓 Khó</td><td>Nhớ ra nhưng phải nghĩ rất lâu</td><td>Hẹn ôn lại sớm</td></tr>
        <tr><td class="t2">🙂 Nhớ</td><td>Nhớ đúng sau một chút suy nghĩ</td><td>Ôn lại theo nhịp bình thường</td></tr>
        <tr><td class="t3">🤩 Dễ</td><td>Nhớ ngay, rất chắc chắn</td><td>Lâu sau mới hỏi lại</td></tr></tbody></table>
      <p><b>Trắc nghiệm</b> (chọn nghĩa đúng), <b>Gõ từ</b> (nhìn nghĩa, gõ lại từ), <b>Nghe &amp; chép</b> (nghe rồi gõ) thì ứng dụng tự chấm. <b>Luyện viết tay</b>: viết từ bằng ngón tay hoặc bút, có chữ mẫu mờ để tô theo, bật <b>Toàn màn hình</b> để có bảng viết lớn.</p></details>
    <details><summary>Luyện dùng từ trong câu: đặt câu, đọc hiểu, hình ảnh &amp; video</summary>
      <ul><li><b>Đặt câu với từ vựng</b>: đặt một câu có từ đang học bằng cách <b>gõ</b>, <b>viết tay</b> hoặc <b>nói</b>. Bấm <b>Kiểm tra ngữ pháp</b> (thông thường) để xem lỗi và gợi ý sửa (chạm vào gợi ý để sửa ngay), hoặc <b>Kiểm tra bằng AI</b> để được phân tích sâu: điểm, câu đã sửa, giải thích từng lỗi, cách dùng từ, cấu trúc câu, độ tự nhiên và câu hay hơn (dùng 1 lượt AI); <b>Đọc to</b> để nghe lại, <b>Lưu làm câu ví dụ</b> để giữ câu hay.</li>
        <li><b>Ứng dụng đọc hiểu</b>: chọn một trong 2 cách tạo đoạn văn từ các từ đang học: <b>Ghép câu ví dụ</b> (nối câu ví dụ có sẵn) hoặc <b>AI viết truyện</b> (câu chuyện mạch lạc theo trình độ, thể loại, chủ đề bạn chọn, kèm dịch nghĩa và câu hỏi đọc hiểu). Chạm vào từ bất kỳ để xem nghĩa, nghe câu hoặc thêm từ mới vào sổ. Nghe đọc cả đoạn, xem dịch, làm bài điền từ. Thẻ <b>Dán văn bản của bạn</b>: dán bài báo bất kỳ để tô các từ có trong sổ, dịch từng câu và luyện đọc.</li>
        <li><b>Học qua hình ảnh, video</b>: mỗi nghĩa của từ gắn một hình (mở <b>Google Hình ảnh</b> tìm theo nghĩa tiếng Việt rồi bấm <b>Dán hình</b>; hoặc tìm trong kho ảnh miễn phí, dán link, tải ảnh, chụp ảnh; nút thùng rác để xoá hình). Nhìn hình đặt câu, dịch nghĩa, thu âm, kiểm tra ngữ pháp. Nút <b>YouGlish</b> và <b>YouTube</b> mở video người bản xứ dùng từ đó.</li>
</ul></details>
    <details><summary>Luyện âm với từ vựng: shadowing</summary>
      <ul><li><b>Luyện nói nhại (Shadowing)</b>: nghe câu mẫu rồi nói đuổi theo, bắt chước phát âm, trọng âm, nối âm, ngữ điệu, tốc độ. Hai mức: <b>Thông thường</b> (câu ví dụ trong sổ hoặc văn bản bạn dán) và <b>AI theo cấp độ</b> (AI soạn bài nói A2–C1 theo dạng bài, chủ đề, có thể dùng từ trong sổ; có dấu / ngắt cụm, từ nhấn in đậm, mẹo phát âm từng câu; tốc độ đọc đặt theo cấp độ; dùng 1 lượt AI). Luyện theo 4 bước: Nghe hiểu → Nghe + nhìn chữ → Nhại theo chữ → Nhại không nhìn chữ. Bấm <b>Nhại cùng lúc</b> (nên đeo tai nghe) hoặc <b>Nghe rồi nhắc lại</b>: ứng dụng chấm <b>từ nói đúng</b>, <b>tốc độ</b> so với giọng mẫu và <b>độ trôi chảy</b>, tô màu từng từ, cho nghe lại giọng bạn và so sánh với mẫu. <b>Nhận xét bằng AI</b> (1 lượt) chỉ ra âm cần sửa, cách nhấn, nối âm và bài tập nhỏ. Chọn giọng có dấu ★ (giọng tự nhiên; trên Windows nên dùng Microsoft Edge). Chấm điểm cần Chrome hoặc Edge và mạng.</li></ul></details>
    <details><summary>Trò chơi từ vựng (8 trò)</summary>
      <ul class="game-list">
        <li><b>Lật thẻ ghép đôi</b> · trí nhớ: lật thẻ ghép từ với nghĩa.</li>
        <li><b>Mưa từ vựng</b> · phản xạ gõ phím: gõ từ trước khi nghĩa rơi chạm đất.</li>
        <li><b>Bông hoa từ vựng</b> · đoán chữ: đoán từng chữ cái, sai thì hoa rụng cánh.</li>
        <li><b>Nghe &amp; chọn nghĩa</b> · luyện nghe: chỉ nghe, không nhìn chữ.</li>
        <li><b>Xếp câu</b> · ngữ pháp: ghép các mảnh thành câu ví dụ đúng.</li>
        <li><b>Đúng hay Sai?</b> · chớp nhoáng: 60 giây phán đoán từ và nghĩa/hình có khớp không.</li>
        <li><b>Tìm từ ẩn</b> · quan sát: tìm các từ giấu trong bảng chữ cái theo nghĩa hoặc hình.</li>
        <li><b>Hình ảnh bí ẩn</b> · suy đoán: hình mở dần từng ô, đoán sớm được nhiều điểm. Từ đã có hình (ở mục Học qua hình ảnh) sẽ dùng hình của bạn.</li></ul>
      <p class="small muted">Từ trong trò chơi lấy theo <i>Học từ nào?</i> và <i>Số lượng từ muốn học</i>. Kỷ lục điểm lưu trên từng máy.</p></details>
    <details><summary>Thống kê và gợi ý học</summary>
      <p>Mục <b>Thống kê</b> mở đầu bằng <b>Gợi ý cho bạn hôm nay</b> (ôn từ đến hạn, ôn từ hay quên, học từ mới…), mỗi gợi ý có nút để bắt đầu ngay. Bên dưới là kết quả hôm nay, chuỗi ngày học, tỉ lệ nhớ đúng, biểu đồ 14 ngày (xanh: đúng, đỏ: chưa đúng), mức độ ghi nhớ, từ hay quên nhất, lịch ôn 7 ngày tới và lịch hoạt động 12 tuần.</p></details>
    <details><summary>Ghim tính năng hay dùng vào menu</summary>
      <p>Bấm biểu tượng <b>ghim</b> trên thẻ bất kỳ ở trang Học để đưa tính năng đó lên menu (máy tính: menu trái; điện thoại: thanh dưới). Máy tính và điện thoại có danh sách ghim riêng, lưu trên Google Drive nên không mất khi đổi máy. Bấm lại ghim để bỏ.</p></details>
    <details><summary>Cài đặt, sao lưu và nhập Excel</summary>
      <p><b>Cài đặt</b>: giọng đọc và tốc độ, mục tiêu mỗi ngày, số từ mới mỗi phiên, giao diện sáng/tối. Ở phần <b>Dữ liệu</b>: tải file Excel mẫu rồi <b>Nhập từ Excel</b> để thêm nhiều từ một lúc, <b>Xuất Excel</b> hoặc <b>Tải bản sao lưu</b> để giữ một bản trên máy.</p></details>
  </section>

  <section class="card"><h3>☁️ Dữ liệu &amp; kết nối Google Drive</h3>
    <details open><summary>Dữ liệu của tôi nằm ở đâu?</summary>
      <p>Trong <b>một file duy nhất</b> trên Google Drive của bạn: <code>Vocab-app-folder › vocab-data.json</code>. Mọi thay đổi tự đồng bộ; máy tính và điện thoại dùng chung file này. Mất mạng vẫn học được, có mạng lại sẽ tự đồng bộ. Người khác (kể cả người tạo ứng dụng) không xem được dữ liệu của bạn.</p></details>
    <details><summary>Dùng trên máy mới hoặc điện thoại</summary>
      <p>Mở ứng dụng trên máy mới, đăng nhập đúng tài khoản Google rồi bấm <b>Kết nối Google Drive</b>. Toàn bộ sổ từ sẽ hiện ra.</p></details>
    <details><summary>Dùng máy tính công cộng</summary>
      <p>Học xong, vào <b>Cài đặt</b> bấm <b>Đăng xuất &amp; xoá dữ liệu trên máy này</b>. Dữ liệu trên Drive vẫn còn nguyên.</p></details>
  </section>

  <section class="card"><h3>⌨️ Phím tắt trên máy tính</h3>
    <ul class="kbd-list"><li><kbd>N</kbd> Thêm từ mới</li><li><kbd>/</kbd> Tìm trong sổ từ vựng</li><li><kbd>Cách</kbd> Lật thẻ / xem đáp án</li>
      <li><kbd>1</kbd>–<kbd>4</kbd> Chấm Quên · Khó · Nhớ · Dễ hoặc chọn đáp án</li><li><kbd>Enter</kbd> Sang câu tiếp theo</li>
      <li><kbd>A</kbd>–<kbd>Z</kbd> Đoán chữ (Bông hoa từ vựng)</li><li><kbd>←</kbd> Sai · <kbd>→</kbd> Đúng (Đúng hay Sai?)</li></ul></section>

  <section class="card"><h3>❓ Câu hỏi thường gặp</h3>
    <details><summary>Ứng dụng có mất phí không?</summary><p>Không. Các dịch vụ ứng dụng dùng (Google Drive, từ điển, kho ảnh, kiểm tra ngữ pháp) đều miễn phí.</p></details>
    <details><summary>Vì sao viết tay, giọng nói, kiểm tra ngữ pháp, tìm hình cần mạng?</summary>
      <p>Các tính năng này dùng dịch vụ trực tuyến (nhận dạng chữ viết tay của Google, nhận dạng giọng nói của trình duyệt, LanguageTool, kho ảnh Openverse/Wikimedia). Nội dung bạn viết/nói được gửi tới dịch vụ đó để xử lý.</p></details>
    <details><summary>Kiểm tra ngữ pháp có chính xác tuyệt đối không?</summary><p>Không. Cả kiểm tra thông thường (LanguageTool) lẫn Kiểm tra bằng AI đều là công cụ tự động, có thể bỏ sót hoặc báo nhầm; AI thường giải thích kỹ và chính xác hơn. Hãy xem như gợi ý tham khảo.</p></details>
    <details><summary>Không nghe thấy giọng đọc?</summary><p>Kiểm tra âm lượng và chế độ im lặng của máy. Có thể chọn giọng khác trong <b>Cài đặt → Phát âm</b>.</p></details>
    <details><summary>Màn hình báo “Access blocked” hoặc không kết nối được?</summary><p>Tài khoản Google của bạn có thể chưa được cấp quyền dùng ứng dụng. Hãy liên hệ người tạo ứng dụng ở cuối trang này.</p></details>
  </section>

  <section class="card help-contact"><h3>💬 Liên hệ người tạo ứng dụng</h3>
    <p>Cần hỗ trợ, muốn góp ý hay xin cấp quyền sử dụng? Cứ nhắn cho mình nhé:</p>
    <div class="contact-btns">
      <a class="contact" href="mailto:${CONTACT.email}">${icon('mail')}<span><small>Email</small><b>${CONTACT.email}</b></span></a>
      <a class="contact" href="https://zalo.me/${zaloNum}" target="_blank" rel="noopener">${icon('chat')}<span><small>Zalo</small><b>${CONTACT.zalo}</b></span></a>
    </div>
    <p class="small muted center" style="margin-top:14px">VocabNote phiên bản ${APP_VERSION}</p>
  </section>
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
    case 's-next': { const pool = sentPool().filter(w => w.id !== Sent.id); if (pool.length) { Sent.id = shuffle(pool)[0].id; Sent.text = ''; Sent.result = null; Sent.ai = null; Sent.hint = false; renderSentence(); } break; }
    case 's-hint': Sent.hint = !Sent.hint; Sent.text = $('#sText')?.value ?? Sent.text; renderSentence(); break;
    case 's-speak': { const t = ($('#sText')?.value || '').trim(); if (t) TTS.speak(t); else toast('Chưa có câu để đọc'); break; }
    case 's-check': sentCheck(); break;
    case 's-ai': { const w = sentWord(); if (!w) return; const text = ($('#sText')?.value || '').trim(); Sent.text = text; aiGrammarRun(Sent, { w, text, task: 'Write an English sentence using the target word.', box: 'sentAI', to: 's' }); break; }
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
    case 'r-tab': Read.tab = el.dataset.t; $('#rPop')?.classList.add('hidden'); renderReading(); break;
    case 'r-method': {
      const k = el.dataset.m;
      if (k === 'ai' && !aiReady()) { toast(Read.ai?.enabled ? 'Bạn đã dùng hết lượt AI hôm nay.' : 'Tính năng AI chưa dùng được: ' + aiNote().replace(/<[^>]+>/g, '')); if (!Read.ai?.enabled) aiCheck(true); return; }
      Read.method = k; if (k === 'ex' && Read.n > 10) Read.n = 10; saveReadPrefs(); const y = scrollY; renderReading(); scrollTo(0, y); break;
    }
    case 'r-topic': Read.topic = Read.topic === el.dataset.t ? '' : el.dataset.t; { const i = $('#rTopic'); if (i) i.value = Read.topic; } $$('.r-topic .chip').forEach(c => c.classList.toggle('on', c.dataset.t === Read.topic)); break;
    case 'r-gen': if (!Read.busy) genPassage(); break;
    case 'r-vi': {
      const P = curP(); if (!P) return; P.showVi = !P.showVi;
      if (P.showVi && P.sentences.some(s => !s.vi)) { if (P.kind === 'custom') translatePassage(P); else toast('Một số câu chưa có dịch nghĩa trong sổ.'); }
      renderReadingCard(); break;
    }
    case 'r-play': if (Reader.playing) { Reader.stop(); setSpeaking(-1); } else Reader.play(readSentences(), setSpeaking); break;
    case 'r-say': { const i = +el.dataset.ri; $('#rPop')?.classList.add('hidden'); Reader.play([readSentences()[i]], k => setSpeaking(k < 0 ? -1 : i)); break; }
    case 'r-quiz': { const P = curP(); if (!P) return; Reader.stop(); makeQuiz(P); if (!P.quiz.items.length) { P.quiz = null; toast('Đoạn văn không có từ nào trong sổ để làm bài tập.'); return; } renderReadingCard(); $('#rCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); break; }
    case 'r-quiz-off': { const P = curP(); if (P) P.quiz = null; renderReadingCard(); break; }
    case 'r-quiz-check': {
      const Q = curP()?.quiz; if (!Q) return; $$('#rBody select.blank').forEach(s => { Q.answers[s.dataset.qk] = s.value; });
      Q.checked = true; Q.score = Q.items.filter(it => normAns(Q.answers[it.k] || '') === normAns(it.word)).length;
      renderReadingCard(); logPractice('reading'); break;
    }
    case 'r-goq': $('#rComp')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); break;
    case 'r-ans': {
      const P = curP(); if (!P?.comp || P.comp.checked) return;
      P.comp.answers[+el.dataset.q] = +el.dataset.k;
      $$(`#rComp .rq-opt[data-q="${el.dataset.q}"]`).forEach(b => b.classList.toggle('on', b === el)); break;
    }
    case 'r-comp-check': {
      const P = curP(); if (!P?.comp) return;
      const miss = P.questions.findIndex((q, i) => P.comp.answers[i] === undefined);
      if (miss >= 0) { toast(`Bạn chưa chọn đáp án cho câu ${miss + 1}`); return; }
      P.comp.checked = true; const y = scrollY; renderReadingCard(); scrollTo(0, y); logPractice('reading'); break;
    }
    case 'r-comp-again': { const P = curP(); if (P) P.comp = null; const y = scrollY; renderReadingCard(); scrollTo(0, y); break; }
    case 'r-copy': {
      const P = curP(); if (!P) return;
      const t = (P.kind === 'ai' ? P.title + '\n\n' : '') + P.sentences.map(s => s.en).join(' ');
      navigator.clipboard?.writeText(t).then(() => toast('Đã sao chép đoạn văn', 'success'), () => toast('Không sao chép được', 'error')); break;
    }
    case 'r-custom': analyzeCustom(); break;
    case 'r-edit': Read.editing = true; renderReading(); $('#rCustom')?.focus(); break;
    case 'r-edit-cancel': Read.editing = false; renderReading(); break;
    case 'r-new': Read.custom = ''; Read.customOut = null; Read.editing = false; renderReading(); $('#rCustom')?.focus(); break;
    case 'r-clear': Read.custom = ''; { const t = $('#rCustom'); if (t) { t.value = ''; t.dispatchEvent(new Event('input')); t.focus(); } } break;
    case 'r-clip': {
      if (!navigator.clipboard?.readText) { toast('Trình duyệt không cho đọc bộ nhớ tạm – hãy bấm vào ô rồi dán (Ctrl+V / giữ ngón tay → Dán).'); $('#rCustom')?.focus(); return; }
      navigator.clipboard.readText().then(txt => {
        if (!txt.trim()) { toast('Bộ nhớ tạm đang trống'); return; }
        const t = $('#rCustom'); if (!t) return;
        t.value = (t.value.trim() ? t.value.trimEnd() + '\n\n' : '') + txt.trim(); t.dispatchEvent(new Event('input'));
      }, () => { toast('Chưa được phép đọc bộ nhớ tạm – hãy bấm vào ô rồi dán (Ctrl+V / giữ ngón tay → Dán).'); $('#rCustom')?.focus(); });
      break;
    }
    case 'r-addword': $('#rPop')?.classList.add('hidden'); openEditor(null, el.dataset.w); break;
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
    case 'tf-start': tfStart(); break;
    case 'tf-ans': tfAnswer(+el.dataset.v); break;
    case 'ws-tap': wsTap(+el.dataset.i); break;
    case 'ws-hint': wsHint(); break;
    case 'ws-quit': { const S = Games.st; S.gaveUp = true; S.over = true; wsRender(); break; }
    case 'pr-pick': prPick(+el.dataset.j); break;
    case 'pr-next': prNext(); break;
    case 'pr-more': prOpen(2); break;
    case 'pr-skip': { const S = Games.st; if (S?.loading) { S.loading = false; S.img = ''; prRender(); prTick(); } break; }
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
  // Đọc hiểu: chạm vào từ được tô màu → xem nghĩa; chạm vào từ khác → nghe / thêm vào sổ; nút trong khung → nghe cả câu
  if (current === 'reading') {
    const quiz = curP()?.quiz;
    const mk = t.closest('#rBody mark.tw');
    if (mk && !quiz) { showWordPop(mk); return; }
    const wd = t.closest('#rBody .wd');
    if (wd && !quiz) { showFreeWordPop(wd); return; }
    if (!t.closest('#rPop')) $('#rPop')?.classList.add('hidden');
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
document.addEventListener('keydown', e => {
  if (current !== 'games' || !['tf', 'pic'].includes(Games.cur) || document.querySelector('dialog[open]')) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  const S = Games.st; if (!S || S.over) return;
  if (Games.cur === 'tf') {
    if (!S.started && e.key === 'Enter') { e.preventDefault(); tfStart(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); tfAnswer(0); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); tfAnswer(1); }
  } else {
    if (/^[1-4]$/.test(e.key) && S.picked === null) { e.preventDefault(); prPick(+e.key - 1); }
    else if (e.key === 'Enter' && S.picked !== null) { e.preventDefault(); prNext(); }
  }
});
window.addEventListener('vn:route', e => {
  if (e.detail !== 'games') stopGame();
  if (e.detail !== 'sentence' && Sent.listening) Sent.rec?.stop();
  if (e.detail !== 'reading') Reader.stop();
});
document.addEventListener('visibilitychange', () => { if (Games.st && Games.cur === 'rain') Games.st.paused = document.visibilityState !== 'visible'; });
window.addEventListener('resize', () => { if (current === 'sentence' && Sent.mode === 'hand') Sent.pad?.redraw(); });
