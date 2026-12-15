/* =========================================================
   VocabNote – Luyện nói nhại (Shadowing)
   Kỹ thuật shadowing: nghe câu mẫu rồi nói đuổi theo gần như cùng lúc, bắt chước
   phát âm, trọng âm, nối âm, ngữ điệu và tốc độ.
   · Thông thường: câu ví dụ trong sổ từ vựng hoặc văn bản bạn dán vào
   · AI theo cấp độ: AI viết bài nói theo cấp độ A2–C1 (có chia cụm ngắt hơi, từ nhấn, mẹo phát âm),
     gợi ý tốc độ đọc theo cấp độ, và nhận xét bài nói của bạn
   · Giọng đọc: giọng có sẵn trong máy, ưu tiên giọng tự nhiên (Microsoft … Online (Natural), Google…)
   · Chấm tự động: nhận dạng giọng nói (Chrome / Edge) → từ nói đúng, tốc độ, độ trôi chảy
   Dùng các hàm chung trong app.js và learn.js (Store, TTS, toast, icon, aiCheck, aiReady, aiNote, SR…).
   ========================================================= */

Object.assign(ICONS, {
  shadow: '<path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 11v2"/><path d="M21 12h0"/>'
});
Object.assign(VIEWS, {
  shadow: { title: 'Luyện nói nhại (Shadowing)', icon: 'shadow', label: 'Shadowing', render: renderShadow, nav: false, parent: 'study', noFab: true }
});

const SH_LEVELS = [['A2', 'A2', 'Sơ cấp', 0.75], ['B1', 'B1', 'Trung cấp', 0.85], ['B2', 'B2', 'Trung cao cấp', 0.95], ['C1', 'C1', 'Nâng cao', 1.05]];
const SH_GENRES = [['daily', 'Đời sống hằng ngày'], ['dialogue', 'Hội thoại 2 người'], ['story', 'Kể chuyện'], ['speech', 'Thuyết trình ngắn'], ['news', 'Bản tin'], ['interview', 'Phỏng vấn / IELTS Speaking']];
const SH_LENGTHS = [['short', 'Ngắn (5–6 câu)'], ['medium', 'Vừa (8–10 câu)'], ['long', 'Dài (12–14 câu)']];
const SH_TOPICS = ['Giới thiệu bản thân', 'Đi du lịch', 'Gọi món ở nhà hàng', 'Phỏng vấn xin việc', 'Mua sắm', 'Sức khoẻ', 'Học tập', 'Công nghệ'];
const SH_STAGES = [
  ['Nghe hiểu', 'Nghe 2–3 lần, đọc bản dịch để hiểu nghĩa. Chưa cần nói.'],
  ['Nghe + nhìn chữ', 'Vừa nghe vừa nhìn chữ chạy theo giọng đọc. Để ý cụm ngắt hơi (dấu /) và từ được nhấn (in đậm).'],
  ['Nhại theo chữ', 'Bấm “Nhại cùng lúc”: nói đuổi theo giọng mẫu, chỉ chậm hơn nửa nhịp, vừa nói vừa nhìn chữ.'],
  ['Nhại không nhìn chữ', 'Chữ được ẩn. Chỉ nghe và nói theo, bắt chước cả ngữ điệu và tốc độ. Đây là mức shadowing thật sự.']
];
const Sh = {
  tab: 'basic', src: 'ex', custom: '', level: 'B1', genre: 'daily', length: 'short', topic: '', nWords: 4,
  rate: 0.9, voiceURI: '', loop: 1, stage: 1, showVi: false, lesson: null, idx: 0, busy: false,
  rec: null, playing: false, playTok: 0, hl: -1, aiFb: null
};
(() => { try { Object.assign(Sh, JSON.parse(localStorage.getItem('vn-shadow') || '{}'), { lesson: null, rec: null, playing: false, busy: false, aiFb: null }); } catch { /* bỏ qua */ } })();
function shSave() { try { localStorage.setItem('vn-shadow', JSON.stringify({ tab: Sh.tab, src: Sh.src, level: Sh.level, genre: Sh.genre, length: Sh.length, nWords: Sh.nWords, rate: Sh.rate, voiceURI: Sh.voiceURI, loop: Sh.loop, stage: Sh.stage, showVi: Sh.showVi })); } catch { /* bỏ qua */ } }

/* ---------- Giọng đọc: ưu tiên giọng tự nhiên ---------- */
const shNatural = v => /natural|neural|online/i.test(v.name) || /^google/i.test(v.name) || /enhanced|premium|siri/i.test(v.name);
function shVoices() {
  const acc = (Store.settings.accent || 'en-US').toLowerCase();
  const score = v => (shNatural(v) ? 10 : 0) + (/natural|neural/i.test(v.name) ? 3 : 0) + (v.lang.replace('_', '-').toLowerCase().startsWith(acc) ? 2 : 0) + (v.localService ? 0 : 1);
  return [...(TTS.voices || [])].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
}
function shVoice(alt = false) {
  const list = shVoices();
  const main = list.find(v => v.voiceURI === Sh.voiceURI) || list.find(v => v.voiceURI === Store.settings.voiceURI && shNatural(v)) || list[0] || null;
  if (!alt || !main) return main;
  // Giọng thứ hai cho hội thoại: khác giọng chính, cùng chất lượng nếu có
  return list.find(v => v !== main && shNatural(v) === shNatural(main) && v.lang.slice(0, 2) === main.lang.slice(0, 2)) || list.find(v => v !== main) || main;
}
const shVoiceName = v => v ? v.name.replace(/^Microsoft\s+/, '').replace(/\s*-\s*English.*$/i, '').replace(/\s*\(.*?\)\s*/g, ' ').trim() : '';
function shSpeak(text, { voice, rate, onWord, onStart } = {}) {
  return new Promise(res => {
    if (!TTS.supported) { toast('Trình duyệt này không hỗ trợ đọc văn bản', 'error'); res(null); return; }
    const u = new SpeechSynthesisUtterance(text);
    const v = voice || shVoice();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = Store.settings.accent || 'en-US';
    u.rate = rate || Sh.rate;
    let t0 = 0, gotB = false, est = 0;
    u.onstart = () => {
      t0 = performance.now(); onStart?.();
      // Giọng mạng (Google…) không báo vị trí từ → ước lượng theo độ dài chữ
      if (onWord) est = setInterval(() => { if (gotB) { clearInterval(est); return; } const p = (performance.now() - t0) / (text.length * 62 / u.rate); onWord(Math.min(text.length - 1, Math.floor(p * text.length))); }, 120);
    };
    u.onboundary = e => { if (e.name === 'word' || e.charIndex > 0) { gotB = true; onWord?.(e.charIndex); } };
    const end = ok => { clearInterval(est); res(ok && t0 ? (performance.now() - t0) / 1000 : null); };
    u.onend = () => end(true); u.onerror = () => end(false);
    speechSynthesis.speak(u);
  });
}

/* ---------- Bài luyện ---------- */
function shNewLesson(o) { return { kind: 'basic', title: '', titleVi: '', level: '', focus: [], ...o, sentences: o.sentences.map(s => ({ chunks: '', stress: [], tip: '', speaker: '', vi: '', ...s, best: null, last: null, dur: {} })) }; }
function shFromExamples() {
  const ids = modeIds('shadow');
  const out = [];
  for (const id of ids) {
    const w = Store.byId(id); if (!w) continue;
    for (const e of w.examples) if (e.en && e.en.split(/\s+/).length <= 30) out.push({ en: e.en.trim(), vi: e.vi || '', word: w.word });
  }
  const pick = shuffle(out).slice(0, 12);
  if (!pick.length) { toast('Các từ trong nhóm “Học từ nào?” chưa có câu ví dụ. Hãy thêm ví dụ (Tra từ điển → Điền tự động), dán văn bản, hoặc dùng AI.'); return null; }
  return shNewLesson({ kind: 'basic', title: 'Câu ví dụ trong sổ từ vựng', sentences: pick });
}
function shFromText(text) {
  text = String(text || '').trim();
  if (!/[a-z]{2}/i.test(text)) { toast('Hãy dán một đoạn văn tiếng Anh'); $('#shCustom')?.focus(); return null; }
  const sents = text.split(/\n+/).flatMap(p => splitSentences(p)).map(s => s.trim()).filter(s => /[a-z]/i.test(s));
  // câu quá dài → tách theo dấu phẩy để dễ nhại
  const parts = sents.flatMap(s => s.split(/\s+/).length > 28 ? s.split(/(?<=[,;:])\s+/) : [s]).slice(0, 40);
  return shNewLesson({ kind: 'custom', title: 'Văn bản của bạn', sentences: parts.map(en => ({ en })) });
}
async function shGenAI() {
  if (!Read.ai) await aiCheck();
  if (!aiReady()) { toast(Read.ai?.enabled ? 'Bạn đã dùng hết lượt AI hôm nay. Hãy dùng chế độ Thông thường.' : 'AI chưa dùng được: ' + aiNote().replace(/<[^>]+>/g, ''), 'error'); return; }
  const words = Sh.nWords ? shuffle(modeIds('shadow').map(id => Store.byId(id)).filter(Boolean)).slice(0, Sh.nWords) : [];
  Sh.busy = true; renderShadow();
  let r, j = {};
  try {
    r = await fetch('/api/ai/shadow', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ level: Sh.level, genre: Sh.genre, length: Sh.length, topic: Sh.topic, accent: Store.settings.accent || 'en-US',
        words: words.map(w => ({ word: w.word, pos: w.pos || '', meaning: shortMeaning(w, 100) })) }) });
    j = await r.json().catch(() => ({}));
  } catch { j = { message: 'Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.' }; }
  Sh.busy = false;
  if (Number.isFinite(j.left) && Read.ai) Read.ai.left = j.left;
  if (!r?.ok || !Array.isArray(j.sentences) || !j.sentences.length) { renderShadow(); toast(j.message || 'AI chưa tạo được bài luyện. Hãy thử lại.', 'error'); return; }
  const lv = SH_LEVELS.find(l => l[0] === j.level) || SH_LEVELS[1];
  Sh.rate = lv[3]; shSave();
  shStart(shNewLesson({ kind: 'ai', title: j.title, titleVi: j.title_vi, level: lv[0], focus: j.focus || [], words: words.map(w => w.word), sentences: j.sentences }));
}
function shStart(L) {
  if (!L) return;
  shStop(); Sh.lesson = L; Sh.idx = 0; Sh.aiFb = null; Sh.stage = Math.min(Sh.stage || 1, 2);
  renderShadow();
  $('#shPractice')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
const shCur = () => Sh.lesson?.sentences[Sh.idx] || null;

/* ---------- So khớp lời nói với câu mẫu ---------- */
const SH_NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
function shTokens(t) {
  return String(t || '').toLowerCase().replace(/[’‘`]/g, "'")
    .replace(/\bcan't\b/g, 'can not').replace(/\bwon't\b/g, 'will not').replace(/\bshan't\b/g, 'shall not').replace(/n't\b/g, ' not')
    .replace(/'re\b/g, ' are').replace(/'ll\b/g, ' will').replace(/'ve\b/g, ' have').replace(/'m\b/g, ' am').replace(/'d\b/g, ' would')
    .replace(/\b(it|that|what|there|he|she|who|where|here|how|let)'s\b/g, (m, a) => a === 'let' ? 'let us' : a + ' is')
    .replace(/\bcannot\b/g, 'can not').replace(/\bok(ay)?\b/g, 'okay').replace(/%/g, ' percent')
    .replace(/\d+/g, d => +d <= 20 ? SH_NUM[+d] : d)
    .replace(/[^a-z0-9' ]+/g, ' ').replace(/'/g, '').split(/\s+/).filter(Boolean);
}
function shEdit(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } }
  return d[b.length];
}
// Gần đúng: sai 1 ký tự với từ dài, hoặc khác đuôi -s / -ed (lỗi âm cuối hay gặp của người Việt)
const shNear = (t, h) => t.length > 3 && (shEdit(t, h) <= 1 || t.replace(/(es|s|ed|d)$/, '') === h.replace(/(es|s|ed|d)$/, ''));
function shAlign(target, heard) {
  const T = shTokens(target), H = shTokens(heard);
  const n = T.length, m = H.length, sc = (a, b) => a === b ? 2 : shNear(a, b) ? 1 : -9;
  const D = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) D[i][j] = Math.max(D[i + 1][j], D[i][j + 1], sc(T[i], H[j]) > 0 ? D[i + 1][j + 1] + sc(T[i], H[j]) : -1);
  const st = new Array(n).fill('miss'), heardAs = new Array(n).fill('');
  let i = 0, j = 0, extra = 0;
  while (i < n && j < m) {
    const s = sc(T[i], H[j]);
    if (s > 0 && D[i][j] === D[i + 1][j + 1] + s) { st[i] = s === 2 ? 'ok' : 'near'; heardAs[i] = H[j]; i++; j++; }
    else if (D[i][j] === D[i + 1][j]) { i++; }
    else { j++; extra++; }
  }
  extra += m - j;
  const pts = st.reduce((a, s) => a + (s === 'ok' ? 1 : s === 'near' ? 0.5 : 0), 0);
  return { T, st, heardAs, extra, acc: n ? pts / n : 0 };
}
// Gắn trạng thái từng từ (theo từ đã chuẩn hoá) vào các từ hiển thị của câu
function shWordSpans(en) {
  const out = []; const re = /[A-Za-z0-9][A-Za-z0-9'’-]*/g; let m;
  while ((m = re.exec(en))) out.push({ text: m[0], at: m.index, n: shTokens(m[0]).length || 1 });
  return out;
}

/* ---------- Thu âm + nhận dạng + đo tốc độ ---------- */
function shStop() {
  Sh.playTok++;
  if (TTS.supported) speechSynthesis.cancel();
  Sh.playing = false; Sh.hl = -1;
  const R = Sh.rec; if (R && !R.done) R.finish(true);
}
async function shPlay(i = Sh.idx, { all = false } = {}) {
  const L = Sh.lesson; if (!L) return;
  shStop(); const tok = Sh.playTok;
  Sh.playing = true; shPaintCtl();
  const idxs = all ? L.sentences.map((_, k) => k).slice(i) : [i];
  for (const k of idxs) {
    if (all && k !== Sh.idx) { Sh.idx = k; Sh.aiFb = null; shPaintSentence(); }
    const s = L.sentences[k];
    for (let rep = 0; rep < (all ? 1 : Sh.loop); rep++) {
      if (tok !== Sh.playTok) return;
      const d = await shSpeak(s.en, { voice: shVoice(s.speaker === 'B'), onWord: c => shHighlight(c) });
      if (d) s.dur[Sh.rate] = d;
      Sh.hl = -1; shHighlight(-1);
      if (tok !== Sh.playTok) return;
      await sleep(all ? 350 : 600);
    }
  }
  if (tok === Sh.playTok) { Sh.playing = false; shPaintCtl(); }
}
async function shRecord(mode) {
  const s = shCur(); if (!s) return;
  if (Sh.rec && !Sh.rec.done) { Sh.rec.finish(); return; }
  shStop();
  if (!navigator.mediaDevices?.getUserMedia) { toast('Trình duyệt này không cho thu âm. Hãy dùng Chrome hoặc Edge.', 'error'); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch { toast('Chưa được phép dùng micro. Hãy cho phép micro trong trình duyệt rồi thử lại.', 'error'); return; }
  const tok = ++Sh.playTok;
  const R = { mode, done: false, heard: '', alts: [], interim: '', chunks: [], t0: 0, voiced: [], level: 0, srOk: !!SR, url: '' };
  Sh.rec = R; s.last = null; Sh.aiFb = null;
  // Mức âm thanh: phát hiện lúc bắt đầu / kết thúc nói và các khoảng ngừng
  const AC = window.AudioContext || window.webkitAudioContext;
  let ac = null, an = null, buf = null, timer = 0;
  try { ac = new AC(); const src = ac.createMediaStreamSource(stream); an = ac.createAnalyser(); an.fftSize = 1024; src.connect(an); buf = new Float32Array(an.fftSize); } catch { /* không đo được mức âm */ }
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(m => window.MediaRecorder?.isTypeSupported?.(m));
  let mr = null;
  try { mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); mr.ondataavailable = e => { if (e.data?.size) R.chunks.push(e.data); }; } catch { /* trình duyệt không thu được */ }
  let sr = null;
  if (SR) {
    sr = new SR(); sr.lang = Store.settings.accent || 'en-US'; sr.interimResults = true; sr.continuous = true; sr.maxAlternatives = 3;
    let fin = [];
    sr.onresult = ev => {
      let interim = '';
      for (let k = ev.resultIndex; k < ev.results.length; k++) {
        const x = ev.results[k];
        if (x.isFinal) fin[k] = [...x].map(a => a.transcript); else interim += x[0].transcript;
      }
      R.heard = fin.filter(Boolean).map(a => a[0]).join(' ').trim();
      R.alts = [1, 2].map(n => fin.filter(Boolean).map(a => a[n] || a[0]).join(' ').trim()).filter(t => t && t !== R.heard);
      R.interim = interim; const live = $('#shLive'); if (live) live.textContent = (R.heard + ' ' + interim).trim() || '…';
    };
    sr.onerror = ev => { if (['not-allowed', 'service-not-allowed'].includes(ev.error)) R.srOk = false; if (ev.error === 'network') { R.srOk = false; R.srErr = 'Cần mạng để chấm điểm tự động.'; } };
    sr.onend = () => { if (!R.done && R.srWant) { try { sr.start(); } catch { /* đã dừng */ } } };
  }
  let resolveRec; const recorded = new Promise(r => { resolveRec = r; });
  if (mr) mr.onstop = () => resolveRec();
  const est = s.dur[Sh.rate] || Math.max(1.6, shTokens(s.en).length * 0.42 / Sh.rate);
  let modelEnd = 0, lastVoice = 0, anyVoice = false;
  R.finish = async (cancel = false) => {
    if (R.done) return; R.done = true; R.srWant = false;
    if (R.waiting) cancel = true;
    clearInterval(timer);
    try { sr?.stop(); } catch { /* bỏ qua */ }
    try { if (mr && mr.state !== 'inactive') mr.stop(); else resolveRec(); } catch { resolveRec(); }
    if (TTS.supported && (R.mode === 'shadow' || cancel)) speechSynthesis.cancel();
    await Promise.race([recorded, sleep(1500)]);
    // chờ kết quả nhận dạng cuối cùng
    if (sr && !cancel) await sleep(700);
    stream.getTracks().forEach(t => t.stop()); try { ac?.close(); } catch { /* bỏ qua */ }
    if (R.chunks.length) R.url = URL.createObjectURL(new Blob(R.chunks, { type: R.chunks[0].type || 'audio/webm' }));
    if (Sh.rec !== R) return;
    if (cancel || tok !== Sh.playTok) { Sh.rec = null; shPaintSentence(); return; }
    shScore(s, R);
  };
  const startCapture = () => {
    R.t0 = performance.now();
    try { mr?.start(); } catch { /* bỏ qua */ }
    if (sr) { R.srWant = true; try { sr.start(); } catch { /* bỏ qua */ } }
    timer = setInterval(() => {
      const now = (performance.now() - R.t0) / 1000;
      if (an) {
        an.getFloatTimeDomainData(buf);
        let e = 0; for (let k = 0; k < buf.length; k++) e += buf[k] * buf[k];
        const rms = Math.sqrt(e / buf.length);
        R.level = Math.min(1, rms * 9);
        const on = rms > 0.02;
        R.voiced.push(on ? 1 : 0);
        if (on) { anyVoice = true; lastVoice = now; }
        const bar = $('#shMeter i'); if (bar) bar.style.width = Math.round(R.level * 100) + '%';
      }
      // Tự dừng: đã nói rồi im lặng ~1,4 giây (sau khi giọng mẫu đọc xong), hoặc quá thời gian
      const quiet = anyVoice && now - lastVoice > 1.4 && (R.mode !== 'shadow' || modelEnd);
      if (quiet || now > Math.max(8, est * 2.6 + (R.mode === 'shadow' ? 0 : 2)) || (!an && now > est * 1.6 + 2)) R.finish();
    }, 50);
  };
  shPaintSentence();
  if (mode === 'shadow') {
    // Nhại cùng lúc: thu âm và giọng mẫu bắt đầu cùng nhau (nên đeo tai nghe để micro không thu giọng máy)
    startCapture();
    shSpeak(s.en, { voice: shVoice(s.speaker === 'B'), onWord: c => shHighlight(c) }).then(d => { if (d) s.dur[Sh.rate] = d; modelEnd = performance.now(); shHighlight(-1); });
  } else {
    // Nghe rồi nhắc lại: phát mẫu, xong mới tới lượt bạn
    R.waiting = true; shPaintSentence();
    const d = await shSpeak(s.en, { voice: shVoice(s.speaker === 'B'), onWord: c => shHighlight(c) });
    shHighlight(-1);
    if (d) s.dur[Sh.rate] = d;
    if (R.done || Sh.rec !== R) { stream.getTracks().forEach(t => t.stop()); return; }
    R.waiting = false; modelEnd = 1; shPaintSentence(); startCapture();
  }
}
function shScore(s, R) {
  const cands = [R.heard, ...R.alts].filter(Boolean);
  let A = shAlign(s.en, ''); let heard = '';
  for (const c of cands) { const x = shAlign(s.en, c); if (x.acc > A.acc || !heard) { A = x; heard = c; } }
  // Tốc độ & độ trôi chảy từ mức âm thanh (mỗi mẫu 50 ms)
  const v = R.voiced, first = v.indexOf(1), last = v.lastIndexOf(1);
  const speakSec = first >= 0 ? (last - first + 1) * 0.05 : 0;
  let pauses = 0, run = 0;
  for (let k = first; k >= 0 && k <= last; k++) { if (!v[k]) run++; else { if (run * 0.05 >= 0.7) pauses++; run = 0; } }
  const nW = A.T.length, modelSec = s.dur[Sh.rate] || 0;
  const wpm = speakSec > 0.4 ? Math.round(nW / speakSec * 60) : 0, modelWpm = modelSec ? Math.round(nW / modelSec * 60) : 0;
  const ratio = wpm && modelWpm ? wpm / modelWpm : 0;
  const speed = !wpm ? 0 : !ratio ? 70 : Math.max(0, Math.round(100 - Math.max(0, Math.abs(ratio - 1) - 0.12) * 160));
  const allowed = Math.floor(nW / 9);   // câu dài được ngừng lấy hơi vài lần
  const fluency = !wpm ? 0 : Math.max(0, 100 - Math.max(0, pauses - allowed) * 22);
  const lag = R.mode === 'shadow' && first >= 0 ? Math.round(first * 50) : null;
  const scored = !!(R.srOk && heard);
  if (R.srOk && !heard && first >= 0) R.srErr = 'Máy chưa nhận ra lời bạn nói. Hãy nói to, rõ hơn và kiểm tra kết nối mạng.';
  const acc = Math.round(A.acc * 100);
  const total = scored ? Math.round(acc * 0.6 + speed * 0.25 + fluency * 0.15) : null;
  s.last = { mode: R.mode, heard, alts: R.alts, st: A.st, heardAs: A.heardAs, extra: A.extra, acc, speed, fluency, pauses, wpm, modelWpm, ratio, lag, total, url: R.url, scored, noSpeech: first < 0, srErr: R.srErr || '', rate: Sh.rate, at: Date.now() };
  if (total != null && (s.best == null || total > s.best)) s.best = total;
  Sh.rec = null;
  if (total != null) { Store.logDay('shadow'); Store.save(); }
  shPaintSentence(); shPaintDots();
}

/* ---------- Nhận xét bằng AI ---------- */
async function shAiCheck() {
  const s = shCur(), x = s?.last; if (!x) return;
  if (!x.heard) { toast('Chưa nhận được lời bạn nói, AI chưa có gì để nhận xét. Hãy nói lại rõ hơn.'); return; }
  if (!Read.ai) await aiCheck();
  if (!aiReady()) { toast(Read.ai?.enabled ? 'Bạn đã dùng hết lượt AI hôm nay.' : 'AI chưa dùng được: ' + aiNote().replace(/<[^>]+>/g, ''), 'error'); return; }
  const at = x.at; Sh.aiFb = { at, loading: true }; shPaintSentence();
  const words = shWordSpans(s.en);
  let r, j = {};
  try {
    r = await fetch('/api/ai/shadow-check', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ target: s.en, heard: x.heard, alts: x.alts, level: Sh.lesson.level || Sh.level, accent: Store.settings.accent || 'en-US', mode: x.mode,
        missed: x.st.map((t, k) => t !== 'ok' ? `${A_tok(s.en, k)}${x.heardAs[k] ? ` → "${x.heardAs[k]}"` : ' → (không nghe thấy)'}` : '').filter(Boolean),
        stats: { acc: x.acc, wpm: x.wpm, modelWpm: x.modelWpm, pauses: x.pauses, lagMs: x.lag, rate: x.rate, words: words.length } }) });
    j = await r.json().catch(() => ({}));
  } catch { j = { message: 'Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.' }; }
  if (Sh.aiFb?.at !== at) return;
  if (Number.isFinite(j.left) && Read.ai) Read.ai.left = j.left;
  Sh.aiFb = r?.ok && Number.isFinite(j.score) ? { at, data: j } : { at, err: j.message || 'AI chưa nhận xét được. Hãy thử lại.' };
  shPaintSentence();
}
const A_tok = (en, k) => shTokens(en)[k] || '';

/* ---------- Giao diện ---------- */
function renderShadow() {
  const view = $('#view');
  const tab = (k, ic, label) => `<button type="button" role="tab" aria-selected="${Sh.tab === k}" class="${Sh.tab === k ? 'on' : ''}" data-sh="tab" data-t="${k}">${icon(ic, 'sm')}${label}</button>`;
  view.innerHTML = `<div class="learn-wrap sh-wrap">
    ${backToStudy()}
    <section class="card sh-intro">
      <div class="sh-intro-h"><div class="ic c9">${icon('shadow')}</div><div><h2>Luyện nói nhại (Shadowing)</h2>
        <p class="muted small">Nghe câu mẫu và nói đuổi theo ngay, chậm hơn nửa nhịp, bắt chước cả phát âm, trọng âm, nối âm, ngữ điệu và tốc độ. Mỗi ngày 10–15 phút giúp nói trôi chảy và tự nhiên hơn.</p></div></div>
      <details class="sh-how"><summary>Cách luyện 4 bước & mẹo</summary>
        <ol>${SH_STAGES.map(([t, d]) => `<li><b>${t}:</b> ${d}</li>`).join('')}</ol>
        <p class="small muted">Mẹo: đeo tai nghe khi nhại cùng lúc (để micro chỉ thu giọng bạn). Bắt đầu ở tốc độ chậm, đạt từ 80 điểm thì tăng tốc độ. Chấm điểm tự động cần Chrome hoặc Edge và kết nối mạng.</p></details>
    </section>
    <div class="seg wide sh-tabs" role="tablist">${tab('basic', 'book', 'Thông thường')}${tab('ai', 'sparkle', 'AI theo cấp độ')}</div>
    ${Sh.tab === 'ai' ? shAiSetupHTML() : shBasicSetupHTML()}
    <div id="shPractice">${Sh.lesson ? shPracticeHTML() : ''}</div>
  </div>`;
  const ta = $('#shCustom'); if (ta) ta.oninput = () => { Sh.custom = ta.value; };
  const tp = $('#shTopic'); if (tp) tp.oninput = () => { Sh.topic = tp.value; $$('.sh-topics .chip').forEach(c => c.classList.toggle('on', c.dataset.t === Sh.topic)); };
  for (const [id, k] of [['shGenre', 'genre'], ['shLength', 'length'], ['shNWords', 'nWords']]) { const el = $('#' + id); if (el) el.onchange = () => { Sh[k] = k === 'nWords' ? +el.value : el.value; shSave(); }; }
  shBindPractice();
  if (Sh.tab === 'ai' && !Read.ai) aiCheck().then(() => { if (current === 'shadow' && Sh.tab === 'ai' && !Sh.busy) { const n = $('#shAiNote'); if (n) n.innerHTML = aiNote(); } });
}
function shBasicSetupHTML() {
  const o = modeOpts('shadow');
  const nEx = modeIds('shadow').reduce((n, id) => n + (Store.byId(id)?.examples.length || 0), 0);
  return `<section class="card sh-setup">
    <div class="sh-src" role="radiogroup" aria-label="Nguồn câu luyện">
      <label class="${Sh.src === 'ex' ? 'on' : ''}"><input type="radio" name="shSrc" value="ex" ${Sh.src === 'ex' ? 'checked' : ''} data-sh="src"><span><b>Câu ví dụ trong sổ từ vựng</b><small>${nEx} câu từ nhóm “${esc(optSummary(o, 'shadow'))}” · đổi nhóm bằng nút ${icon('settings', 'sm')} trên thẻ ở trang Học</small></span></label>
      <label class="${Sh.src === 'text' ? 'on' : ''}"><input type="radio" name="shSrc" value="text" ${Sh.src === 'text' ? 'checked' : ''} data-sh="src"><span><b>Văn bản của bạn</b><small>Dán lời bài hát, đoạn hội thoại, bài nói… ứng dụng tự tách câu</small></span></label>
    </div>
    ${Sh.src === 'text' ? `<textarea id="shCustom" rows="5" class="input" placeholder="Dán đoạn văn tiếng Anh vào đây…">${esc(Sh.custom)}</textarea>` : ''}
    <div class="row"><span class="spacer"></span><button type="button" class="btn primary" data-sh="start-basic">${icon('play', 'sm')}Bắt đầu luyện</button></div>
  </section>`;
}
function shAiSetupHTML() {
  return `<section class="card sh-setup">
    <div class="field"><label>Cấp độ</label>
      <div class="sh-levels">${SH_LEVELS.map(([k, , name, r]) => `<button type="button" class="sh-lv ${Sh.level === k ? 'on' : ''}" data-sh="level" data-v="${k}"><b>${k}</b><span>${name}</span><small>tốc độ ${r}×</small></button>`).join('')}</div>
      <span class="hint">Cấp độ quyết định độ dài câu, từ vựng, cấu trúc và tốc độ đọc gợi ý.</span></div>
    <div class="grid3">
      <div class="field"><label for="shGenre">Dạng bài</label>${sel('shGenre', SH_GENRES, Sh.genre)}</div>
      <div class="field"><label for="shLength">Độ dài</label>${sel('shLength', SH_LENGTHS, Sh.length)}</div>
      <div class="field"><label for="shNWords">Dùng từ trong sổ</label>${sel('shNWords', [[0, 'Không'], [2, '2 từ'], [4, '4 từ'], [6, '6 từ'], [8, '8 từ']], Sh.nWords)}</div>
    </div>
    <div class="field"><label for="shTopic">Chủ đề (tuỳ chọn)</label>
      <input id="shTopic" class="input" value="${esc(Sh.topic)}" placeholder="vd: hỏi đường ở sân bay">
      <div class="sh-topics">${SH_TOPICS.map(t => `<button type="button" class="chip ${Sh.topic === t ? 'on' : ''}" data-sh="topic" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
    <div class="row"><span class="small muted" id="shAiNote">${aiNote()}</span><span class="spacer"></span>
      <button type="button" class="btn primary" data-sh="start-ai" ${Sh.busy ? 'disabled' : ''}>${Sh.busy ? '<span class="spin sm"></span>AI đang soạn bài…' : `${icon('sparkle', 'sm')}Tạo bài luyện bằng AI`}</button></div>
    ${Sh.busy ? '<div class="r-skel"><span></span><span></span><span></span></div>' : ''}
  </section>`;
}
function shPracticeHTML() {
  const L = Sh.lesson;
  const voices = shVoices();
  return `<section class="card sh-card">
    <div class="sh-top">
      <div><h3>${esc(L.title || 'Bài luyện')}</h3>${L.titleVi ? `<div class="small muted">${esc(L.titleVi)}</div>` : ''}
        <div class="sh-meta">${L.level ? `<span class="lvl lvl-${L.level[0].toLowerCase()}">${L.level}</span>` : ''}${L.kind === 'ai' ? `<span class="tag">${icon('sparkle', 'sm')}AI</span>` : ''}${(L.words || []).map(w => `<span class="tag">${esc(w)}</span>`).join('')}</div></div>
      <button type="button" class="btn sm" data-sh="play-all">${icon('headphones', 'sm')}Nghe cả bài</button>
    </div>
    ${L.focus?.length ? `<div class="sh-focus small"><b>Trọng tâm phát âm của bài:</b> ${L.focus.map(esc).join(' · ')}</div>` : ''}
    <div class="sh-stages" role="tablist" aria-label="Bước luyện">${SH_STAGES.map(([t], k) => `<button type="button" role="tab" aria-selected="${Sh.stage === k + 1}" class="${Sh.stage === k + 1 ? 'on' : ''}" data-sh="stage" data-v="${k + 1}"><i>${k + 1}</i>${t}</button>`).join('')}</div>
    <p class="small muted sh-stage-tip" id="shStageTip">${SH_STAGES[Sh.stage - 1][1]}</p>
    <div class="sh-nav"><button type="button" class="icon-btn" data-sh="prev" aria-label="Câu trước" ${Sh.idx ? '' : 'disabled'}>${icon('left')}</button>
      <div class="sh-dots" id="shDots">${shDotsHTML()}</div>
      <button type="button" class="icon-btn" data-sh="next" aria-label="Câu sau" ${Sh.idx < L.sentences.length - 1 ? '' : 'disabled'}>${icon('right')}</button></div>
    <div id="shSentence">${shSentenceHTML()}</div>
    <details class="sh-set" ${Sh.setOpen === false ? '' : 'open'}><summary>${icon('settings', 'sm')}Giọng đọc &amp; tốc độ: <b>${esc(shVoiceName(shVoice()) || 'mặc định')}</b> · <b id="shRateS">${Sh.rate.toFixed(2)}×</b></summary>
    <div class="sh-voice">
      <label class="field sm"><span>Giọng đọc</span><select id="shVoiceSel">${voices.length ? voices.map(v => `<option value="${esc(v.voiceURI)}" ${v === shVoice() ? 'selected' : ''}>${shNatural(v) ? '★ ' : ''}${esc(shVoiceName(v))} (${esc(v.lang)})</option>`).join('') : '<option>Giọng mặc định</option>'}</select></label>
      <label class="field sm sh-rate"><span>Tốc độ <b id="shRateV">${Sh.rate.toFixed(2)}×</b></span><input type="range" id="shRate" min="0.5" max="1.3" step="0.05" value="${Sh.rate}"></label>
      <label class="field sm"><span>Nghe mẫu</span><select id="shLoop">${[1, 2, 3].map(n => `<option value="${n}" ${Sh.loop === n ? 'selected' : ''}>${n} lần</option>`).join('')}</select></label>
    </div>
    ${voices.length && !voices.some(shNatural) ? `<p class="small sh-warn">Máy này chưa có giọng đọc tự nhiên. Trên Windows hãy mở bằng <b>Microsoft Edge</b> (có các giọng “Natural” như Aria, Jenny, Guy); trên Android/iPhone hãy cài thêm giọng tiếng Anh chất lượng cao trong Cài đặt → Chuyển văn bản thành giọng nói.</p>` : ''}
    </details>
  </section>`;
}
function shDotsHTML() {
  const L = Sh.lesson;
  return L.sentences.map((s, k) => `<button type="button" class="sh-dot ${k === Sh.idx ? 'cur' : ''} ${s.best == null ? '' : s.best >= 80 ? 'good' : s.best >= 55 ? 'mid' : 'low'}" data-sh="go" data-v="${k}" title="Câu ${k + 1}${s.best != null ? ` · ${s.best} điểm` : ''}">${k + 1}</button>`).join('');
}
function shTextHTML(s) {
  // Chia cụm (dấu /), nhấn mạnh từ được nhấn trọng âm, đánh dấu từng từ để chạy chữ theo giọng đọc
  const stress = new Set((s.stress || []).map(w => w.toLowerCase()));
  const st = s.last?.st, spans = shWordSpans(s.en);
  // cụm ngắt hơi: đếm số từ trước mỗi dấu | trong chuỗi AI trả về
  const breaks = new Set(); let cw = 0;
  if (s.chunks) for (const part of s.chunks.split('|').slice(0, -1)) { cw += shWordSpans(part).length; breaks.add(cw - 1); }
  let html = '', at = 0, k = 0, brk = false;
  const gap = (from, to) => {
    const g = s.en.slice(from, to);
    if (!brk) return esc(g);
    // dấu / đặt sau dấu câu (vd “Excuse me, / where’s…”)
    const m = /^(\S*)(\s*)$/.exec(g) || ['', g, ''];
    brk = false; return esc(m[1]) + '<span class="sh-br" aria-hidden="true"> /</span>' + esc(m[2] || ' ');
  };
  spans.forEach((sp, wi) => {
    html += gap(at, sp.at);
    const cls = st ? (st.slice(k, k + sp.n).every(x => x === 'ok') ? 'w-ok' : st.slice(k, k + sp.n).some(x => x !== 'miss') ? 'w-near' : 'w-miss') : '';
    const heard = st && cls !== 'w-ok' ? s.last.heardAs.slice(k, k + sp.n).filter(Boolean).join(' ') : '';
    html += `<span class="sw ${cls} ${stress.has(sp.text.toLowerCase().replace(/[’']/g, "'")) ? 'stress' : ''}" data-at="${sp.at}" ${heard ? `title="Máy nghe thành: ${esc(heard)}"` : cls === 'w-miss' ? 'title="Máy chưa nghe thấy từ này"' : ''}>${esc(sp.text)}</span>`;
    brk = breaks.has(wi) && wi < spans.length - 1;
    at = sp.at + sp.text.length; k += sp.n;
  });
  return html + gap(at, s.en.length);
}
function shSentenceHTML() {
  const L = Sh.lesson, s = shCur(); if (!s) return '';
  const R = Sh.rec, recOn = R && !R.done;
  const hide = Sh.stage === 4 && !s.last && !Sh.peek;
  const showVi = (Sh.stage === 1 || Sh.showVi) && s.vi;
  return `<div class="sh-sent ${hide ? 'hidden-text' : ''}">
      <div class="sh-no small muted">Câu ${Sh.idx + 1}/${L.sentences.length}${s.speaker ? ` · Người ${esc(s.speaker)}` : ''}${s.word ? ` · từ <b>${esc(s.word)}</b>` : ''}${s.best != null ? ` · tốt nhất <b>${s.best}</b> điểm` : ''}</div>
      <p class="sh-en" id="shEn" lang="en">${shTextHTML(s)}</p>
      ${hide ? `<button type="button" class="btn sm ghost" data-sh="peek">${icon('eye', 'sm')}Xem chữ</button>` : ''}
      ${showVi ? `<p class="sh-vi">${esc(s.vi)}</p>` : s.vi ? `<button type="button" class="link-btn small" data-sh="vi">Hiện dịch nghĩa</button>` : ''}
      ${s.tip && Sh.stage >= 2 ? `<p class="sh-tip small">${icon('sparkle', 'sm')}${esc(s.tip)}</p>` : ''}
    </div>
    <div class="sh-actions" id="shCtl">${shCtlHTML()}</div>
    ${recOn ? `<div class="sh-rec ${R.waiting ? 'wait' : ''}"><div class="sh-rec-h"><span class="dot"></span>${R.waiting ? 'Nghe mẫu… chuẩn bị nói' : R.mode === 'shadow' ? 'Đang thu: nói theo ngay!' : 'Đến lượt bạn: nói lại câu vừa nghe'}</div>
      <div class="sh-meter" id="shMeter"><i></i></div>
      ${SR ? '<div class="sh-live small" id="shLive">…</div>' : '<div class="small muted">Trình duyệt này không chuyển giọng nói thành chữ nên không chấm điểm được; bạn vẫn nghe lại và so sánh được.</div>'}
      <button type="button" class="btn sm" data-sh="stop-rec">${icon('stop', 'sm')}Xong</button></div>` : ''}
    <div id="shResult">${s.last ? shResultHTML(s) : ''}</div>`;
}
function shCtlHTML() {
  const recOn = Sh.rec && !Sh.rec.done;
  return `<button type="button" class="btn ${Sh.playing ? '' : 'soft'}" data-sh="${Sh.playing ? 'stop' : 'play'}" ${recOn ? 'disabled' : ''}>${icon(Sh.playing ? 'stop' : 'vol', 'sm')}${Sh.playing ? 'Dừng' : 'Nghe mẫu'}</button>
    <button type="button" class="btn primary" data-sh="rec-shadow" ${recOn && Sh.rec.mode !== 'shadow' ? 'disabled' : ''} title="Giọng mẫu và micro chạy cùng lúc – nên đeo tai nghe">${icon(recOn && Sh.rec.mode === 'shadow' ? 'stop' : 'mic', 'sm')}${recOn && Sh.rec.mode === 'shadow' ? 'Dừng thu' : 'Nhại cùng lúc'}</button>
    <button type="button" class="btn" data-sh="rec-repeat" ${recOn && Sh.rec.mode !== 'repeat' ? 'disabled' : ''} title="Nghe hết câu mẫu rồi nói lại">${icon(recOn && Sh.rec.mode === 'repeat' ? 'stop' : 'repeat', 'sm')}${recOn && Sh.rec.mode === 'repeat' ? 'Dừng thu' : 'Nghe rồi nhắc lại'}</button>`;
}
function shBar(label, v, note) {
  const tone = v >= 80 ? 'good' : v >= 55 ? 'mid' : 'low';
  return `<div class="sh-bar ${tone}"><div class="row"><b>${label}</b><span class="spacer"></span><span>${v}</span></div><div class="track"><i style="width:${v}%"></i></div>${note ? `<div class="small muted">${note}</div>` : ''}</div>`;
}
function shResultHTML(s) {
  const x = s.last;
  const play = x.url ? `<button type="button" class="btn sm" data-sh="play-me">${icon('play', 'sm')}Nghe giọng bạn</button><button type="button" class="btn sm" data-sh="compare">${icon('headphones', 'sm')}So sánh: mẫu → bạn</button>` : '';
  if (x.noSpeech) return `<div class="sh-res"><p class="err">Không nghe thấy tiếng bạn nói. Hãy kiểm tra micro và nói to, rõ hơn.</p></div>`;
  if (!x.scored) return `<div class="sh-res"><p class="small muted">${esc(x.srErr || 'Chưa chấm điểm tự động được (trình duyệt không hỗ trợ nhận dạng giọng nói, hoặc không nhận được lời nói).')} Hãy nghe lại giọng bạn và tự so sánh với giọng mẫu.</p><div class="row">${play}</div></div>`;
  const tone = x.total >= 80 ? 'good' : x.total >= 55 ? 'mid' : 'low';
  const verdict = x.total >= 90 ? 'Xuất sắc! Hãy thử tốc độ nhanh hơn hoặc bước 4.' : x.total >= 80 ? 'Rất tốt! Nhại thêm 1–2 lần cho thật tự nhiên.' : x.total >= 55 ? 'Khá rồi. Nghe lại các từ tô màu và nhại lại.' : 'Hãy giảm tốc độ, nghe mẫu vài lần rồi nhại từng cụm.';
  const sp = x.ratio ? (x.ratio < 0.88 ? `chậm hơn mẫu ${Math.round((1 - x.ratio) * 100)}%` : x.ratio > 1.12 ? `nhanh hơn mẫu ${Math.round((x.ratio - 1) * 100)}%` : 'gần bằng tốc độ mẫu') : '';
  const missed = x.st.filter(t => t === 'miss').length, near = x.st.filter(t => t === 'near').length;
  const F = Sh.aiFb && Sh.aiFb.at === x.at ? Sh.aiFb : null;
  return `<div class="sh-res">
    <div class="sh-score ${tone}"><div class="ring" style="--p:${x.total}"><div>${x.total}<small>điểm</small></div></div>
      <div><b>${verdict}</b><div class="small muted">${x.mode === 'shadow' ? 'Nhại cùng lúc' : 'Nghe rồi nhắc lại'} · tốc độ ${x.rate}×${x.lag != null ? ` · bắt đầu nói sau mẫu ${(x.lag / 1000).toFixed(1)} giây` : ''}</div></div></div>
    <div class="sh-bars">
      ${shBar('Phát âm đúng từ', x.acc, `${x.st.length - missed - near}/${x.st.length} từ máy nghe đúng${near ? `, ${near} từ gần đúng` : ''}${missed ? `, ${missed} từ chưa nghe ra` : ''}`)}
      ${shBar('Tốc độ', x.speed, x.wpm ? `${x.wpm} từ/phút${x.modelWpm ? `, mẫu ${x.modelWpm} từ/phút – ${sp}` : ''}` : '')}
      ${shBar('Trôi chảy', x.fluency, x.pauses ? `${x.pauses} lần ngừng lâu giữa câu` : 'Không ngừng ngắt quãng')}
    </div>
    <p class="small"><span class="sh-key w-ok">đúng</span><span class="sh-key w-near">gần đúng</span><span class="sh-key w-miss">chưa nghe ra</span> — di chuột / chạm vào từ tô màu để xem máy nghe thành gì.</p>
    <p class="small sh-heard"><b>Máy nghe được:</b> “${esc(x.heard)}”</p>
    <div class="row sh-res-btns">${play}
      <button type="button" class="btn sm ${F ? '' : 'soft'}" data-sh="ai-check" ${F?.loading ? 'disabled' : ''}>${icon('sparkle', 'sm')}Nhận xét bằng AI</button>
      ${Sh.idx < Sh.lesson.sentences.length - 1 ? `<button type="button" class="btn sm primary" data-sh="next">Câu tiếp ${icon('right', 'sm')}</button>` : `<button type="button" class="btn sm primary" data-sh="summary">${icon('trophy', 'sm')}Xem kết quả cả bài</button>`}</div>
    ${F ? shAiHTML(F) : ''}
  </div>`;
}
function shAiHTML(F) {
  if (F.loading) return `<div class="sh-ai"><div class="r-skel"><span></span><span></span></div><p class="small muted">AI đang nhận xét bài nói của bạn…</p></div>`;
  if (F.err) return `<div class="sh-ai"><p class="err">${esc(F.err)}</p></div>`;
  const D = F.data;
  return `<div class="sh-ai"><div class="ag-head"><h3>${icon('sparkle', 'sm')} Nhận xét của AI · ${D.score}/10</h3></div>
    <p><b>${esc(D.verdict)}</b></p>
    ${D.sounds.length ? `<h4>Âm cần sửa</h4><ul class="sh-ai-list">${D.sounds.map(x => `<li><b>${esc(x.word)}</b>${x.heard_as ? ` <span class="muted">(máy nghe thành “${esc(x.heard_as)}”)</span>` : ''}: ${esc(x.issue)}<div class="small">👉 ${esc(x.tip)}</div>${speakBtn(x.word, 'sm')}</li>`).join('')}</ul>` : ''}
    ${D.rhythm ? `<h4>Trọng âm, nối âm, ngữ điệu</h4><p class="small">${esc(D.rhythm)}</p>` : ''}
    ${D.fluency ? `<h4>Tốc độ & độ trôi chảy</h4><p class="small">${esc(D.fluency)}</p>` : ''}
    ${D.drill ? `<h4>Bài tập nhỏ</h4><p class="small">${esc(D.drill)}</p>` : ''}
    <p class="tiny muted">AI nhận xét dựa trên chữ mà máy nhận dạng được từ giọng bạn và các số đo tốc độ, ngừng nghỉ (AI không nghe trực tiếp bản ghi âm), nên hãy dùng như gợi ý.</p></div>`;
}
function shSummaryHTML() {
  const L = Sh.lesson, done = L.sentences.filter(s => s.best != null);
  const avg = done.length ? Math.round(done.reduce((a, s) => a + s.best, 0) / done.length) : 0;
  const weak = L.sentences.map((s, k) => ({ s, k })).filter(o => o.s.best == null || o.s.best < 70);
  return `<div class="sh-sum"><h3>${icon('trophy', 'sm')} Kết quả cả bài</h3>
    <p>Đã luyện <b>${done.length}/${L.sentences.length}</b> câu · điểm trung bình <b>${avg}</b></p>
    ${weak.length ? `<p class="small muted">Nên luyện lại: ${weak.map(o => `<button type="button" class="chip" data-sh="go" data-v="${o.k}">Câu ${o.k + 1}${o.s.best != null ? ` (${o.s.best})` : ''}</button>`).join('')}</p>` : '<p>Tất cả các câu đều đạt từ 70 điểm. Hãy thử bước 4 (không nhìn chữ) hoặc tăng tốc độ!</p>'}
    <div class="row"><button type="button" class="btn" data-sh="restart">${icon('repeat', 'sm')}Luyện lại từ đầu</button><span class="spacer"></span><button type="button" class="btn primary" data-sh="new">${icon('plus', 'sm')}Bài mới</button></div></div>`;
}
function shPaintSentence() { const el = $('#shSentence'); if (el && current === 'shadow') el.innerHTML = shSentenceHTML(); }
function shPaintCtl() { const el = $('#shCtl'); if (el && current === 'shadow') el.innerHTML = shCtlHTML(); }
function shPaintDots() { const el = $('#shDots'); if (el) el.innerHTML = shDotsHTML(); }
function shHighlight(charAt) {
  Sh.hl = charAt;
  const en = $('#shEn'); if (!en) return;
  let cur = null;
  for (const sp of en.querySelectorAll('.sw')) { if (+sp.dataset.at <= charAt) cur = sp; sp.classList.remove('hl'); }
  if (charAt >= 0 && cur) cur.classList.add('hl');
}
function shGo(k) {
  const L = Sh.lesson; if (!L) return;
  shStop(); Sh.idx = Math.max(0, Math.min(L.sentences.length - 1, k)); Sh.aiFb = null; Sh.peek = false;
  const p = $('#shPractice'); if (p) { p.innerHTML = shPracticeHTML(); shBindPractice(); }
}
function shBindPractice() {
  const vs = $('#shVoiceSel'); if (vs) vs.onchange = () => { Sh.voiceURI = vs.value; shSave(); TTS.voices.length && shSpeak('Hello! Let’s practise shadowing together.'); };
  const rt = $('#shRate'); if (rt) rt.oninput = () => { Sh.rate = +rt.value; $('#shRateV').textContent = $('#shRateS').textContent = Sh.rate.toFixed(2) + '×'; shSave(); };
  const st = $('.sh-set'); if (st) st.ontoggle = () => { Sh.setOpen = st.open; };
  const lp = $('#shLoop'); if (lp) lp.onchange = () => { Sh.loop = +lp.value; shSave(); };
}

/* ---------- Sự kiện ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-sh]'); if (!el || current !== 'shadow') return;
  const a = el.dataset.sh;
  switch (a) {
    case 'tab': Sh.tab = el.dataset.t; shSave(); renderShadow(); break;
    case 'src': Sh.src = el.value; shSave(); renderShadow(); break;
    case 'level': Sh.level = el.dataset.v; shSave(); $$('.sh-lv').forEach(b => b.classList.toggle('on', b.dataset.v === Sh.level)); break;
    case 'topic': Sh.topic = Sh.topic === el.dataset.t ? '' : el.dataset.t; { const i = $('#shTopic'); if (i) i.value = Sh.topic; } $$('.sh-topics .chip').forEach(c => c.classList.toggle('on', c.dataset.t === Sh.topic)); break;
    case 'start-basic': shStart(Sh.src === 'text' ? shFromText($('#shCustom')?.value ?? Sh.custom) : shFromExamples()); break;
    case 'start-ai': if (!Sh.busy) shGenAI(); break;
    case 'play': shPlay(); break;
    case 'play-all': shPlay(Sh.idx, { all: true }); break;
    case 'stop': shStop(); shPaintCtl(); shPaintSentence(); break;
    case 'rec-shadow': shRecord('shadow'); break;
    case 'rec-repeat': shRecord('repeat'); break;
    case 'stop-rec': Sh.rec?.finish(); break;
    case 'stage': Sh.stage = +el.dataset.v; Sh.peek = false; shSave(); $$('.sh-stages button').forEach(b => { const on = +b.dataset.v === Sh.stage; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); $('#shStageTip').textContent = SH_STAGES[Sh.stage - 1][1]; shPaintSentence(); break;
    case 'peek': Sh.peek = true; shPaintSentence(); break;
    case 'vi': Sh.showVi = true; shSave(); shPaintSentence(); break;
    case 'prev': shGo(Sh.idx - 1); break;
    case 'next': shGo(Sh.idx + 1); break;
    case 'go': shGo(+el.dataset.v); break;
    case 'play-me': { const u = shCur()?.last?.url; if (u) { shStop(); new Audio(u).play().catch(() => toast('Không phát được bản ghi', 'error')); } break; }
    case 'compare': {
      const s = shCur(), u = s?.last?.url; if (!u) break;
      shStop(); const tok = Sh.playTok;
      shSpeak(s.en, { voice: shVoice(s.speaker === 'B'), rate: s.last.rate, onWord: c => shHighlight(c) }).then(() => { shHighlight(-1); if (tok === Sh.playTok) setTimeout(() => new Audio(u).play().catch(() => {}), 400); });
      break;
    }
    case 'ai-check': shAiCheck(); break;
    case 'summary': { shStop(); const r = $('#shResult'); if (r) r.innerHTML = shSummaryHTML(); break; }
    case 'restart': Sh.lesson.sentences.forEach(s => { s.best = null; s.last = null; }); shGo(0); break;
    case 'new': shStop(); Sh.lesson = null; renderShadow(); window.scrollTo({ top: 0, behavior: 'smooth' }); break;
  }
});
// Rời trang → dừng đọc và thu âm
window.addEventListener('vn:route', e => { if (e.detail !== 'shadow') shStop(); });
