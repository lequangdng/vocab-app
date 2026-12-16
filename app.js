/* =========================================================
   VocabNote – Sổ từ vựng tiếng Anh
   Một ứng dụng web (PWA) chạy offline, đồng bộ Google Drive.
   ========================================================= */
'use strict';

const APP_VERSION = '1.25.1';
const CFG = window.VOCAB_CONFIG || {};

/* ---------------- Tiện ích ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DAY = 864e5;
const pad2 = n => String(n).padStart(2, '0');
const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const startOfDay = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const splitList = s => String(s || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
const normAns = s => String(s || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim();

function fmtDate(t) {
  if (!t) return '—';
  const d = new Date(t);
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}
function fmtAgo(t) {
  if (!t) return 'chưa bao giờ';
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'vừa xong';
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} ngày trước`;
  return fmtDate(t);
}
function fmtInterval(days) {
  if (days <= 0) return '10 phút';
  if (days === 1) return '1 ngày';
  if (days < 30) return `${days} ngày`;
  if (days < 365) return `${Math.round(days / 30)} tháng`;
  return `${(days / 365).toFixed(1)} năm`;
}
function fmtDue(w) {
  if (status(w) === 'new') return 'Chưa học';
  const d = w.srs.due - Date.now();
  if (d <= 0) return 'Đến hạn ôn';
  if (d < DAY) return 'Hôm nay';
  return `Sau ${Math.ceil(d / DAY)} ngày`;
}

/* ---------------- Icon (SVG nội tuyến) ---------------- */
const ICONS = {
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  cards: '<rect x="3" y="7" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15v3M12 10v8M17 6v12"/>',
  settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  vol: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  snail: '<path d="M2 18h13a6 6 0 1 0-6-6v2a3 3 0 1 0 3-3"/><path d="M15 18c2 0 4-1 5-3l1-6M18 9l1-4M21 9l1-4"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  cloud: '<path d="M17.5 19H7a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4.5 4.5 0 0 1-1.5 9z"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  dict: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  eraser: '<path d="m7 21-4-4L14 6l7 7-8 8H7z"/><path d="M22 21H7M9 10l7 7"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  upload: '<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
  flame: '<path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-6 6-6 10-1-1-2-2-2-4-2 2-1 5-1 6 0 4 3 7 7 7z"/>',
  quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M10 13h.01M14 13h.01M18 13h.01M8 17h8"/>',
  headphones: '<path d="M3 14v-2a9 9 0 0 1 18 0v2"/><path d="M21 16a2 2 0 0 1-2 2h-1v-6h1a2 2 0 0 1 2 2zM3 16a2 2 0 0 0 2 2h1v-6H5a2 2 0 0 0-2 2z"/>',
  ext: '<path d="M14 3h7v7M10 14 21 3M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  palette: '<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 0 0 0 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.4A5.6 5.6 0 0 0 22 10c0-4.4-4.5-8-10-8z"/>',
  db: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>',
  arrowDown: '<path d="M12 5v14M5 12l7 7 7-7"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/>',
  article: '<path d="M4 4h16v16H4z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  game: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10.5v4M5 12.5h4"/><circle cx="15.5" cy="11.5" r="1"/><circle cx="18" cy="14" r="1"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4.5"/><path d="M12 17.5h.01"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v4M8 21h8"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  play: '<path d="M7 4v16l13-8z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  compare: '<path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4"/>',
  expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  shrink: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
  excel: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>'
};
ICONS.pin = '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>';
const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

/* ---------------- Toast ---------------- */
function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  $('#toast').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; }, 2600);
  setTimeout(() => el.remove(), 3000);
}

/* =========================================================
   KHO DỮ LIỆU (lưu cục bộ + đồng bộ Drive)
   ========================================================= */
const DEFAULT_SETTINGS = {
  autoSync: true,
  accent: 'en-US', voiceURI: '', rate: 0.9, autoSpeak: true,
  theme: 'auto', sessionSize: 20, newPerSession: 10, dailyGoal: 20,
  studySource: 'due', direction: 'en-vi', modeOpts: {}
};

const Store = {
  data: null, settings: null,
  load() {
    try { this.data = JSON.parse(localStorage.getItem('vn.data')); } catch { this.data = null; }
    if (!this.data || !Array.isArray(this.data.words)) this.data = emptyData();
    this.data.deleted ||= {}; this.data.log ||= {};
    this.data.prefs = normPrefs(this.data.prefs);
    this.data.words = this.data.words.map(normalizeWord);
    try { this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('vn.settings') || '{}') }; }
    catch { this.settings = { ...DEFAULT_SETTINGS }; }
    // v1.9 lưu ghim trong trình duyệt (dùng chung 2 kiểu màn hình) → chuyển sang dữ liệu đồng bộ Drive
    if (Array.isArray(this.settings.pins)) {
      const old = this.settings.pins.filter(k => typeof k === 'string');
      if (old.length) for (const d of PIN_DEVS) if (!this.data.prefs.pins[d].at) this.data.prefs.pins[d] = { list: old, at: Date.now() };
      this.settings = Object.fromEntries(Object.entries(this.settings).filter(([k]) => k !== 'pins'));
      this.saveSettings(); this.persist();
    }
  },
  persist() { try { localStorage.setItem('vn.data', JSON.stringify(this.data)); } catch (e) { toast('Không lưu được dữ liệu: bộ nhớ trình duyệt đầy?', 'error'); } },
  save(sync = true) { this.persist(); updateBadges(); if (sync) Sync.schedule(); },
  saveSettings() { localStorage.setItem('vn.settings', JSON.stringify(this.settings)); },
  get words() { return this.data.words; },
  byId(id) { return this.data.words.find(w => w.id === id); },
  findByText(text, exceptId) { const t = normAns(text); return this.data.words.find(w => w.id !== exceptId && normAns(w.word) === t); },
  upsert(w, sync = true) {
    w.updatedAt = Date.now();
    const i = this.data.words.findIndex(x => x.id === w.id);
    if (i < 0) { this.data.words.unshift(w); this.logDay('added'); } else this.data.words[i] = w;
    this.save(sync);
  },
  remove(id) {
    this.data.words = this.data.words.filter(w => w.id !== id);
    this.data.deleted[id] = Date.now();
    this.save(true);
  },
  logDay(field, n = 1) {
    const k = dayKey();
    const d = (this.data.log[k] ||= { reviews: 0, correct: 0, added: 0, writes: 0 });
    d[field] = (d[field] || 0) + n;
  }
};
function emptyData() { return { version: 1, words: [], deleted: {}, log: {}, prefs: normPrefs() }; }
/* Tuỳ chọn được đồng bộ qua Google Drive (nằm trong vocab-data.json).
   pins.desktop: tính năng ghim ở menu trái (máy tính) · pins.mobile: ghim ở thanh dưới (điện thoại)
   Mỗi danh sách có mốc thời gian "at": khi gộp, danh sách sửa sau cùng được giữ. */
const PIN_DEVS = ['desktop', 'mobile'];
function normPrefs(p) {
  const one = x => ({ list: [...new Set((Array.isArray(x?.list) ? x.list : []).filter(k => typeof k === 'string' && /^[\w-]{1,24}$/.test(k)))].slice(0, 30), at: +x?.at || 0 });
  return { pins: Object.fromEntries(PIN_DEVS.map(d => [d, one(p?.pins?.[d])])) };
}
function mergePrefs(a, b) {
  const A = normPrefs(a), B = normPrefs(b);
  return { pins: Object.fromEntries(PIN_DEVS.map(d => [d, B.pins[d].at > A.pins[d].at ? B.pins[d] : A.pins[d]])) };
}

const ORIGIN_MAX = 10000; // độ dài tối đa của đoạn văn nguồn gốc
function blankWord() {
  const now = Date.now();
  return {
    id: uid(), word: '', ipa: '', pos: '', level: '', meaning: '', colloc: '', family: '', notes: '', synonyms: '', antonyms: '', related: '', origin: '', originUrl: '',
    examples: [], tags: '', starred: false, learned: false, createdAt: now, updatedAt: now,
    srs: { ease: 2.5, interval: 0, reps: 0, lapses: 0, due: 0 },
    stats: { reviews: 0, correct: 0, wrong: 0, writes: 0, lastStudied: 0 }
  };
}
function normalizeWord(w) {
  const b = blankWord();
  const out = { ...b, ...w };
  out.srs = { ...b.srs, ...(w.srs || {}) };
  out.stats = { ...b.stats, ...(w.stats || {}) };
  out.examples = Array.isArray(w.examples) ? w.examples.map(e => typeof e === 'string' ? { en: e, vi: '', gr: '' } : { en: e.en || '', vi: e.vi || '', gr: e.gr || '' }).filter(e => e.en) : [];
  for (const k of ['word', 'ipa', 'pos', 'level', 'meaning', 'colloc', 'family', 'notes', 'synonyms', 'antonyms', 'related', 'origin', 'originUrl', 'tags']) out[k] = String(out[k] ?? '');
  out.origin = out.origin.slice(0, ORIGIN_MAX);
  if (!LEVELS.includes(out.level)) out.level = '';
  // Hình minh hoạ cho từng nghĩa (Học qua hình ảnh): chỉ giữ link https hoặc ảnh nhỏ dạng data:image
  out.pics = (Array.isArray(w.pics) ? w.pics : []).filter(p => p && typeof p === 'object' && /^(https:\/\/|data:image\/)/i.test(String(p.url || '')) && String(p.url).length < 400000)
    .slice(0, 20).map(p => { const o = { sense: String(p.sense ?? ''), i: Number.isInteger(+p.i) ? +p.i : 0, url: String(p.url) };
      for (const k of ['thumb', 'title', 'by', 'lic', 'link', 'src']) if (p[k]) o[k] = String(p[k]).slice(0, 600);
      if (o.thumb && !/^https:\/\//i.test(o.thumb)) delete o.thumb;
      if (o.link && !/^https?:\/\//i.test(o.link)) delete o.link;
      return o; });
  if (!out.id) out.id = uid();
  out.updatedAt = +out.updatedAt || Date.now();
  out.createdAt = +out.createdAt || out.updatedAt;
  return out;
}

function status(w) {
  if (w.learned || w.srs.interval >= 21) return 'mastered';
  if (!w.stats.reviews) return 'new';
  return 'learning';
}
const isDue = w => !w.learned && w.stats.reviews > 0 && w.srs.due <= Date.now();
const STATUS_LABEL = { new: 'Mới', learning: 'Đang học', mastered: 'Đã thuộc' };
const POS = [
  ['', '— Chọn —'], ['noun', 'Danh từ (n)'], ['verb', 'Động từ (v)'], ['adjective', 'Tính từ (adj)'], ['adverb', 'Trạng từ (adv)'],
  ['pronoun', 'Đại từ (pron)'], ['preposition', 'Giới từ (prep)'], ['conjunction', 'Liên từ (conj)'], ['interjection', 'Thán từ (interj)'],
  ['phrasal verb', 'Cụm động từ (phr v)'], ['idiom', 'Thành ngữ (idiom)'], ['phrase', 'Cụm từ (phrase)'], ['collocation', 'Kết hợp từ (collocation)']
];
// Cấp độ CEFR (khung tham chiếu châu Âu) – giúp chọn từ cần học trước
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const LEVEL_NOTE = { A1: 'Mới bắt đầu', A2: 'Sơ cấp', B1: 'Trung cấp', B2: 'Trung cao cấp', C1: 'Cao cấp', C2: 'Thành thạo' };
const levelTag = l => l ? `<span class="lvl lvl-${esc(l[0].toLowerCase())}" title="Cấp độ ${esc(l)} – ${esc(LEVEL_NOTE[l] || '')}">${esc(l)}</span>` : '';
const POS_SHORT = { noun: 'n', verb: 'v', adjective: 'adj', adverb: 'adv', pronoun: 'pron', preposition: 'prep', conjunction: 'conj', interjection: 'interj', 'phrasal verb': 'phr v', idiom: 'idiom', phrase: 'phrase', collocation: 'colloc' };
const posTag = p => p ? `<span class="pos">${esc(POS_SHORT[p] || p)}</span>` : '';
const allTags = () => [...new Set(Store.words.flatMap(w => splitList(w.tags)))].sort((a, b) => a.localeCompare(b));

/* ---------- Gộp dữ liệu giữa các thiết bị ---------- */
function mergeData(a, b) {
  const deleted = { ...(a.deleted || {}) };
  for (const [k, v] of Object.entries(b.deleted || {})) deleted[k] = Math.max(deleted[k] || 0, v);
  const map = new Map();
  for (const w of [...(a.words || []), ...(b.words || [])]) {
    const e = map.get(w.id);
    if (!e || (w.updatedAt || 0) > (e.updatedAt || 0)) map.set(w.id, w);
  }
  const words = [...map.values()].filter(w => !(deleted[w.id] && deleted[w.id] >= (w.updatedAt || 0))).map(normalizeWord)
    .sort((x, y) => y.createdAt - x.createdAt);
  const log = {};
  for (const src of [a.log || {}, b.log || {}]) for (const [d, v] of Object.entries(src)) {
    const t = (log[d] ||= {});
    for (const [f, n] of Object.entries(v)) t[f] = Math.max(t[f] || 0, n || 0);
  }
  // bỏ các dấu xoá quá 180 ngày
  const cutoff = Date.now() - 180 * DAY;
  for (const k of Object.keys(deleted)) if (deleted[k] < cutoff) delete deleted[k];
  return { version: 1, words, deleted, log, prefs: mergePrefs(a.prefs, b.prefs) };
}
function signature(d) {
  return d.words.map(w => w.id + ':' + w.updatedAt).sort().join('|') + '#' +
    Object.keys(d.deleted || {}).sort().join(',') + '#' + JSON.stringify(Object.entries(d.log || {}).sort()) + '#' + JSON.stringify(normPrefs(d.prefs));
}

/* =========================================================
   ĐỌC (Text-to-Speech) & TỪ ĐIỂN
   ========================================================= */
const TTS = {
  voices: [],
  supported: 'speechSynthesis' in window,
  init() {
    if (!this.supported) return;
    const load = () => {
      this.voices = speechSynthesis.getVoices().filter(v => /^en([-_]|$)/i.test(v.lang));
      if (current === 'settings') fillVoiceSelect();
    };
    load();
    speechSynthesis.addEventListener?.('voiceschanged', load);
  },
  pick() {
    const s = Store.settings;
    return this.voices.find(v => v.voiceURI === s.voiceURI)
      || this.voices.find(v => v.lang.replace('_', '-').toLowerCase().startsWith(s.accent.toLowerCase()) && /google|natural|enhanced|premium|samantha|daniel/i.test(v.name))
      || this.voices.find(v => v.lang.replace('_', '-').toLowerCase().startsWith(s.accent.toLowerCase()))
      || this.voices[0];
  },
  speak(text, rate) {
    text = String(text || '').trim();
    if (!text) return;
    if (!this.supported) { toast('Trình duyệt này không hỗ trợ đọc văn bản', 'error'); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = this.pick();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = Store.settings.accent;
    u.rate = rate || Store.settings.rate;
    speechSynthesis.speak(u);
    return u;
  }
};
const speakBtn = (text, cls = '', title = 'Nghe phát âm') => text ? `<button type="button" class="icon-btn speak ${cls}" data-speak="${esc(text)}" title="${title}" aria-label="${title}">${icon('vol')}</button>` : '';
const slowBtn = text => text ? `<button type="button" class="icon-btn speak slow" data-speak="${esc(text)}" data-rate="0.55" title="Đọc chậm" aria-label="Đọc chậm">0.5×</button>` : '';

async function lookupWord(word) {
  const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word.trim().toLowerCase()));
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('Từ điển lỗi ' + r.status);
  const j = await r.json();
  const out = { word: j[0]?.word || word, ipa: '', audio: '', meanings: [], synonyms: new Set(), antonyms: new Set() };
  for (const e of j) {
    if (!out.ipa) out.ipa = e.phonetic || (e.phonetics || []).find(p => p.text)?.text || '';
    const ph = e.phonetics || [];
    const pref = Store.settings.accent === 'en-GB' ? /-uk\.mp3$/ : /-us\.mp3$/;
    out.audio ||= (ph.find(p => p.audio && pref.test(p.audio)) || ph.find(p => p.audio))?.audio || '';
    for (const m of e.meanings || []) {
      out.meanings.push({ pos: m.partOfSpeech, defs: (m.definitions || []).slice(0, 4).map(d => ({ def: d.definition, ex: d.example || '' })) });
      (m.synonyms || []).forEach(s => out.synonyms.add(s));
      (m.antonyms || []).forEach(s => out.antonyms.add(s));
      (m.definitions || []).forEach(d => { (d.synonyms || []).forEach(s => out.synonyms.add(s)); (d.antonyms || []).forEach(s => out.antonyms.add(s)); });
    }
  }
  out.synonyms = [...out.synonyms].slice(0, 12);
  out.antonyms = [...out.antonyms].slice(0, 8);
  return out;
}
function dictLinks(w) {
  const q = encodeURIComponent(w.trim());
  return `<div class="dict-links">
    <a href="https://dictionary.cambridge.org/dictionary/english-vietnamese/${q}" target="_blank" rel="noopener">${icon('ext', 'sm')}Cambridge Anh–Việt</a>
    <a href="https://www.oxfordlearnersdictionaries.com/search/english/?q=${q}" target="_blank" rel="noopener">${icon('ext', 'sm')}Oxford</a>
    <a href="https://translate.google.com/?sl=en&tl=vi&text=${q}" target="_blank" rel="noopener">${icon('ext', 'sm')}Google Dịch</a>
    <a href="https://youglish.com/pronounce/${q}/english" target="_blank" rel="noopener">${icon('ext', 'sm')}YouGlish</a>
  </div>`;
}

/* ---------- Tra từ điển: nguồn mở + AI ----------
   Máy chủ (server/dict.js, đường dẫn /api/dict) lấy dữ liệu từ:
   - Wiktionary tiếng Việt (CC BY-SA): phiên âm, nghĩa tiếng Việt theo từ loại, ví dụ có dịch, thành ngữ;
   - Free Dictionary API (dữ liệu Wiktionary tiếng Anh, CC BY-SA): phiên âm, âm đọc, định nghĩa Anh–Anh, đồng/trái nghĩa;
   - AI (Claude) soạn thêm nghĩa tiếng Việt, ví dụ có dịch, ghi chú, cụm từ – cho người được quản trị viên cho dùng AI.
   Kết quả lưu ở máy chủ và dùng chung, nên mỗi từ chỉ tốn tiền AI một lần. Cambridge, Oxford, Google Dịch, YouGlish là liên kết để tự đối chiếu. */
const DICT_SRC = {
  wikt: { name: 'Wiktionary', url: w => 'https://vi.wiktionary.org/wiki/' + encodeURIComponent(w.trim().replace(/\s+/g, '_')) },
  fdict: { name: 'Free Dictionary', url: w => 'https://en.wiktionary.org/wiki/' + encodeURIComponent(w.trim().replace(/\s+/g, '_')) },
  ai: { name: 'AI', url: () => '' }
};
const DICT_ORDER = ['wikt', 'fdict', 'ai'];
const DICT_CREDIT = `Nguồn: <a href="https://vi.wiktionary.org" target="_blank" rel="noopener">Wiktionary tiếng Việt</a> và <a href="https://dictionaryapi.dev" target="_blank" rel="noopener">Free Dictionary API</a>
  (<a href="https://creativecommons.org/licenses/by-sa/4.0/deed.vi" target="_blank" rel="noopener">CC BY-SA 4.0</a>); mục <b>AI</b> do Claude soạn – hãy kiểm tra lại.`;
const posLabelVi = k => (POS.find(p => p[0] === k)?.[1] || '').replace(/\s*\(.*\)$/, '') || 'Nghĩa khác';
const deAccent = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const viKey = s => deAccent(String(s).toLowerCase()).replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9;,\s]/g, ' ').replace(/\s+/g, ' ').trim();
const viChunks = s => new Set(viKey(s).split(/[;,]/).map(x => x.trim()).filter(Boolean));
const upFirst = s => s ? s[0].toUpperCase() + s.slice(1) : s;
/* Mức giống nhau của hai nghĩa (0–1): so từng ý (tách bởi ; ,) đã bỏ dấu; nếu ít ý trùng thì so theo từng chữ */
function senseScore(a, b) {
  const A = viChunks(a), B = viChunks(b);
  if (!A.size || !B.size) return 0;
  let n = 0; for (const x of A) if (B.has(x)) n++;
  const s1 = n / Math.min(A.size, B.size);
  const ta = new Set(viKey(a).split(/[\s;,]+/)), tb = new Set(viKey(b).split(/[\s;,]+/));
  let m = 0; for (const x of ta) if (tb.has(x)) m++;
  const s2 = m / (ta.size + tb.size - m);
  return Math.max(s1, s2 >= 0.6 ? s2 : s2 * 0.8);
}
const emptySrc = (src, word) => ({ src, ok: true, found: false, url: DICT_SRC[src].url(word), word, ipa: '', audio: '', summary: '', level: '',
  senses: [], phrases: [], notes: [], synonyms: [], antonyms: [], defsEn: [], colloc: [], family: [] });
const fixSrc = (r, word) => ({ ...emptySrc(r.src, word), ...r, url: DICT_SRC[r.src]?.url(word) || '' });
// Dữ liệu mở (+ phần AI nếu từ này đã có người tra). Trả về null nếu trang không chạy trên server của ứng dụng.
async function dictFetch(word, ms = 12000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(new URL('api/dict?q=' + encodeURIComponent(word), location.href), { signal: ctl.signal, cache: 'no-store' });
    if (!(r.headers.get('content-type') || '').includes('json')) return null;
    const j = await r.json();
    if (!r.ok) return { error: j.message || 'Lỗi ' + r.status, sources: [] };
    return { ...j, sources: (j.sources || []).filter(x => DICT_SRC[x.src]).map(x => fixSrc(x, word)) };
  } catch { return null; } finally { clearTimeout(t); }
}
async function dictAiFetch(word) {
  try {
    const r = await fetch(new URL('api/dict/ai', location.href), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: word }) });
    const j = await r.json().catch(() => ({}));
    return r.ok && j.source ? { source: fixSrc(j.source, word), left: j.left } : { error: j.message || 'AI chưa soạn được mục từ (lỗi ' + r.status + ').' };
  } catch { return { error: 'Không kết nối được máy chủ để AI soạn mục từ.' }; }
}

/* Gộp kết quả các nguồn thành một mục từ — khách quan, không ưu tiên cố định trang nào:
   - Thứ tự luân phiên các trang thay đổi theo từng từ tra (rotOrder), nên không trang nào luôn đứng đầu.
   - Mục có nhiều trang xác nhận xếp trước; các mục có cùng số nguồn được xếp xen kẽ từng trang (V1, N1, T1, V2, N2…).
   - Câu chữ của một nghĩa gộp lấy theo cách ghi "trung tâm" nhất (giống các cách ghi khác nhiều nhất), không mặc định theo trang nào.
   - Phiên âm, từ loại, đồng nghĩa: chọn theo đa số; hoà thì theo thứ tự luân phiên. */
function rotOrder(word, srcs) {
  let h = 0; for (const ch of word.toLowerCase()) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  const r = h % srcs.length;
  return [...srcs.slice(r), ...srcs.slice(0, r)];
}
function mergeDict(word, results) {
  const got = results.filter(r => r.found);
  const ord = rotOrder(word, got.map(r => r.src));
  const pos = src => ord.indexOf(src);
  const rr = (src, rank) => rank * 3 + pos(src);            // khoá xếp xen kẽ: hạng trong trang × 3 + vị trí luân phiên
  const M = { word: word.trim(), sources: results, order: ord, ipa: '', summary: '',
    senses: [], phrases: [], notes: [], synonyms: [], antonyms: [], defsEn: [], colloc: [], contrib: {} };
  // Phiên âm: đa số; hoà thì theo thứ tự luân phiên (chuẩn hoá ' → ˈ, ʤ → dʒ, ɹ → r trước khi so)
  const ipaStd = s => s.trim().replace(/^[/[]|[/\]]$/g, '').trim().replace(/'/g, 'ˈ').replace(/ʤ/g, 'dʒ').replace(/ʧ/g, 'tʃ').replace(/ɹ/g, 'r');
  const votes = new Map();
  for (const r of got) if (r.ipa) {
    const t = ipaStd(r.ipa), k = t.replace(/\s/g, '');
    const v = votes.get(k) || { n: 0, text: '/' + t + '/', p: pos(r.src), srcs: [] }; v.n++; v.p = Math.min(v.p, pos(r.src)); v.srcs.push(r.src); votes.set(k, v);
  }
  const ipaBest = [...votes.values()].sort((a, b) => b.n - a.n || a.p - b.p)[0];
  M.ipa = ipaBest?.text || ''; M.ipaSrcs = ipaBest?.srcs || [];
  // Nghĩa: nhóm theo từ loại, ghép nghĩa trùng giữa các trang
  const groups = new Map();
  for (const r of got) {
    let rank = 0;
    for (const s of r.senses) {
      const p = s.pos || '';
      if (!groups.has(p)) groups.set(p, { pos: p, items: [] });
      const g = groups.get(p);
      for (const it of s.items) {
        const full = it.main + (it.alt ? '; ' + it.alt : '');
        const key = rr(r.src, rank++);
        const exs = it.examples.map((e, i) => ({ ...e, src: r.src, k: rr(r.src, i) }));
        let best = null, bestS = 0;
        for (const x of g.items) { if (x.srcs.has(r.src)) continue; const sc = Math.max(...x.variants.map(v => senseScore(v.full, full))); if (sc > bestS) { bestS = sc; best = x; } }
        if (best && bestS >= 0.5) {
          best.srcs.add(r.src); best.variants.push({ src: r.src, full, main: it.main, alt: it.alt }); best.key = Math.min(best.key, key);
          if (it.expl) best.expls.push({ src: r.src, text: it.expl });
          for (const e of exs) if (!best.examples.some(x => viKey(x.en) === viKey(e.en))) best.examples.push(e);
        } else g.items.push({ srcs: new Set([r.src]), variants: [{ src: r.src, full, main: it.main, alt: it.alt }], expls: it.expl ? [{ src: r.src, text: it.expl }] : [], examples: exs, key });
      }
    }
  }
  for (const g of groups.values()) {
    for (const it of g.items) {
      // cách ghi đại diện: giống các cách ghi còn lại nhiều nhất; hoà thì theo thứ tự luân phiên
      const sc = it.variants.map(v => ({ v, s: it.variants.reduce((n, o) => n + (o === v ? 0 : senseScore(v.full, o.full)), 0) }));
      sc.sort((a, b) => b.s - a.s || pos(a.v.src) - pos(b.v.src));
      const rep = sc[0].v;
      it.main = upFirst(rep.main); it.alt = rep.alt; it.textSrc = rep.src;
      it.expls.sort((a, b) => pos(a.src) - pos(b.src)); it.expl = it.expls[0]?.text || ''; it.explSrc = it.expls[0]?.src || '';
      it.examples.sort((a, b) => (b.vi ? 1 : 0) - (a.vi ? 1 : 0) || a.k - b.k);
      // ví dụ hiển thị lấy từ các trang khác nhau trước
      const seen = new Set(), first = [], rest = [];
      for (const e of it.examples) (seen.has(e.src) ? rest : (seen.add(e.src), first)).push(e);
      it.examples = [...first, ...rest];
    }
    g.items.sort((a, b) => b.srcs.size - a.srcs.size || a.key - b.key);
    g.score = Math.max(...g.items.map(i => i.srcs.size)) * 1000 + g.items.reduce((n, i) => n + i.srcs.size, 0) * 10 - Math.min(...g.items.map(i => i.key)) / 100;
  }
  M.senses = [...groups.values()].sort((a, b) => b.score - a.score).map(g => ({ pos: g.pos, posVi: posLabelVi(g.pos), items: g.items }));
  // Đồng nghĩa / trái nghĩa: nhiều trang nêu xếp trước, còn lại xen kẽ giữa các trang
  const rank = field => {
    const c = new Map();
    for (const r of got) r[field].forEach((w, i) => { const k = w.toLowerCase(); const v = c.get(k) || { w, n: 0, k: rr(r.src, i), srcs: [] }; v.n++; v.k = Math.min(v.k, rr(r.src, i)); v.srcs.push(r.src); c.set(k, v); });
    return [...c.values()].sort((a, b) => b.n - a.n || a.k - b.k);
  };
  M.synonyms = rank('synonyms').slice(0, 12).map(v => v.w);
  M.antonyms = rank('antonyms').slice(0, 8).map(v => v.w);
  // Cụm từ, định nghĩa tiếng Anh, kết hợp từ, lưu ý: xen kẽ giữa các trang, ghi rõ nguồn
  const interleave = (field, max) => {
    const all = got.flatMap(r => r[field].map((x, i) => ({ ...(typeof x === 'string' ? { text: x } : x), src: r.src, k: rr(r.src, i) })));
    return all.sort((a, b) => a.k - b.k).slice(0, max);
  };
  const ph = new Map();
  for (const p of interleave('phrases', 50)) { const k = viKey(p.text).replace(/^to /, ''); if (!ph.has(k)) ph.set(k, p); }
  M.phrases = [...ph.values()].slice(0, 8);
  M.notes = interleave('notes', 6);
  M.defsEn = interleave('defsEn', 4);
  M.colloc = interleave('colloc', 5);
  M.summary = got.map(r => r.summary).find(Boolean) || '';
  M.found = !!(M.senses.length || M.summary || M.defsEn.length);
  return M;
}
function mergeAll(word, sources) {
  const M = mergeDict(word, sources);
  // Phiên âm: khi các nguồn ghi khác nhau (không có đa số), ưu tiên AI (Anh–Mỹ chuẩn) rồi tới Wiktionary
  const pick = ['ai', 'wikt', 'fdict'].map(s => sources.find(r => r.src === s && r.found && r.ipa)).find(Boolean);
  if (pick && (M.ipaSrcs?.length || 0) < 2) { M.ipa = '/' + pick.ipa.replace(/^[/[]|[/\]]$/g, '') + '/'; M.ipaSrcs = [pick.src]; }
  M.audio = sources.find(r => r.audio)?.audio || '';
  // Cấp độ CEFR và họ từ: hiện chỉ AI cung cấp
  const ai = sources.find(r => r.src === 'ai' && r.found);
  M.level = LEVELS.includes(ai?.level) ? ai.level : '';
  M.family = (ai?.family || []).filter(f => f && f.word).map(f => ({ ...f, src: 'ai' }));
  return M;
}

/* ---------- Gợi ý phân tích ngữ pháp cho câu ví dụ ----------
   Phân tích dựa trên quy tắc đơn giản (vị trí, dạng từ, từ đứng trước/sau).
   Kết quả là bản nháp để người học đọc lại và chỉnh sửa. */
const G_BE = ['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', "'m", "'re", "'s", "isn't", "aren't", "wasn't", "weren't"];
const G_LINK = ['become', 'becomes', 'became', 'seem', 'seems', 'seemed', 'look', 'looks', 'looked', 'feel', 'feels', 'felt', 'remain', 'remains', 'remained',
  'stay', 'stays', 'stayed', 'get', 'gets', 'got', 'sound', 'sounds', 'sounded', 'appear', 'appears', 'appeared', 'prove', 'proves', 'proved', 'grow', 'grows', 'grew', 'keep', 'keeps', 'kept', 'turn', 'turns', 'turned'];
const G_MODAL = ['can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must', "'ll", "'d", "can't", "cannot", "won't", "wouldn't", "shouldn't", "couldn't", "mustn't"];
const G_HAVE = ['have', 'has', 'had', "'ve", "haven't", "hasn't", "hadn't"];
const G_DO = ['do', 'does', 'did', "don't", "doesn't", "didn't"];
const G_DET = ['a', 'an', 'the', 'this', 'that', 'these', 'those', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'some', 'any', 'no', 'every', 'each', 'much', 'many', 'another', 'such'];
const G_PREP = ['in', 'on', 'at', 'of', 'for', 'to', 'with', 'about', 'by', 'from', 'into', 'onto', 'without', 'before', 'after', 'against', 'toward', 'towards',
  'through', 'over', 'under', 'between', 'among', 'despite', 'during', 'like', 'upon', 'within', 'across', 'behind', 'around', 'off', 'out', 'up', 'down', 'than'];
const G_ADV = ['very', 'so', 'too', 'quite', 'really', 'extremely', 'highly', 'incredibly', 'remarkably', 'often', 'always', 'never', 'usually', 'sometimes',
  'still', 'also', 'not', 'just', 'pretty', 'rather', 'fairly', 'especially', 'truly', 'surprisingly', 'already', 'even', 'only'];
const G_IRREG = { go: 'went gone', take: 'took taken', give: 'gave given', get: 'got gotten', make: 'made made', come: 'came come', run: 'ran run', see: 'saw seen',
  do: 'did done', have: 'had had', know: 'knew known', think: 'thought thought', bring: 'brought brought', buy: 'bought bought', find: 'found found', keep: 'kept kept',
  leave: 'left left', tell: 'told told', say: 'said said', put: 'put put', set: 'set set', break: 'broke broken', speak: 'spoke spoken', write: 'wrote written',
  begin: 'began begun', choose: 'chose chosen', fall: 'fell fallen', grow: 'grew grown', hold: 'held held', lose: 'lost lost', meet: 'met met', pay: 'paid paid',
  stand: 'stood stood', understand: 'understood understood', win: 'won won', wear: 'wore worn', drive: 'drove driven', eat: 'ate eaten', forget: 'forgot forgotten',
  feel: 'felt felt', become: 'became become', show: 'showed shown', send: 'sent sent', spend: 'spent spent', build: 'built built', catch: 'caught caught',
  teach: 'taught taught', fight: 'fought fought', seek: 'sought sought', sell: 'sold sold', sit: 'sat sat', lead: 'led led', read: 'read read', let: 'let let',
  cut: 'cut cut', hit: 'hit hit', rise: 'rose risen', bear: 'bore borne', draw: 'drew drawn', fly: 'flew flown', hide: 'hid hidden', ride: 'rode ridden',
  shake: 'shook shaken', steal: 'stole stolen', swim: 'swam swum', throw: 'threw thrown', wake: 'woke woken', overcome: 'overcame overcome', undertake: 'undertook undertaken' };
function gForms(b) {
  const f = { [b]: 'base' };
  const add = (x, t) => { if (!(x in f)) f[x] = t; };
  const dbl = /[^aeiou][aeiou][bdgklmnprt]$/.test(b) && b.length <= 6;
  if (/(s|x|z|ch|sh|o)$/.test(b)) add(b + 'es', 's'); else if (/[^aeiou]y$/.test(b)) add(b.slice(0, -1) + 'ies', 's'); else add(b + 's', 's');
  if (/e$/.test(b)) add(b + 'd', 'ed'); else if (/[^aeiou]y$/.test(b)) add(b.slice(0, -1) + 'ied', 'ed'); else { add(b + 'ed', 'ed'); if (dbl) add(b + b.slice(-1) + 'ed', 'ed'); }
  if (/ie$/.test(b)) add(b.slice(0, -2) + 'ying', 'ing'); else if (/[^e]e$/.test(b) && b !== 'be') add(b.slice(0, -1) + 'ing', 'ing'); else { add(b + 'ing', 'ing'); if (dbl) add(b + b.slice(-1) + 'ing', 'ing'); }
  const irr = G_IRREG[b];
  if (irr) { const [v2, v3] = irr.split(' '); add(v2, v2 === v3 ? 'v23' : 'v2'); add(v3, v2 === v3 ? 'v23' : 'v3'); }
  if (/[^aeiou]y$/.test(b)) { add(b.slice(0, -1) + 'ier', 'er'); add(b.slice(0, -1) + 'iest', 'est'); }
  else if (/e$/.test(b)) { add(b + 'r', 'er'); add(b + 'st', 'est'); }
  else { add(b + 'er', 'er'); add(b + 'est', 'est'); }
  add(b + "'s", 'poss');
  return f;
}
function analyzeGrammar(word, pos, sentence) {
  const W = word.toLowerCase().replace(/[’]/g, "'").split(/\s+/).filter(Boolean);
  const toks = (sentence.replace(/[’]/g, "'").match(/[A-Za-z]+(?:'[A-Za-z]+)?|[.,!?;:]/g) || []);
  const low = toks.map(t => t.toLowerCase());
  const lines = [];
  const quote = s => `“${s}”`;
  const isPlace = t => ['something', 'sth', 'somebody', 'someone', 'sb', "one's", 'oneself', 'smth'].includes(t);
  // Tìm vị trí từ/cụm từ trong câu
  const forms = gForms(W[0]);
  let at = -1, form = '', end = -1, fills = [];
  for (let i = 0; i < low.length && at < 0; i++) {
    if (!(low[i] in forms)) continue;
    let j = i + 1, ok = true, pend = null;
    const fl = [];
    for (const w of W.slice(1)) {
      if (isPlace(w)) { pend = w; continue; }
      const k = low.slice(j, j + 5).indexOf(w);
      if (k < 0) { ok = false; break; }
      if (k > 0) fl.push([pend, toks.slice(j, j + k).join(' ')]);
      pend = null; j = j + k + 1;
    }
    if (ok && pend) { // chỗ trống ở cuối cụm (vd: give up something)
      const STOP = ['last', 'next', 'yesterday', 'today', 'tomorrow', 'ago', 'now', 'then', 'because', 'when', 'and', 'but', 'or', 'if', 'every', 'again', 'already', ...G_PREP];
      let n = 0;
      while (n < 4 && j + n < low.length && !/^[.,!?;:]$/.test(low[j + n]) && !(n > 0 && STOP.includes(low[j + n]))) { n++; if (!G_DET.includes(low[j + n - 1])) break; }
      if (n > 0) { fl.push([pend, toks.slice(j, j + n).join(' ')]); j += n; }
    }
    if (ok) { at = i; form = forms[low[i]]; end = j - 1; fills = fl; }
  }
  if (at < 0) return `• Không thấy ${quote(word)} (hoặc dạng biến đổi của nó) trong câu. Hãy kiểm tra lại câu ví dụ.`;
  const used = toks.slice(at, Math.max(end, at) + 1).join(' ');
  const prev = low[at - 1] || '', prev2 = low[at - 2] || '';
  const next = low[end + 1] || '', nextRaw = toks[end + 1] || '';
  const isWord = t => /^[a-z']+$/.test(t);
  const before = [prev, prev2];
  const anyBefore = list => before.some(t => list.includes(t));
  const multi = W.length > 1;
  let p = pos || (multi ? 'phrase' : '');
  if (!p) {
    if (['ing', 'ed', 'v2', 'v3', 'v23'].includes(form) || G_MODAL.includes(prev) || prev === 'to' || G_DO.includes(prev)) p = 'verb';
    else if (G_DET.includes(prev)) p = 'noun';
    else if (G_BE.includes(prev) || G_LINK.includes(prev)) p = 'adjective';
  }
  const formName = { base: 'nguyên dạng', s: 'thêm -s/-es', ed: 'thêm -ed', ing: 'thêm -ing', v2: 'quá khứ (V2, bất quy tắc)', v3: 'quá khứ phân từ (V3, bất quy tắc)',
    v23: 'V2/V3 (bất quy tắc)', er: 'so sánh hơn (-er)', est: 'so sánh nhất (-est)', poss: 'sở hữu cách (\'s)' }[form] || form;
  lines.push(`• Dạng dùng trong câu: ${quote(used)}${form !== 'base' ? ` (${formName})` : ' (nguyên dạng)'}.`);
  const verbish = p === 'verb' || p === 'phrasal verb' || (multi && ['idiom', 'phrase', 'collocation'].includes(p) && W[0] in G_IRREG_OR_VERB());
  if (verbish) {
    const lbl = p === 'phrasal verb' ? 'Cụm động từ' : multi ? 'Cụm từ (bắt đầu bằng động từ)' : 'Động từ';
    fills.forEach(([ph, t]) => lines.push(ph ? `• Phần ${quote(ph)} của cụm được thay bằng ${quote(t)} (tân ngữ).` : `• ${lbl} tách được: ${quote(t)} chen giữa các thành phần.`));
    const irrV3 = (G_IRREG[W[0]] || '').split(' ')[1];
    if (form === 'base' && irrV3 === W[0] && (anyBefore(G_HAVE) || anyBefore(G_BE))) form = 'v3';
    if (form === 'ing') {
      if (anyBefore(G_BE)) lines.push(`• ${lbl} ở thì tiếp diễn: be (${prev}) + V-ing.`);
      else if (G_PREP.includes(prev)) lines.push(`• Sau giới từ ${quote(prev)} → dùng V-ing (danh động từ).`);
      else if (at === 0 || /^[.,!?;:]$/.test(prev)) lines.push(`• V-ing đứng đầu câu/mệnh đề → danh động từ làm chủ ngữ, hoặc mệnh đề phân từ.`);
      else lines.push(`• V-ing: danh động từ (sau một số động từ như enjoy, avoid, keep…) hoặc phân từ hiện tại.`);
    } else if (['ed', 'v3', 'v23', 'v2'].includes(form)) {
      if (anyBefore(G_HAVE)) lines.push(`• Thì hoàn thành: ${before.find(t => G_HAVE.includes(t))} + V3 (quá khứ phân từ).`);
      else if (anyBefore(G_BE) && form !== 'v2') lines.push(`• Câu bị động: be (${before.find(t => G_BE.includes(t))}) + V3${next === 'by' ? ', tác nhân đứng sau “by”' : ''}.`);
      else if (G_MODAL.includes(prev)) lines.push(`• Sau động từ khuyết thiếu cần V nguyên mẫu; kiểm tra lại dạng ${quote(toks[at])}.`);
      else lines.push(`• Thì quá khứ đơn (V2/V-ed): hành động đã xảy ra và kết thúc trong quá khứ.`);
    } else if (form === 's') {
      lines.push(`• Thì hiện tại đơn, chủ ngữ ngôi thứ 3 số ít → động từ thêm -s/-es.`);
    } else if (form === 'base') {
      if (prev === 'to') lines.push(`• To + V nguyên mẫu (to-infinitive)${G_PREP.includes(prev2) ? '' : ': chỉ mục đích hoặc đứng sau động từ/tính từ như want, need, able…'}.`);
      else if (anyBefore(G_MODAL)) lines.push(`• Động từ khuyết thiếu ${quote(before.find(t => G_MODAL.includes(t)))} + V nguyên mẫu (không “to”).`);
      else if (anyBefore(G_DO)) lines.push(`• Trợ động từ ${quote(before.find(t => G_DO.includes(t)))} + V nguyên mẫu (câu hỏi/phủ định/nhấn mạnh).`);
      else if (at === 0 || (at === 1 && ['never', 'please', 'always', 'just'].includes(prev))) lines.push(`• V nguyên mẫu đứng đầu câu → câu mệnh lệnh${prev === 'never' ? ' phủ định (Never + V = đừng bao giờ…)' : ''}.`);
      else if (['let', "let's", 'make', 'made', 'help', 'helps', 'helped'].includes(prev2) || ['let', 'make', 'help'].includes(prev)) lines.push(`• Sau let/make/help + tân ngữ → V nguyên mẫu không “to”.`);
      else lines.push(`• Thì hiện tại đơn (chủ ngữ số nhiều hoặc I/you/we/they) → V nguyên mẫu.`);
    }
    if (!multi && isWord(next) && !G_PREP.includes(next) && !['and', 'or', 'but', 'that', 'because', 'when', 'if'].includes(next)) {
      lines.push(`• Theo sau là ${quote(nextRaw)}${G_DET.includes(next) ? ' (cụm danh từ)' : ''} → có thể là tân ngữ/bổ ngữ của động từ.`);
    } else if (!multi && G_PREP.includes(next) && !(next === 'by' && anyBefore(G_BE))) lines.push(`• Kết hợp với giới từ: ${W[0]} + ${next}.`);
  } else if (p === 'adjective') {
    if (form === 'er' || prev === 'more' || prev === 'less') lines.push(`• So sánh hơn: ${form === 'er' ? 'adj-er' : prev + ' + adj'}${low.slice(end + 1).includes('than') ? ' + than' : ''}.`);
    if (form === 'est' || prev === 'most' || prev === 'least') lines.push(`• So sánh nhất: ${form === 'est' ? 'the + adj-est' : 'the ' + prev + ' + adj'}.`);
    const linkIdx = [1, 2, 3].map(k => low[at - k]).findIndex(t => G_BE.includes(t) || G_LINK.includes(t));
    const between = linkIdx > 0 ? low.slice(at - linkIdx, at) : [];
    if (linkIdx >= 0 && between.every(t => G_ADV.includes(t) || ['more', 'most', 'less', 'least', 'not'].includes(t))) {
      const lv = low[at - linkIdx - 1];
      lines.push(`• Tính từ làm vị ngữ (bổ ngữ cho chủ ngữ), đứng sau ${G_BE.includes(lv) ? 'động từ to be' : 'liên động từ'} ${quote(lv)}.`);
    } else if (isWord(next) && !G_PREP.includes(next) && !['and', 'or', 'but', 'than', 'that', 'enough'].includes(next)) {
      lines.push(`• Tính từ đứng trước, bổ nghĩa cho danh từ ${quote(nextRaw)}.`);
    } else if (['find', 'finds', 'found', 'make', 'makes', 'made', 'keep', 'keeps', 'kept', 'consider', 'considered'].some(v => low.slice(Math.max(0, at - 4), at).includes(v))) {
      lines.push(`• Cấu trúc V + tân ngữ + tính từ (make/keep/find/consider + O + adj).`);
    }
    const adv = G_ADV.find(t => t === prev && !['not'].includes(t));
    if (adv) lines.push(`• Trạng từ ${quote(adv)} đứng trước, bổ nghĩa cho tính từ.`);
    if (G_PREP.includes(next) && next !== 'than') lines.push(`• Tính từ + giới từ: ${W[0]} ${next} + danh từ/V-ing.`);
    if (next === 'enough') lines.push(`• Cấu trúc adj + enough (+ to V): đủ … để …`);
  } else if (p === 'noun') {
    if (form === 's') lines.push(`• Danh từ số nhiều (thêm -s/-es).`);
    if (form === 'poss') lines.push(`• Sở hữu cách: N's + danh từ.`);
    const det = [1, 2].map(k => low[at - k]).find(t => G_DET.includes(t));
    if (det) lines.push(`• Đứng sau từ hạn định ${quote(det)} → làm trung tâm của cụm danh từ.`);
    if (G_PREP.includes(prev)) lines.push(`• Đứng sau giới từ ${quote(prev)} → làm tân ngữ của giới từ.`);
    else if (at <= 1 || (det && at <= 2)) lines.push(`• Nằm ở đầu câu → có thể làm chủ ngữ.`);
    else if (anyBefore(G_BE)) lines.push(`• Đứng sau động từ to be → làm bổ ngữ cho chủ ngữ.`);
    if (next === 'of') lines.push(`• Cấu trúc N + of + danh từ.`);
    else if (G_PREP.includes(next)) lines.push(`• Kết hợp: ${W[0]} + ${next}.`);
  } else if (p === 'adverb') {
    if (isWord(next) && /(ed|ing)$/.test(next) || anyBefore(G_BE) && isWord(next)) lines.push(`• Trạng từ đứng trước, bổ nghĩa cho ${quote(nextRaw)}.`);
    else if (/^[.,!?;:]$/.test(next) || !next) lines.push(`• Trạng từ đứng cuối câu/mệnh đề, bổ nghĩa cho động từ.`);
    else if (at === 0) lines.push(`• Trạng từ đứng đầu câu, bổ nghĩa cho cả câu.`);
    else lines.push(`• Trạng từ bổ nghĩa cho động từ/tính từ đứng gần ${quote(nextRaw || prev)}.`);
  } else if (multi) {
    lines.push(`• Dùng nguyên cụm ${quote(word)}.`);
    fills.forEach(([ph, t]) => lines.push(ph ? `• Phần ${quote(ph)} được thay bằng ${quote(t)}.` : `• Có ${quote(t)} chen giữa các thành phần của cụm.`));
  }
  // Đặc điểm của cả câu
  const s = sentence.trim();
  if (/\?$/.test(s)) lines.push('• Câu hỏi.');
  if (low.some(t => t === 'not' || /n't$/.test(t) || t === 'never')) lines.push('• Câu phủ định (có not/never).');
  if (low.includes('will') || low.includes("'ll")) lines.push('• Có “will” → thì tương lai đơn.');
  if (low.some((t, i) => ['if', 'unless'].includes(t) && i < low.length - 1)) lines.push('• Có mệnh đề điều kiện (if/unless).');
  if (lines.length === 1) lines.push('• Ghi thêm vai trò của từ trong câu, cấu trúc đi kèm, thì của động từ…');
  return lines.join('\n');
}
function G_IRREG_OR_VERB() { return { ...G_IRREG, take: 1, give: 1, look: 1, put: 1, turn: 1, set: 1, carry: 1, pick: 1, figure: 1, find: 1, work: 1, bring: 1, make: 1, get: 1, go: 1, come: 1, keep: 1 }; }

/* =========================================================
   ÔN TẬP NGẮT QUÃNG (Spaced Repetition – kiểu SM-2)
   q: 0 = Quên, 1 = Khó, 2 = Nhớ, 3 = Dễ
   ========================================================= */
function nextSrs(s0, q) {
  const s = { ...s0 };
  const now = Date.now();
  if (q === 0) {
    if (s.reps > 0) s.lapses = (s.lapses || 0) + 1;
    s.reps = 0; s.interval = 0; s.ease = Math.max(1.3, s.ease - 0.2); s.due = now + 10 * 60e3;
    return s;
  }
  let iv;
  if (s.reps === 0) iv = q === 3 ? 4 : 1;
  else if (s.reps === 1) iv = q === 1 ? 2 : q === 2 ? 3 : 6;
  else iv = Math.max(s.interval + 1, Math.round(s.interval * (q === 1 ? 1.2 : q === 2 ? s.ease : s.ease * 1.3)));
  if (q === 1) s.ease = Math.max(1.3, s.ease - 0.15);
  if (q === 3) s.ease = Math.min(3.5, s.ease + 0.15);
  s.reps++; s.interval = iv; s.due = startOfDay(now) + iv * DAY;
  return s;
}
function applyReview(w, q) {
  w.srs = nextSrs(w.srs, q);
  w.stats.reviews++;
  if (q > 0) w.stats.correct++; else w.stats.wrong++;
  w.stats.lastStudied = Date.now();
  Store.logDay('reviews');
  if (q > 0) Store.logDay('correct');
  Store.upsert(w);
}
const accuracy = w => w.stats.reviews ? Math.round(100 * w.stats.correct / w.stats.reviews) : null;

/* =========================================================
   ĐỊNH DẠNG FILE DỮ LIỆU (một file duy nhất trên Google Drive:
   Vocab-app-folder / vocab-data.json)
   ========================================================= */
const FOLDER = 'Vocab-app-folder', FNAME = 'vocab-data.json';
const FILE_GUIDE = 'File dữ liệu VocabNote. Có thể mở và sửa bằng trình soạn thảo văn bản (Notepad, TextEdit, VS Code…), nhớ lưu dạng UTF-8. ' +
  '"prefs.pins": các tính năng được ghim vào menu (desktop = máy tính, mobile = điện thoại). Mỗi từ là một mục trong "words". Thêm từ mới: chỉ cần thêm {"word": "...", "meaning": "..."} (có thể thêm "ipa", "pos", "level" (A1…C2), "colloc" (kết hợp từ, cụm từ – mỗi dòng một mục), "family" (họ từ – mỗi dòng một mục), "notes", "synonyms", "antonyms", "related" (từ liên quan, cách nhau dấu phẩy), "origin" (đoạn văn bản nơi gặp từ), "originUrl" (link nguồn của từ – mỗi dòng một link), "examples": [{"en": "...", "vi": "...", "gr": "phân tích ngữ pháp"}], "tags", "pics": hình minh hoạ cho từng nghĩa). "meaning": mỗi dòng một nghĩa. ' +
  'Giữ nguyên "id" của các từ đã có. Xoá một mục trong "words" để xoá từ đó. Ứng dụng tự nhận thay đổi khi bạn lưu file.';

function orderedWord(w) {
  return { word: w.word, ipa: w.ipa, pos: w.pos, level: w.level, meaning: w.meaning, colloc: w.colloc, family: w.family, notes: w.notes,
    synonyms: w.synonyms, antonyms: w.antonyms, related: w.related, ...(w.origin ? { origin: w.origin } : {}), ...(w.originUrl ? { originUrl: w.originUrl } : {}), examples: w.examples, tags: w.tags, starred: w.starred, learned: w.learned, ...(w.pics?.length ? { pics: w.pics } : {}),
    id: w.id, createdAt: w.createdAt, updatedAt: w.updatedAt, srs: w.srs, stats: w.stats };
}
function fileObject() {
  return { app: 'VocabNote', format: 1, guide: FILE_GUIDE, savedAt: new Date().toISOString(), appVersion: APP_VERSION,
    words: Store.words.map(orderedWord), deleted: Store.data.deleted, log: Store.data.log, prefs: normPrefs(Store.data.prefs) };
}
const fileText = () => JSON.stringify(fileObject(), null, 2);
const wordSig = w => JSON.stringify([w.word, w.ipa, w.pos, w.level, w.meaning, w.colloc, w.family, w.notes, w.synonyms, w.antonyms, w.related, w.origin || '', w.originUrl || '', w.examples, w.tags, !!w.starred, !!w.learned, w.srs, w.stats, w.pics || []]);

/* Đưa nội dung một file dữ liệu vào sổ.
   mode: 'sync'    – file là bản chính; thay đổi chưa ghi trên máy được giữ lại
         'union'   – gộp, không xoá gì; từ trùng thì giữ bản sửa sau cùng
         'replace' – chỉ dùng dữ liệu trong file */
function adoptFile(j, mode = 'union') {
  const raw = Array.isArray(j) ? j : (Array.isArray(j?.words) ? j.words : null);
  if (!raw) throw new Error('File không có danh sách "words"');
  const now = Date.now();
  let changed = 0;
  const seen = new Set();
  const local = new Map(Store.words.map(w => [w.id, w]));
  for (const r of raw) {
    if (!r || typeof r !== 'object' || !String(r.word || '').trim()) continue;
    const fresh = !r.id;
    const fw = normalizeWord(r);
    if (fresh || !r.updatedAt) { fw.updatedAt = now; if (!r.createdAt) fw.createdAt = now; }
    if (seen.has(fw.id)) continue;
    seen.add(fw.id);
    const lw = local.get(fw.id);
    if (!lw) {
      if (mode === 'union' && Store.findByText(fw.word)) continue;
      delete Store.data.deleted[fw.id];
      Store.data.words.push(fw); changed++;
      continue;
    }
    if (wordSig(lw) === wordSig(fw)) continue;
    const takeFile = mode === 'replace' || (mode === 'union' && fw.updatedAt > lw.updatedAt);
    if (takeFile) { Object.assign(lw, fw, { updatedAt: now }); changed++; }
  }
  if (mode !== 'union') {
    for (const w of [...Store.words]) {
      if (seen.has(w.id)) continue;
      Store.data.words.splice(Store.data.words.indexOf(w), 1);
      Store.data.deleted[w.id] = now; changed++;
    }
  }
  for (const [id, t] of Object.entries(j.deleted || {})) {
    const w = Store.byId(id);
    if (w && !seen.has(id) && +t >= w.updatedAt) { Store.data.words.splice(Store.data.words.indexOf(w), 1); changed++; }
    if (!Store.byId(id)) Store.data.deleted[id] = Math.max(Store.data.deleted[id] || 0, +t || 0);
  }
  for (const [d, v] of Object.entries(j.log || {})) {
    const t = (Store.data.log[d] ||= {});
    for (const [f, n] of Object.entries(v || {})) t[f] = Math.max(t[f] || 0, +n || 0);
  }
  if (j && !Array.isArray(j) && j.prefs) {
    const before = JSON.stringify(Store.data.prefs);
    Store.data.prefs = mode === 'replace' ? mergePrefs(normPrefs(), j.prefs) : mergePrefs(Store.data.prefs, j.prefs);
    if (JSON.stringify(Store.data.prefs) !== before) changed++;
  }
  Store.data.words.sort((a, b) => b.createdAt - a.createdAt);
  if (changed) { Store.persist(); updateBadges(); onDataChangedExternally(); Sync.schedule(); }
  return changed;
}

async function askMergeMode(text) {
  let n = '?';
  try { const j = JSON.parse(text); n = (Array.isArray(j) ? j : j.words || []).length; } catch { /* load() sẽ báo lỗi */ }
  const merge = confirm(`File này có ${n} từ, sổ từ vựng hiện có ${Store.words.length} từ.\n\n• OK: GỘP cả hai (khuyên dùng)\n• Huỷ: chọn cách khác`);
  if (merge) return 'union';
  return confirm('Chỉ dùng dữ liệu trong file và BỎ toàn bộ dữ liệu hiện tại (cả trên Google Drive)?') ? 'replace' : null;
}

/* =========================================================
   GOOGLE DRIVE
   - Dùng Google Identity Services (đăng nhập bằng tài khoản Google
     của chính người dùng) và quyền drive.file (ứng dụng chỉ thấy
     file do chính nó tạo ra).
   - Dữ liệu là 1 file JSON trong "Drive của tôi".
   ========================================================= */
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const SCOPES = DRIVE_SCOPE + ' openid email profile';
const SCOPE_MSG = 'Bạn chưa cho phép VocabNote truy cập Google Drive (ô Google Drive trong cửa sổ Google chưa được tích). Bấm “Cấp quyền Google Drive & kết nối”, rồi trong cửa sổ Google hãy tích ô Google Drive (hoặc “Chọn tất cả”) và bấm Tiếp tục.';
function scopeError() { const e = new Error(SCOPE_MSG); e.code = 'scope'; return e; }
/* Cổng kiểm tra trên server (Cloudflare Worker). Khi chạy không có server (vd: dev-server.py) thì info = null. */
const AppGate = {
  info: null,              // { email, name, isAdmin, clientId, contact } – clientId chỉ có sau khi đã qua cổng kiểm tra
  async load() {
    try {
      const r = await fetch('api/session', { cache: 'no-store', credentials: 'same-origin' });
      if (r.status === 401 || r.status === 403) { location.replace('login?next=' + encodeURIComponent(location.pathname)); return 'redirect'; }
      if (r.ok && (r.headers.get('content-type') || '').includes('json')) this.info = await r.json();
    } catch { /* mất mạng: vẫn cho học với dữ liệu đã tải */ }
    return 'ok';
  },
  email() { return this.info?.email || ''; },
  contactText() {
    const c = this.info?.contact || {};
    return [c.email && `Email: ${c.email}`, c.zalo && `Zalo: ${c.zalo}`].filter(Boolean).join(', ');
  },
  async logout() {
    if (!confirm(`Đăng xuất khỏi ứng dụng (${this.email()})?\nTừ vựng vẫn nằm nguyên trong Google Drive của bạn.`)) return;
    Drive.token = null; Drive.exp = 0; localStorage.removeItem('vn.tok');
    try { await fetch('api/auth/logout', { method: 'POST', credentials: 'same-origin' }); } catch { /* ignore */ }
    location.replace('login?logout=1');
  }
};
/* Băm Client ID (FNV-1a) để nhớ "mã này đã dùng với tài khoản nào" mà không lưu chính Client ID trong trình duyệt */
function cidHash(cid) { let h = 0x811c9dc5; for (const ch of String(cid || '')) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16); }
const CidAcct = {
  all() { try { return JSON.parse(localStorage.getItem('vn.cidAcct') || '{}'); } catch { return {}; } },
  get(cid) { return cid ? this.all()[cidHash(cid)] || '' : ''; },
  set(cid, email) { if (!cid || !email) return; const m = this.all(); m[cidHash(cid)] = email; try { localStorage.setItem('vn.cidAcct', JSON.stringify(m)); } catch { /* ignore */ } }
};
/* Có thay đổi trên máy chưa kịp đồng bộ lên Drive không? */
function localDirty() {
  const last = Sync.lastSync; if (!last) return Store.words.length > 0;
  return Store.words.some(w => (w.updatedAt || 0) > last + 1000) || Object.values(Store.data.deleted || {}).some(t => t > last + 1000)
    || PIN_DEVS.some(d => (Store.data.prefs?.pins?.[d]?.at || 0) > last + 1000);
}
/* Số mục có thay đổi trên máy chưa lưu lên Drive (từ sửa/ôn, từ đã xoá, thay đổi ghim) */
function pendingCount() {
  const last = Sync.lastSync; if (!last) return Store.words.length;
  return Store.words.filter(w => (w.updatedAt || 0) > last + 1000).length
    + Object.values(Store.data.deleted || {}).filter(t => t > last + 1000).length
    + (PIN_DEVS.some(d => (Store.data.prefs?.pins?.[d]?.at || 0) > last + 1000) ? 1 : 0);
}
const Drive = {
  token: null, exp: 0, tokCid: '', created: { folder: false, file: false },
  get email() { return localStorage.getItem('vn.email') || ''; },
  restore() {
    try {
      const t = JSON.parse(localStorage.getItem('vn.tok') || 'null');
      if (t && t.exp > Date.now() + 60e3) { this.token = t.token; this.exp = t.exp; this.tokCid = t.ch || ''; }
    } catch { /* ignore */ }
  },
  hasToken() { return !!this.token && this.exp > Date.now() + 30e3; },
  gisReady() { return !!(window.google && google.accounts && google.accounts.oauth2); },
  needConsent: false,   // lần trước Google chưa cấp quyền Drive → lần sau buộc hiện lại màn hình xin quyền
  async getToken(interactive, pick = false) {
    // Token cấp cho Client ID khác, hoặc người dùng muốn chọn tài khoản khác → xin token mới
    if (this.token && (pick || (Sync.clientId() && this.tokCid && this.tokCid !== cidHash(Sync.clientId())))) { this.token = null; this.exp = 0; localStorage.removeItem('vn.tok'); }
    if (this.hasToken()) return this.token;
    if (!interactive) { const e = new Error('Cần đăng nhập lại'); e.code = 'auth'; throw e; }
    const cid = Sync.clientId();
    if (!cid) throw new Error('Chưa nhận được thông tin kết nối từ máy chủ. Kiểm tra mạng rồi thử lại.');
    for (let i = 0; i < 40 && !this.gisReady(); i++) await sleep(100);
    if (!this.gisReady()) throw new Error('Không tải được thư viện đăng nhập Google. Kiểm tra kết nối mạng.');
    return new Promise((resolve, reject) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: cid, scope: SCOPES,
        callback: r => {
          if (r.error) { reject(new Error(r.error_description || r.error)); return; }
          // Màn hình xin quyền của Google có ô tích cho từng quyền: nếu ô Google Drive không được tích,
          // token chỉ đọc được email → báo rõ và lần sau buộc Google hỏi lại quyền Drive.
          const granted = google.accounts.oauth2.hasGrantedAllScopes
            ? google.accounts.oauth2.hasGrantedAllScopes(r, DRIVE_SCOPE)
            : String(r.scope || '').split(' ').includes(DRIVE_SCOPE);
          this.needConsent = !granted;
          this.token = r.access_token;
          this.exp = Date.now() + (Number(r.expires_in || 3600) - 60) * 1000;
          this.tokCid = cidHash(cid);
          localStorage.setItem('vn.tok', JSON.stringify({ token: this.token, exp: this.exp, ch: this.tokCid }));
          resolve(this.token);
        },
        error_callback: e => reject(new Error(e?.type === 'popup_closed' ? 'Bạn đã đóng cửa sổ đăng nhập Google.' :
          e?.type === 'popup_failed_to_open' ? 'Trình duyệt chặn cửa sổ đăng nhập. Hãy cho phép popup rồi thử lại.' : (e?.message || 'Đăng nhập thất bại')))
      });
      const hint = AppGate.email() || CidAcct.get(cid) || this.email;
      const consent = this.needConsent;
      client.requestAccessToken(pick ? { prompt: consent ? 'select_account consent' : 'select_account' }
        : { prompt: consent ? 'consent' : (Sync.connected() && hint ? '' : 'select_account'), login_hint: hint || undefined });
    });
  },
  async api(url, opts = {}) {
    const tok = await this.getToken(false);
    const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + tok } });
    if (r.status === 401) { this.token = null; localStorage.removeItem('vn.tok'); const e = new Error('Phiên đăng nhập hết hạn'); e.code = 'auth'; throw e; }
    if (r.status === 403) {
      const txt = await r.text();
      if (/insufficient|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions/i.test(txt)) {
        this.token = null; this.exp = 0; localStorage.removeItem('vn.tok'); this.needConsent = true; throw scopeError();
      }
      const e = new Error(`Google Drive từ chối truy cập (403): ${txt.slice(0, 160)}`); e.status = 403; throw e;
    }
    if (!r.ok) { const e = new Error(`Google Drive lỗi ${r.status}: ${(await r.text()).slice(0, 160)}`); e.status = r.status; throw e; }
    return r;
  },
  async profile() {
    const r = await this.api('https://www.googleapis.com/oauth2/v3/userinfo');
    return r.json();
  },
  async fetchProfile() {
    try {
      const r = await this.api('https://www.googleapis.com/oauth2/v3/userinfo');
      const j = await r.json();
      if (j.email) localStorage.setItem('vn.email', j.email);
      if (j.name) localStorage.setItem('vn.name', j.name);
    } catch { /* không bắt buộc */ }
  },
  fileName() { return FNAME; },
  fileKey() { return 'vn.fileId:' + (this.email || '') + ':' + this.fileName(); },
  folderKey() { return 'vn.folderId:' + (this.email || ''); },
  clearIds() { localStorage.removeItem(this.fileKey()); localStorage.removeItem(this.folderKey()); },
  async folderId() {
    const cached = localStorage.getItem(this.folderKey());
    if (cached) return cached;
    const q = encodeURIComponent(`name='${FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const j = await (await this.api(`https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id)&orderBy=createdTime&pageSize=5`)).json();
    let id = j.files?.[0]?.id;
    if (!id) {
      this.created.folder = true;
      const r = await this.api('https://www.googleapis.com/drive/v3/files?fields=id', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' })
      });
      id = (await r.json()).id;
    }
    localStorage.setItem(this.folderKey(), id);
    return id;
  },
  // Trả về file chính (file tạo sớm nhất) và các file trùng tên (nếu có) để gộp lại thành 1 file.
  async findFiles() {
    const name = this.fileName();
    const folder = await this.folderId();
    const q = encodeURIComponent(`name='${name}' and '${folder}' in parents and trashed=false`);
    const r = await this.api(`https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id,createdTime)&orderBy=createdTime&pageSize=20`);
    const ids = ((await r.json()).files || []).map(f => f.id);
    if (ids[0]) localStorage.setItem(this.fileKey(), ids[0]);
    return ids;
  },
  async findFile() {
    const cached = localStorage.getItem(this.fileKey());
    if (cached) return cached;
    return (await this.findFiles())[0] || null;
  },
  async trash(id) {
    await this.api(`https://www.googleapis.com/drive/v3/files/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
  },
  async download(id) {
    const r = await this.api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`);
    const txt = await r.text();
    try { return JSON.parse(txt); } catch { throw new Error('File trên Drive không đúng định dạng JSON'); }
  },
  async create(data) {
    const boundary = 'vn' + uid();
    const meta = { name: this.fileName(), parents: [await this.folderId()], mimeType: 'application/json', description: 'Dữ liệu sổ từ vựng VocabNote – đừng sửa tay nếu không cần thiết.' };
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(data)}\r\n--${boundary}--`;
    const r = await this.api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
      method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body
    });
    const j = await r.json();
    localStorage.setItem(this.fileKey(), j.id);
    this.created.file = true;
    return j.id;
  },
  async update(id, data) {
    await this.api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    });
  },
  disconnect() {
    if (this.token && this.gisReady()) { try { google.accounts.oauth2.revoke(this.token, () => {}); } catch { /* ignore */ } }
    this.token = null; this.exp = 0;
    for (const k of Object.keys(localStorage)) if (k.startsWith('vn.fileId:') || k.startsWith('vn.folderId:')) localStorage.removeItem(k);
    ['vn.tok', 'vn.email', 'vn.name', 'vn.drive', 'vn.lastSync'].forEach(k => localStorage.removeItem(k));
  }
};

const Sync = {
  timer: null, busy: false, again: false, state: 'off', error: '',
  get lastSync() { return +localStorage.getItem('vn.lastSync') || 0; },
  cid: '',                    // mã kết nối Google: máy chủ cấp sau khi đăng nhập (AppGate.info.clientId), chỉ giữ trong bộ nhớ
  clientId() { return this.cid || AppGate.info?.clientId || ''; },
  connected() { return localStorage.getItem('vn.drive') === '1'; },
  setState(s, err = '') { this.state = s; this.error = err; renderSyncUI(); },
  schedule(delay = 2500) {
    if (!this.connected() || !Store.settings.autoSync) return;
    clearTimeout(this.timer);
    if (this.state !== 'auth') this.setState('pending');
    this.timer = setTimeout(() => this.run(false), delay);
  },
  async run(interactive, opts = {}) {
    if (this.busy) { this.again = true; return; }
    if (!interactive && !this.connected()) return;
    clearTimeout(this.timer);
    this.busy = true; this.setState('syncing');
    try {
      await Drive.getToken(interactive, !!opts.pick);
      Drive.created = { folder: false, file: false };
      if (Drive.needConsent) {
        // vẫn ghi nhớ email để lần sau gợi ý đúng tài khoản, rồi dừng lại với hướng dẫn rõ ràng
        try { const p = await Drive.profile(); if (p.email && !Drive.email) localStorage.setItem('vn.email', p.email); if (p.email) CidAcct.set(this.clientId(), p.email); } catch { /* ignore */ }
        Drive.token = null; Drive.exp = 0; localStorage.removeItem('vn.tok');
        throw scopeError();
      }
      if (interactive) {
        // Kiểm tra tài khoản Google vừa đăng nhập (người dùng có thể chọn tài khoản khác trong cửa sổ Google)
        const prof = await Drive.profile();
        const prev = Drive.email, now = prof.email || '';
        const gateEmail = AppGate.email();
        if (gateEmail && now.toLowerCase() !== gateEmail.toLowerCase()) {
          Drive.token = null; Drive.exp = 0; localStorage.removeItem('vn.tok');
          const e = new Error(`Bạn đã đăng nhập ứng dụng bằng ${gateEmail}, nên chỉ kết nối được Google Drive của chính tài khoản này (bạn vừa chọn ${now || 'tài khoản khác'}). Hãy bấm Kết nối lại và chọn ${gateEmail}.`);
          e.code = 'cancel'; throw e;
        }
        if (now && prev && now.toLowerCase() !== prev.toLowerCase()) {
          if (Store.words.length) {
            const ok = confirm(`Bạn đang chuyển tài khoản Google:\n   ${prev}  →  ${now}\n\n` +
              `Từ vựng đang có trên máy này (${Store.words.length} từ) thuộc tài khoản ${prev}, vẫn được giữ nguyên trong Google Drive của tài khoản đó.\n` +
              `Ứng dụng sẽ dùng thư mục ${FOLDER} › ${FNAME} trong Drive của ${now} (tự tạo nếu chưa có).` +
              (localDirty() ? `\n\n⚠ Máy này có thay đổi CHƯA kịp đồng bộ lên ${prev}. Các thay đổi đó sẽ bị mất.` : '') + '\n\nTiếp tục?');
            if (!ok) { this.token = null; Drive.token = null; Drive.exp = 0; localStorage.removeItem('vn.tok'); const e = new Error('Đã huỷ đổi tài khoản. Bạn vẫn đang dùng ' + prev + '.'); e.code = 'cancel'; throw e; }
          }
          Store.data = emptyData(); Store.persist(); onDataChangedExternally();
          localStorage.removeItem('vn.drive'); localStorage.removeItem('vn.lastSync');
          this.checkedDup = false;
        }
        if (now) localStorage.setItem('vn.email', now);
        if (prof.name) localStorage.setItem('vn.name', prof.name);
        CidAcct.set(this.clientId(), now);
        // Luôn kiểm tra lại trên Drive (thư mục/file có thể đã bị xoá hoặc đổi tài khoản)
        Drive.clearIds(); this.checkedDup = false;
      } else if (!Drive.email) await Drive.fetchProfile();
      // Lần đầu trong phiên: kiểm tra có file trùng không (vd: 2 thiết bị cùng tạo file lúc ban đầu)
      let extras = [];
      if (!this.checkedDup) { const all = await Drive.findFiles(); extras = all.slice(1); this.checkedDup = true; }
      let id = await Drive.findFile();
      let remote = null;
      if (id) {
        try { remote = await Drive.download(id); }
        catch (e) {
          if (e.status !== 404) throw e;
          Drive.clearIds(); id = await Drive.findFile();
          if (id) remote = await Drive.download(id);
        }
      }
      for (const x of extras) {
        try { const d = await Drive.download(x); if (Array.isArray(d.words)) remote = mergeData(remote && Array.isArray(remote.words) ? remote : emptyData(), d); }
        catch (e) { console.warn('dup', e); }
      }
      if (extras.length) remote = { ...remote, _forceUpload: true };
      const hasRemote = remote && Array.isArray(remote.words) && remote.words.length;
      if (interactive && !this.connected() && hasRemote && Store.words.length) {
        // lần đầu kết nối trên máy này mà máy đã có dữ liệu (vd: máy dùng chung) → hỏi trước khi gộp
        const merge = confirm(`Google Drive của bạn đã có ${remote.words.length} từ, máy này đang có ${Store.words.length} từ.\n\n• OK: GỘP hai nguồn\n• Huỷ: chỉ dùng dữ liệu trên Google Drive (bỏ dữ liệu đang có trên máy này)`);
        if (!merge) Store.data = emptyData();
      }
      const base = { words: Store.words, deleted: Store.data.deleted, log: Store.data.log, prefs: Store.data.prefs };
      const merged = remote && Array.isArray(remote.words) ? mergeData(base, remote) : mergeData(base, emptyData());
      const remoteSig = remote && Array.isArray(remote.words) ? signature({ words: remote.words, deleted: remote.deleted || {}, log: remote.log || {}, prefs: remote.prefs }) : '';
      const mergedSig = signature(merged);
      if (mergedSig !== remoteSig || remote?._forceUpload) {
        const payload = { app: 'VocabNote', format: 1, guide: FILE_GUIDE, savedAt: new Date().toISOString(), appVersion: APP_VERSION,
          words: merged.words.map(orderedWord), deleted: merged.deleted, log: merged.log, prefs: merged.prefs };
        if (id) await Drive.update(id, payload); else id = await Drive.create(payload);
      }
      for (const x of extras) await Drive.trash(x).catch(() => {});
      // Gộp lại với dữ liệu cục bộ hiện tại (phòng khi người dùng sửa trong lúc đồng bộ)
      const before = signature(Store.data);
      Store.data = mergeData(Store.data, merged);
      const after = signature(Store.data);
      Store.persist();
      localStorage.setItem('vn.drive', '1');
      localStorage.setItem('vn.lastSync', String(Date.now()));
      this.setState('ok');
      if (before !== after) onDataChangedExternally();
      if (after !== mergedSig) this.again = true;
      hideGate();
      if (opts.auto) toast('Đã kết nối lại Google Drive và lưu xong mọi thay đổi.', 'success');
      else if (interactive) {
        const who = Drive.email ? ` của ${Drive.email}` : '';
        toast(Drive.created.file
          ? `Đã tạo mới ${Drive.created.folder ? `thư mục ${FOLDER} và ` : ''}file ${FNAME} trong Google Drive${who}.`
          : `Đã tải ${Store.words.length} từ từ ${FOLDER} › ${FNAME} trong Google Drive${who}.`, 'success');
      }
    } catch (e) {
      if (e.code === 'auth') this.setState('auth');
      else if (e.code === 'cancel') { this.setState(this.connected() ? 'auth' : 'off', e.message); if (interactive) toast(e.message); }
      else if (e.code === 'scope') { this.setState(this.connected() ? 'auth' : 'off', e.message); if (interactive && $('#gate').classList.contains('hidden')) { toast(e.message, 'error'); showGate(e.message); } }
      else if (opts.auto && this.connected()) this.setState('auth');   // tự kết nối lại không được (vd: đóng cửa sổ Google) → giữ lời nhắc, không báo lỗi
      else { console.error(e); this.setState('error', e.message); if (interactive) toast(e.message, 'error'); }
    } finally {
      this.busy = false;
      if (this.again) { this.again = false; this.schedule(1500); }
    }
  }
};

function renderSyncUI() {
  const pill = $('#syncPill');
  const st = Sync.connected() ? Sync.state : 'off';
  const map = {
    off: ['Chưa kết nối Drive', 'Bấm để kết nối Google Drive'],
    idle: ['Google Drive', 'Bấm để đồng bộ'],
    pending: ['Chờ đồng bộ…', 'Có thay đổi chưa đồng bộ'],
    syncing: ['Đang đồng bộ…', 'Đang đồng bộ với Google Drive'],
    ok: ['Đã đồng bộ', 'Đồng bộ lần cuối: ' + fmtAgo(Sync.lastSync)],
    auth: [pendingCount() ? `Đăng nhập lại (${pendingCount()})` : 'Đăng nhập lại', 'Phiên Google đã hết hạn – bấm để đăng nhập lại và đồng bộ'],
    error: ['Lỗi đồng bộ', Sync.error || 'Bấm để thử lại']
  };
  const [txt, title] = map[st] || map.idle;
  pill.className = 'sync-pill ' + st;
  pill.title = title;
  pill.innerHTML = `${st === 'off' ? icon('cloud', 'sm') : '<span class="dot"></span>'}<span class="txt">${txt}</span>`;
  const side = $('#sideSync');
  if (side) side.innerHTML = Sync.connected()
    ? `<b>${esc(Drive.email || 'Google Drive')}</b>${esc(txt)} · ${esc(fmtAgo(Sync.lastSync))}`
    : `<b>${icon('cloud', 'sm')} Chưa kết nối Drive</b>Kết nối Google Drive trong Cài đặt để học trên mọi máy tính.`;
  if (current === 'settings') { const box = $('#driveStatus'); if (box) box.innerHTML = driveStatusHTML(); }
  renderSyncBanner(st);
}
/* Dải nhắc dưới thanh tiêu đề khi phiên Google Drive hết hạn (chìa khoá Drive chỉ sống ~1 giờ) */
function renderSyncBanner(st) {
  const b = $('#syncBanner'); if (!b) return;
  if (st === 'ok') AutoReauth.tried = false;      // đồng bộ được rồi → lần hết hạn sau lại được tự thử
  const show = st === 'auth' && $('#gate').classList.contains('hidden');
  b.classList.toggle('hidden', !show);
  document.body.classList.toggle('has-sync-banner', show);
  if (!show) { b.innerHTML = ''; return; }
  const n = pendingCount();
  b.innerHTML = `<span class="sb-ic">${icon('cloud', 'sm')}</span>
    <span class="sb-t">${n ? `<b>${n} thay đổi chưa lưu lên Google Drive.</b> ` : '<b>Phiên Google Drive đã hết hạn.</b> '}<span class="muted">${n ? 'Phiên Google Drive đã hết hạn.' : 'Kết nối lại để nhận dữ liệu mới từ máy khác.'}</span></span>
    <button class="btn primary sm" type="button" data-sync-now>${n ? 'Lưu ngay' : 'Kết nối lại'}</button>`;
}
/* Tự kết nối lại Drive ở lần bấm kế tiếp của người dùng (Google chỉ cho mở cửa sổ đăng nhập ngay sau một cú bấm).
   Mỗi lần phiên hết hạn chỉ tự thử 1 lần; không được thì dải nhắc vẫn còn để người dùng tự bấm. */
const AutoReauth = { tried: false };
document.addEventListener('click', e => {
  if (e.target.closest?.('[data-sync-now]')) { AutoReauth.tried = true; Sync.run(true, { auto: true }); return; }
  if (Sync.state !== 'auth') return;
  if (AutoReauth.tried || Sync.busy || !Sync.connected() || !Sync.clientId() || !$('#gate').classList.contains('hidden')) return;
  if (e.target.closest?.('#syncPill, input, textarea, select, [contenteditable="true"], #gate')) return;
  AutoReauth.tried = true;
  Sync.run(true, { auto: true });
}, true);

function onDataChangedExternally() {
  buildNav(); updateNavActive(); updateBadges();   // danh sách ghim có thể vừa đổi từ máy khác
  if ($('#editor').open || $('#detail').open) return;
  if (current === 'list') renderListItems();
  else if (current === 'stats') renderStats();
  else if (current === 'study' && !Study.active) renderStudy();
}

/* =========================================================
   ĐIỀU HƯỚNG
   ========================================================= */
let current = 'list';
const VIEWS = {
  list: { title: 'Sổ từ vựng', icon: 'book', label: 'Từ vựng', render: renderList },
  study: { title: 'Học & ôn tập', icon: 'cards', label: 'Học', render: renderStudy },
  write: { title: 'Luyện viết tay', icon: 'pen', label: 'Luyện viết', render: renderWrite, nav: false, parent: 'study' },
  stats: { title: 'Thống kê', icon: 'chart', label: 'Thống kê', render: renderStats },
  settings: { title: 'Cài đặt', icon: 'settings', label: 'Cài đặt', render: renderSettings }
};
/* ---------- Ghim tính năng vào menu ----------
   Mỗi thẻ trong Học & ôn tập có nút ghim; tính năng đã ghim hiện thêm ở menu trái (máy tính) / thanh dưới (điện thoại).
   Danh sách ghim lưu trong dữ liệu (Store.data.prefs) và đồng bộ qua Google Drive, tách riêng máy tính / điện thoại.
   "Điện thoại" = màn hình hẹp có thanh menu dưới (≤ 860px), "máy tính" = màn hình rộng có menu trái. */
function pinFeatures() {
  const F = {
    flash: { label: 'Thẻ ghi nhớ', short: 'Thẻ nhớ', icon: 'cards', run: () => startSession('flash'), on: () => current === 'study' && Study.active && Study.mode === 'flash' },
    quiz: { label: 'Trắc nghiệm', short: 'Trắc nghiệm', icon: 'quiz', run: () => startSession('quiz'), on: () => current === 'study' && Study.active && Study.mode === 'quiz' },
    type: { label: 'Gõ từ', short: 'Gõ từ', icon: 'keyboard', run: () => startSession('type'), on: () => current === 'study' && Study.active && Study.mode === 'type' },
    listen: { label: 'Nghe & chép', short: 'Nghe chép', icon: 'headphones', run: () => startSession('listen'), on: () => current === 'study' && Study.active && Study.mode === 'listen' },
    write: { label: 'Luyện viết tay', short: 'Viết tay', icon: 'pen', run: () => startSession('write'), on: () => current === 'write' },
    visual: { label: 'Học qua hình ảnh, video', short: 'Hình ảnh', icon: 'image', run: () => startSession('visual'), on: () => current === 'visual' },
    sentence: { label: 'Đặt câu với từ vựng', short: 'Đặt câu', icon: 'chat', run: () => startSession('sentence'), on: () => current === 'sentence' },
    reading: { label: 'Ứng dụng đọc hiểu', short: 'Đọc hiểu', icon: 'article', run: () => startSession('reading'), on: () => current === 'reading' },
    shadow: { label: 'Luyện nói nhại (Shadowing)', short: 'Shadowing', icon: 'shadow', run: () => startSession('shadow'), on: () => current === 'shadow' }
  };
  if (typeof GAME_DEF === 'object') for (const [k, g] of Object.entries(GAME_DEF))
    F['g-' + k] = { label: g.name, short: g.name.replace(/ từ vựng$/, '').replace('Nghe & chọn nghĩa', 'Nghe chọn'), icon: g.icon, run: () => startGame(k), on: () => current === 'games' && Games.cur === k };
  return F;
}
const MOBILE_MQ = window.matchMedia('(max-width:860px)');
const pinDev = () => MOBILE_MQ.matches ? 'mobile' : 'desktop';
const PIN_DEV_NAME = { desktop: 'máy tính', mobile: 'điện thoại' };
const pinList = (dev = pinDev()) => { const F = pinFeatures(); return (Store.data.prefs?.pins?.[dev]?.list || []).filter(k => F[k]); };
const isPinned = k => pinList().includes(k);
function pinBtn(k, label) {
  const on = isPinned(k);
  return `<button type="button" class="pin-btn ${on ? 'on' : ''}" data-pin="${k}" aria-pressed="${on}" title="${on ? 'Bỏ ghim khỏi menu' : 'Ghim vào menu để mở nhanh'}" aria-label="${on ? 'Bỏ ghim' : 'Ghim'} ${esc(label)}">${icon('pin', 'sm')}</button>`;
}
function togglePin(k) {
  const F = pinFeatures(); if (!F[k]) return;
  const dev = pinDev(), pins = pinList(dev);
  const on = !pins.includes(k);
  Store.data.prefs = normPrefs(Store.data.prefs);
  Store.data.prefs.pins[dev] = { list: on ? [...pins, k] : pins.filter(x => x !== k), at: Date.now() };
  Store.save(true);   // lưu trên máy + đồng bộ lên Google Drive
  buildNav(); updateNavActive(); updateBadges();
  $$(`[data-pin="${k}"]`).forEach(b => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.title = on ? 'Bỏ ghim khỏi menu' : 'Ghim vào menu để mở nhanh'; });
  toast(on ? `Đã ghim “${F[k].label}” vào menu ${PIN_DEV_NAME[dev]}` : `Đã bỏ ghim “${F[k].label}” khỏi menu ${PIN_DEV_NAME[dev]}`, on ? 'success' : '');
}
// Xoay / thu nhỏ cửa sổ qua mốc 860px → nút ghim trên thẻ đổi theo danh sách của kiểu màn hình mới
MOBILE_MQ.addEventListener?.('change', () => {
  $$('.pin-btn[data-pin]').forEach(b => { const on = isPinned(b.dataset.pin); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
});
function updateNavActive() {
  const F = pinFeatures();
  let pinOn = false;
  $$('[data-pin-go]').forEach(b => { const a = !!F[b.dataset.pinGo]?.on(); b.classList.toggle('active', a); pinOn ||= a; });
  const navKey = VIEWS[current]?.parent || current;
  $$('[data-nav]').forEach(b => b.classList.toggle('active', !pinOn && b.dataset.nav === navKey));
}
function buildNav() {
  const btn = ([k, v]) => `<button type="button" data-nav="${k}">${icon(v.icon)}<span>${v.label}</span>${k === 'study' ? '<span class="count hidden"></span>' : ''}</button>`;
  const items = Object.entries(VIEWS).filter(([, v]) => v.nav !== false);
  const F = pinFeatures(), pins = pinList('desktop'), mpins = pinList('mobile');
  $('#sideNav').innerHTML = items.map(btn).join('') + (pins.length ? `<div class="nav-sep">${icon('pin', 'sm')}Đã ghim</div>` +
    pins.map(k => `<div class="nav-pin"><button type="button" data-pin-go="${k}">${icon(F[k].icon)}<span>${esc(F[k].label)}</span></button><button type="button" class="unpin" data-pin="${k}" title="Bỏ ghim" aria-label="Bỏ ghim ${esc(F[k].label)}">${icon('x', 'sm')}</button></div>`).join('') : '');
  $('#bottomNav').innerHTML = items.filter(([, v]) => v.nav !== 'side').map(btn).join('') +
    mpins.map((k, i) => `<button type="button" class="pinned ${i ? '' : 'first'}" data-pin-go="${k}">${icon(F[k].icon)}<span>${esc(F[k].short)}</span></button>`).join('');
  $('#bottomNav').classList.toggle('has-pins', mpins.length > 0);
  $('#addBtn').innerHTML = icon('plus') + 'Thêm từ';
  $('#fab').innerHTML = icon('plus');
}
function route() {
  const v = location.hash.replace('#', '') || 'list';
  current = VIEWS[v] ? v : 'list';
  const navKey = VIEWS[current].parent || current;
  updateNavActive();
  $('#viewTitle').textContent = VIEWS[current].title;
  document.body.classList.toggle('no-fab', current === 'write' || current === 'study' || !!VIEWS[current].noFab);
  window.dispatchEvent(new CustomEvent('vn:route', { detail: current }));
  if (current !== 'write') { Write.full = false; document.body.classList.remove('write-full'); }
  if (TTS.supported) speechSynthesis.cancel();
  VIEWS[current].render();
  window.scrollTo(0, 0);
}
const go = v => { if (location.hash === '#' + v) route(); else location.hash = v; };
function updateBadges() {
  const due = Store.words.filter(isDue).length;
  $$('[data-nav="study"] .count').forEach(c => { c.textContent = due; c.classList.toggle('hidden', !due); });
}

/* =========================================================
   MÀN HÌNH: DANH SÁCH TỪ VỰNG
   ========================================================= */
const ListState = { q: '', filter: 'all', sort: 'new', tag: '', limit: 60 };
/* Giải thích các nhóm từ: Đến hạn ôn, Mới, Đang học, Đã thuộc, Đánh dấu */
function groupHelpHTML() {
  let open = false; try { open = localStorage.getItem('vn.grpHelp') === '1'; } catch { /* ignore */ }
  const s = Store.settings;
  return `<details class="card grp-help" id="grpHelp" ${open ? 'open' : ''}>
    <summary>${icon('help', 'sm')}<b>Các nhóm từ này là gì?</b><span class="muted small">Vì sao có và giúp gì cho việc học</span></summary>
    <p class="gh-intro">Ứng dụng dùng phương pháp <b>ôn tập ngắt quãng</b> (spaced repetition): mỗi từ được hẹn ôn lại <b>đúng lúc bạn sắp quên</b>.
      Nhớ tốt thì lần ôn sau cách xa hơn (1 ngày → 3 ngày → 1 tuần → vài tuần…), quên thì được ôn lại sớm.
      Mỗi lần bạn ôn bằng <i>Thẻ ghi nhớ, Trắc nghiệm, Gõ từ</i> hoặc <i>Nghe &amp; chép</i>, ứng dụng tự xếp từ vào các nhóm dưới đây.</p>
    <div class="gh-flow" aria-hidden="true"><span class="g-new">Mới</span>→<span class="g-learn">Đang học</span>→<span class="g-done">Đã thuộc</span></div>
    <dl class="gh-list">
      <div><dt><span class="gh-dot" style="--c:var(--primary)"></span>Mới</dt>
        <dd><b>Hình thành:</b> từ bạn vừa thêm vào sổ, chưa ôn lần nào.<br><b>Tác dụng:</b> cho biết còn bao nhiêu từ chưa học. Mỗi phiên “Đến hạn ôn + từ mới” chỉ lấy thêm tối đa <b>${s.newPerSession}</b> từ mới (đổi ở Cài đặt) để bạn không bị quá tải.</dd></div>
      <div><dt><span class="gh-dot" style="--c:var(--warn)"></span>Đang học</dt>
        <dd><b>Hình thành:</b> từ đã ôn ít nhất 1 lần nhưng chưa vững (lần ôn kế tiếp còn cách dưới 21 ngày).<br><b>Tác dụng:</b> đây là những từ bạn đang ghi nhớ, cần ôn đều đặn. Trả lời đúng thì khoảng cách ôn tăng dần, trả lời “Quên” thì từ quay lại ôn sau 10 phút.</dd></div>
      <div><dt><span class="gh-dot" style="--c:var(--danger)"></span>Đến hạn ôn</dt>
        <dd><b>Hình thành:</b> từ đã học mà <b>hôm nay đã tới ngày hẹn ôn</b> (hoặc đã quá hạn).<br><b>Tác dụng:</b> ôn đúng lúc này giúp nhớ lâu nhất với ít công sức nhất. Bấm ô <b>Cần ôn ngay</b> ở trên để ôn hết các từ này.</dd></div>
      <div><dt><span class="gh-dot" style="--c:var(--success)"></span>Đã thuộc</dt>
        <dd><b>Hình thành:</b> bạn trả lời đúng nhiều lần liên tiếp đến mức lần ôn sau cách <b>từ 21 ngày trở lên</b>, hoặc bạn tự bấm <b>Đánh dấu đã thuộc</b> trong chi tiết từ.<br><b>Tác dụng:</b> cho thấy thành quả. Từ đạt mốc 21 ngày vẫn được hẹn ôn rất thưa để không quên; từ bạn tự đánh dấu thì không hẹn ôn nữa (bỏ dấu để học lại).</dd></div>
      <div><dt><span class="gh-dot" style="--c:#eab308"></span>★ Đánh dấu</dt>
        <dd><b>Hình thành:</b> từ bạn bấm ngôi sao ☆ trên danh sách hoặc trong chi tiết từ.<br><b>Tác dụng:</b> gom những từ quan trọng, hay nhầm hoặc cần cho kỳ thi để ôn riêng: ở trang Học chọn <i>Học từ nào? → ★ Từ đã đánh dấu</i>.</dd></div>
    </dl>
    <p class="small muted">Một từ có thể vừa “Đang học” vừa “Đến hạn ôn”, hoặc vừa thuộc nhóm nào đó vừa được “★ Đánh dấu”. Chạm vào từng nhóm ở hàng trên để lọc danh sách.</p>
  </details>`;
}

function renderList() {
  const view = $('#view');
  const words = Store.words;
  if (!words.length) {
    view.innerHTML = `<div class="card empty">
      <div class="big">${icon('book', 'lg')}</div>
      <h3>Sổ từ vựng đang trống</h3>
      <p>Bắt đầu bằng cách thêm từ đầu tiên bạn muốn học, hoặc thử với vài từ mẫu.</p>
      <div class="row" style="justify-content:center">
        <button class="btn primary lg" data-act="add">${icon('plus')}Thêm từ đầu tiên</button>
        <button class="btn lg" data-act="sample">${icon('sparkle')}Dùng dữ liệu mẫu</button>
      </div>
      ${!Sync.connected() ? `<p class="small" style="margin-top:22px">Đã có dữ liệu trên Google Drive? <a href="#settings">Kết nối Google Drive</a> để tải về.</p>` : ''}
    </div>`;
    return;
  }
  const tags = allTags();
  view.innerHTML = `
    <div class="summary" id="summary"></div>
    <div class="toolbar">
      <div class="search">${icon('search')}<input class="input" id="q" type="search" placeholder="Tìm từ, nghĩa, ghi chú, ví dụ…" value="${esc(ListState.q)}" autocomplete="off"></div>
      <select class="input" id="sort" style="width:auto">
        ${[['new', 'Mới thêm'], ['old', 'Cũ nhất'], ['az', 'A → Z'], ['za', 'Z → A'], ['most', 'Học nhiều nhất'], ['least', 'Học ít nhất'], ['hard', 'Hay sai nhất'], ['due', 'Sắp đến hạn']]
          .map(([v, l]) => `<option value="${v}" ${ListState.sort === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select>
      ${tags.length ? `<select class="input" id="tagSel" style="width:auto"><option value="">Mọi chủ đề</option>${tags.map(t => `<option ${ListState.tag === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}
    </div>
    <div class="chips" id="chips"></div>
    ${groupHelpHTML()}
    <div class="word-list" id="wordList"></div>`;
  $('#grpHelp')?.addEventListener('toggle', e => { try { localStorage.setItem('vn.grpHelp', e.target.open ? '1' : '0'); } catch { /* ignore */ } });
  $('#q').addEventListener('input', e => { ListState.q = e.target.value; ListState.limit = 60; renderListItems(); });
  $('#sort').addEventListener('change', e => { ListState.sort = e.target.value; renderListItems(); });
  $('#tagSel')?.addEventListener('change', e => { ListState.tag = e.target.value; renderListItems(); });
  renderListItems();
}

function renderListItems() {
  if (current !== 'list') return;
  if (!$('#wordList')) { renderList(); return; }
  const words = Store.words;
  const cnt = { all: words.length, new: 0, learning: 0, mastered: 0, due: 0, starred: 0 };
  for (const w of words) { cnt[status(w)]++; if (isDue(w)) cnt.due++; if (w.starred) cnt.starred++; }
  const today = Store.data.log[dayKey()] || {};
  $('#summary').innerHTML = `
    <div class="card sum-tile"><div class="k">Tổng số từ</div><div class="v">${cnt.all}</div></div>
    <div class="card sum-tile"><div class="k">Đã thuộc</div><div class="v" style="color:var(--success)">${cnt.mastered}</div></div>
    <div class="card sum-tile"><div class="k">Hôm nay đã ôn</div><div class="v">${today.reviews || 0}<span class="muted small"> / ${Store.settings.dailyGoal}</span></div></div>
    <div class="card sum-tile cta" data-act="study-due"><div class="k">Cần ôn ngay</div><div class="v">${cnt.due + Math.min(cnt.new, Store.settings.newPerSession)} →</div></div>`;
  const chips = [['all', 'Tất cả'], ['due', 'Đến hạn ôn'], ['new', 'Mới'], ['learning', 'Đang học'], ['mastered', 'Đã thuộc'], ['starred', '★ Đánh dấu']];
  $('#chips').innerHTML = chips.map(([k, l]) => `<button class="chip ${ListState.filter === k ? 'active' : ''}" data-filter="${k}">${l} <span class="n">${cnt[k]}</span></button>`).join('');

  const q = normAns(ListState.q);
  let list = words.filter(w => {
    if (ListState.filter === 'due' && !isDue(w)) return false;
    if (['new', 'learning', 'mastered'].includes(ListState.filter) && status(w) !== ListState.filter) return false;
    if (ListState.filter === 'starred' && !w.starred) return false;
    if (ListState.tag && !splitList(w.tags).includes(ListState.tag)) return false;
    if (q) {
      const hay = [w.word, w.meaning, w.colloc, w.family, w.notes, w.synonyms, w.antonyms, w.related, w.origin, w.originUrl, w.tags, ...w.examples.map(e => e.en + ' ' + e.vi + ' ' + (e.gr || ''))].join(' ').toLowerCase();
      return hay.includes(q);
    }
    return true;
  });
  const S = ListState.sort;
  const acc = w => w.stats.reviews ? w.stats.correct / w.stats.reviews : 2;
  list.sort((a, b) =>
    S === 'old' ? a.createdAt - b.createdAt :
    S === 'az' ? a.word.localeCompare(b.word) :
    S === 'za' ? b.word.localeCompare(a.word) :
    S === 'most' ? b.stats.reviews - a.stats.reviews :
    S === 'least' ? a.stats.reviews - b.stats.reviews :
    S === 'hard' ? acc(a) - acc(b) || b.stats.wrong - a.stats.wrong :
    S === 'due' ? (status(a) === 'new' ? Infinity : a.srs.due) - (status(b) === 'new' ? Infinity : b.srs.due) :
    b.createdAt - a.createdAt);
  // Ưu tiên khớp chính xác ở đầu khi tìm kiếm
  if (q) list.sort((a, b) => (normAns(b.word).startsWith(q) ? 1 : 0) - (normAns(a.word).startsWith(q) ? 1 : 0));

  const shown = list.slice(0, ListState.limit);
  $('#wordList').innerHTML = shown.length ? shown.map(wordRow).join('') +
    (list.length > shown.length ? `<div class="list-foot"><button class="btn" data-act="more">Xem thêm (${list.length - shown.length} từ)</button></div>` : `<div class="list-foot">${list.length} từ</div>`)
    : `<div class="card empty"><h3>Không tìm thấy từ nào</h3><p>Thử từ khoá khác hoặc bỏ bộ lọc.</p>${ListState.q ? `<button class="btn primary" data-act="add-q">${icon('plus')}Thêm “${esc(ListState.q)}”</button>` : ''}</div>`;
}

function wordRow(w) {
  const st = status(w);
  const a = accuracy(w);
  return `<article class="card word-row" data-open="${w.id}">
    <div class="wr-main">
      <div class="wr-top"><span class="wr-word">${esc(w.word)}</span>${w.ipa ? `<span class="wr-ipa">${esc(w.ipa)}</span>` : ''}${posTag(w.pos)}${levelTag(w.level)}</div>
      <div class="wr-meaning">${esc(w.meaning.replace(/\n/g, ' · ')) || '<i>Chưa có nghĩa</i>'}</div>
    </div>
    <div class="wr-meta">
      ${isDue(w) ? '<span class="badge st-due">Đến hạn</span>' : `<span class="badge st-${st}">${STATUS_LABEL[st]}</span>`}
      <span class="wr-count" title="Số lần học · tỉ lệ đúng">${icon('repeat', 'sm')}${w.stats.reviews}${a !== null ? ` · ${a}%` : ''}</span>
    </div>
    <div class="wr-actions">
      ${speakBtn(w.word)}
      <button type="button" class="icon-btn ${w.starred ? 'on' : ''}" data-star="${w.id}" title="Đánh dấu" aria-label="Đánh dấu">${icon('star')}</button>
    </div>
  </article>`;
}

const SAMPLE_MORE = {
  resilient: { level: 'C1', family: 'resilience (n): khả năng phục hồi\nresiliently (adv): một cách kiên cường', colloc: 'resilient to/against something: chịu được, chống chọi được\nremarkably resilient: kiên cường đáng kể' },
  procrastinate: { level: 'C1', family: 'procrastination (n): sự trì hoãn\nprocrastinator (n): người hay trì hoãn', colloc: 'stop procrastinating: thôi trì hoãn' },
  meticulous: { level: 'C1', family: 'meticulously (adv): một cách tỉ mỉ', colloc: 'meticulous about/in something: tỉ mỉ về việc gì\nmeticulous attention to detail: chú ý tỉ mỉ đến từng chi tiết', related: 'resilient' },
  ubiquitous: { level: 'C2', family: 'ubiquity (n): sự có mặt khắp nơi' },
  negotiate: { level: 'B2', family: 'negotiation (n): cuộc đàm phán\nnegotiator (n): người đàm phán\nnegotiable (adj): có thể thương lượng', colloc: 'negotiate with somebody: đàm phán với ai\nnegotiate a deal / a price / a contract' }
};
function addSampleWords() {
  const S = [
    ['resilient', '/rɪˈzɪliənt/', 'adjective', 'kiên cường, mau phục hồi (sau khó khăn)', 'Dùng cho người, cộng đồng, nền kinh tế, vật liệu.\nresilient to/against something', 'tough, strong, adaptable', 'fragile, vulnerable',
      [['Children are often more resilient than adults.', 'Trẻ em thường kiên cường hơn người lớn.'], ['The economy has proved remarkably resilient.', 'Nền kinh tế đã chứng tỏ khả năng phục hồi đáng kể.']], 'IELTS, tính cách'],
    ['procrastinate', '/prəˈkræstɪneɪt/', 'verb', 'trì hoãn, chần chừ', 'Mang nghĩa tiêu cực. Danh từ: procrastination.', 'delay, put off, postpone', '',
      [['Stop procrastinating and start your homework.', 'Đừng trì hoãn nữa, bắt đầu làm bài tập đi.']], 'thói quen'],
    ['meticulous', '/məˈtɪkjələs/', 'adjective', 'tỉ mỉ, kỹ lưỡng', 'meticulous about/in something', 'careful, thorough, precise', 'careless, sloppy',
      [['She is meticulous about her work.', 'Cô ấy rất tỉ mỉ trong công việc.']], 'IELTS, tính cách'],
    ['take something for granted', '/teɪk ˈsʌmθɪŋ fə ˈɡrɑːntɪd/', 'idiom', 'coi là điều hiển nhiên (nên không trân trọng)', '', 'undervalue', 'appreciate',
      [['We often take our health for granted.', 'Chúng ta thường coi sức khỏe là điều hiển nhiên.']], 'thành ngữ'],
    ['ubiquitous', '/juːˈbɪkwɪtəs/', 'adjective', 'có mặt ở khắp nơi, rất phổ biến', 'Trang trọng; hay gặp trong bài viết học thuật.', 'everywhere, omnipresent, widespread', 'rare',
      [['Smartphones have become ubiquitous.', 'Điện thoại thông minh đã trở nên phổ biến khắp nơi.']], 'IELTS, công nghệ'],
    ['negotiate', '/nɪˈɡəʊʃieɪt/', 'verb', 'đàm phán, thương lượng', 'negotiate with somebody / negotiate a deal, a price', 'bargain, discuss', '',
      [['We negotiated a better price with the supplier.', 'Chúng tôi đã thương lượng được giá tốt hơn với nhà cung cấp.']], 'công việc']
  ];
  S.forEach(([word, ipa, pos, meaning, notes, synonyms, antonyms, ex, tags], i) => {
    const w = blankWord();
    Object.assign(w, { word, ipa, pos, meaning, notes, synonyms, antonyms, tags, examples: ex.map(([en, vi]) => ({ en, vi })), createdAt: Date.now() - i * 1000 }, SAMPLE_MORE[word] || {});
    Store.upsert(w, false);
  });
  Store.save();
  toast('Đã thêm 6 từ mẫu', 'success');
  renderList();
}

/* =========================================================
   CỬA SỔ: THÊM / SỬA TỪ
   ========================================================= */
let editing = null;
/* ---- Liên kết giữa các từ đã lưu ---- */
// Họ từ / kết hợp từ lưu mỗi dòng một mục, dạng “resilience (n): khả năng phục hồi” → lấy phần tiếng Anh ở đầu dòng
const lineHead = l => String(l).split(/\s*(?:\(|:|=|–|—| - )/)[0].trim();
const familyWords = text => String(text || '').split('\n').map(lineHead).filter(Boolean);
// Các từ trong sổ có liên quan tới w: ghi trong “Từ liên quan”, đồng nghĩa, trái nghĩa, họ từ + các từ khác nhắc tới w
function relatedSaved(w, src = w) {
  const out = new Map();
  const add = (x, why) => { if (x && x.id !== w.id) { const o = out.get(x.id) || { w: x, why: [] }; if (!o.why.includes(why)) o.why.push(why); out.set(x.id, o); } };
  const groups = [['liên quan', splitList(src.related)], ['đồng nghĩa', splitList(src.synonyms)], ['trái nghĩa', splitList(src.antonyms)], ['họ từ', familyWords(src.family)]];
  for (const [why, list] of groups) for (const t of list) add(Store.findByText(t, w.id), why);
  const me = normAns(src.word || w.word);
  if (me) for (const x of Store.words) {
    if (x.id === w.id) continue;
    if ([...splitList(x.related), ...splitList(x.synonyms), ...splitList(x.antonyms), ...familyWords(x.family)].some(t => normAns(t) === me)) add(x, 'nhắc tới từ này');
  }
  return [...out.values()];
}
const firstMeaning = w => String(w.meaning || '').split('\n').map(s => s.trim()).find(Boolean) || '';

function openEditor(id, preset = '') {
  const w = id ? structuredClone(Store.byId(id)) : Object.assign(blankWord(), { word: preset });
  if (!w) return;
  editing = w;
  const dlg = $('#editor');
  const others = Store.words.filter(x => x.id !== w.id).slice(0, 3000);
  dlg.innerHTML = `
  <form id="edForm" style="display:contents" autocomplete="off">
    <div class="dlg-head"><h2>${id ? 'Sửa từ vựng' : 'Thêm từ vựng mới'}</h2>
      <button type="button" class="icon-btn" data-close aria-label="Đóng">${icon('x')}</button></div>
    <div class="dlg-body">
      <div class="field">
        <label for="fWord">Từ vựng / cụm từ *</label>
        <div class="input-group">
          <input id="fWord" required value="${esc(w.word)}" placeholder="vd: resilient" autocapitalize="off" spellcheck="false">
          <button type="button" class="icon-btn speak" id="edSpeak" title="Nghe" aria-label="Nghe">${icon('vol')}</button>
          <button type="button" class="btn soft" id="edLookup">${icon('dict')}<span>Tra từ điển</span></button>
        </div>
        <div class="dup-warn" id="dupWarn"></div>
        <span class="hint">Bấm <b>Tra từ điển</b> rồi <b>Điền tự động</b> để lấy phiên âm, nghĩa, ví dụ, kết hợp từ, họ từ… Mọi ô đều sửa được.</span>
      </div>
      <div id="dictPanel" class="dict-panel hidden"></div>
      <div class="grid3">
        <div class="field"><label for="fIpa">Phiên âm</label>
          <input id="fIpa" value="${esc(w.ipa)}" placeholder="/rɪˈzɪliənt/" spellcheck="false"></div>
        <div class="field"><label for="fPos">Từ loại</label>
          <select id="fPos">${POS.map(([v, l]) => `<option value="${v}" ${w.pos === v ? 'selected' : ''}>${l}</option>`).join('')}
          ${w.pos && !POS.some(p => p[0] === w.pos) ? `<option selected value="${esc(w.pos)}">${esc(w.pos)}</option>` : ''}</select></div>
        <div class="field"><label for="fLevel">Cấp độ</label>
          <select id="fLevel" title="Cấp độ theo khung CEFR"><option value="">— Chưa rõ —</option>${LEVELS.map(l => `<option value="${l}" ${w.level === l ? 'selected' : ''}>${l} · ${LEVEL_NOTE[l]}</option>`).join('')}</select></div>
      </div>

      <section class="ed-sec">
        <h4 class="ed-h">${icon('image', 'sm')}Nghĩa &amp; hình ảnh <span class="req">*</span></h4>
        <p class="hint">Mỗi ô một nghĩa (nghĩa hay dùng nhất để đầu). Bấm ô vuông bên trái để gắn <b>hình minh hoạ cho từng nghĩa</b> — hình dùng chung với thẻ <i>Học qua hình ảnh, video</i> và hiện khi ôn tập.</p>
        <div class="mn-list" id="mnList"></div>
        <div><button type="button" class="btn sm" id="addMn">${icon('plus', 'sm')}Thêm nghĩa</button></div>
      </section>

      <section class="ed-sec">
        <h4 class="ed-h">${icon('book', 'sm')}Ví dụ</h4>
        <div class="ex-list" id="exList"></div>
        <div><button type="button" class="btn sm" id="addEx">${icon('plus', 'sm')}Thêm ví dụ</button></div>
      </section>

      <section class="ed-sec">
        <h4 class="ed-h">${icon('pen', 'sm')}Cách dùng</h4>
        <div class="field"><label for="fColloc">Kết hợp từ &amp; cụm từ thường gặp</label>
          <textarea id="fColloc" rows="2" placeholder="Mỗi dòng một mục, vd:&#10;resilient to stress: chịu được áp lực&#10;remarkably resilient">${esc(w.colloc)}</textarea></div>
        <div class="field"><label for="fFamily">Họ từ (các dạng khác của từ)</label>
          <textarea id="fFamily" rows="2" placeholder="Mỗi dòng một từ, vd:&#10;resilience (n): khả năng phục hồi&#10;resiliently (adv)">${esc(w.family)}</textarea></div>
        <div class="field"><label for="fNotes">Ghi chú &amp; mẹo nhớ</label>
          <textarea id="fNotes" rows="2" placeholder="Ngữ pháp đi kèm, lỗi hay gặp, sắc thái trang trọng/thân mật, mẹo nhớ…">${esc(w.notes)}</textarea></div>
      </section>

      <section class="ed-sec">
        <h4 class="ed-h">${icon('link', 'sm')}Từ liên quan</h4>
        <div class="grid2">
          <div class="field"><label for="fSyn">Từ đồng nghĩa</label>
            <input id="fSyn" value="${esc(w.synonyms)}" placeholder="cách nhau bằng dấu phẩy"></div>
          <div class="field"><label for="fAnt">Từ trái nghĩa</label>
            <input id="fAnt" value="${esc(w.antonyms)}" placeholder="cách nhau bằng dấu phẩy"></div>
        </div>
        <div class="field"><label for="fRelated">Liên kết với từ đã lưu</label>
          <input id="fRelated" value="${esc(w.related)}" placeholder="Gõ để chọn từ trong sổ, cách nhau bằng dấu phẩy" list="wordList" autocapitalize="off" spellcheck="false">
          <datalist id="wordList">${others.map(x => `<option value="${esc(x.word)}">${esc(firstMeaning(x).slice(0, 60))}</option>`).join('')}</datalist>
          <div class="rel-box" id="relBox"></div></div>
      </section>

      <section class="ed-sec">
        <h4 class="ed-h">${icon('file', 'sm')}Nguồn gốc của từ <span class="ed-opt">tuỳ chọn</span></h4>
        <p class="hint" style="margin:0 0 8px">Lưu lại nơi bạn gặp từ này: dán đoạn văn bản (bài báo, sách, phụ đề, bài học…) và/hoặc đường link. Khi xem từ, bấm <b>Nguồn gốc của từ</b> để đọc lại đúng ngữ cảnh, từ cần học được tô sáng.</p>
        <div class="field"><label for="fOrigin">Đoạn văn bản chứa từ</label>
          <textarea id="fOrigin" rows="3" maxlength="${ORIGIN_MAX}" placeholder="Gõ hoặc dán (Ctrl+V) câu / đoạn văn có từ này">${esc(w.origin)}</textarea>
          <div class="or-tools"><button type="button" class="mini" id="orPaste">${icon('file', 'sm')}Dán từ bộ nhớ tạm</button><span class="muted small" id="orCount"></span></div></div>
        <div class="field"><label for="fOriginUrl">Đường link nguồn</label>
          <textarea id="fOriginUrl" rows="1" placeholder="https://… (mỗi dòng một link)" autocapitalize="off" spellcheck="false" inputmode="url">${esc(w.originUrl)}</textarea>
          <span class="hint" id="orUrlHint"></span></div>
      </section>

      <div class="field"><label for="fTags">Chủ đề / nhãn</label>
        <input id="fTags" value="${esc(w.tags)}" placeholder="vd: IELTS, công việc, du lịch" list="tagList">
        <datalist id="tagList">${allTags().map(t => `<option value="${esc(t)}">`).join('')}</datalist>
        <span class="hint">Dùng để lọc và học theo chủ đề.</span></div>
    </div>
    <div class="dlg-foot">
      ${id ? `<button type="button" class="btn danger" id="edDelete">${icon('trash', 'sm')}Xoá</button>` : `<label class="row small muted" style="gap:6px"><input type="checkbox" id="edAgain"> Thêm tiếp từ khác</label>`}
      <span class="spacer"></span>
      <button type="button" class="btn" data-close>Huỷ</button>
      <button type="submit" class="btn primary">${icon('check', 'sm')}Lưu</button>
    </div>
  </form>`;
  // Nghĩa: mỗi dòng một ô, kèm hình đã gắn cho nghĩa đó
  const lines = w.meaning.split('\n').map(x => x.trim()).filter(Boolean);
  const pics = w.pics || [];
  lines.forEach((t, i) => addMeaningRow(t, pics.find(p => p.sense === t) || pics.find(p => p.i === i && !lines.includes(p.sense)) || null));
  if (!lines.length) addMeaningRow();
  w.examples.forEach(e => addExampleRow(e.en, e.vi, e.gr));
  if (!w.examples.length) addExampleRow();
  const fWord = $('#fWord');
  const checkDup = () => {
    const d = fWord.value.trim() && Store.findByText(fWord.value, w.id);
    const el = $('#dupWarn');
    el.classList.toggle('show', !!d);
    el.innerHTML = d ? `⚠ Từ này đã có trong sổ: <a href="#" data-open-dup="${d.id}">mở từ đã lưu</a>` : '';
  };
  fWord.addEventListener('input', () => { checkDup(); renderRelBox(); });
  fWord.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doLookup(); } });
  $('#edSpeak').onclick = () => TTS.speak(fWord.value);
  $('#edLookup').onclick = doLookup;
  $('#addMn').onclick = () => addMeaningRow('', null, true);
  $('#addEx').onclick = () => { addExampleRow(); $('#exList .ex-row:last-child .ex-en').focus(); };
  for (const sel of ['#fRelated', '#fSyn', '#fAnt', '#fFamily']) $(sel).addEventListener('input', renderRelBox);
  $('#relBox').onclick = e => {
    const add = e.target.closest('[data-rel-add]'), del = e.target.closest('[data-rel-del]');
    if (add) { const cur = splitList($('#fRelated').value); if (!cur.some(t => normAns(t) === normAns(add.dataset.relAdd))) $('#fRelated').value = [...cur, add.dataset.relAdd].join(', '); renderRelBox(); }
    if (del) { $('#fRelated').value = splitList($('#fRelated').value).filter(t => t !== del.dataset.relDel).join(', '); renderRelBox(); }
  };
  $('#edForm').onsubmit = e => { e.preventDefault(); saveEditor(); };
  $('#edDelete')?.addEventListener('click', () => { if (confirmDelete(w.id)) dlg.close(); });
  $('#dupWarn').addEventListener('click', e => {
    const a = e.target.closest('[data-open-dup]'); if (!a) return;
    e.preventDefault(); dlg.close(); openDetail(a.dataset.openDup);
  });
  bindOriginEditor();
  checkDup(); renderRelBox();
  dlg.showModal();
  $$('#editor textarea').forEach(autoGrow);
  if (!id || preset) setTimeout(() => (preset ? $('#mnList .mn-text') : fWord).focus(), 50);
}
// Ô Nguồn gốc: đếm ký tự, kiểm tra link, nút dán từ bộ nhớ tạm (link → ô link, chữ → ô đoạn văn)
function bindOriginEditor() {
  const ta = $('#fOrigin'), url = $('#fOriginUrl');
  const count = () => { const n = ta.value.length; $('#orCount').textContent = n ? `${n.toLocaleString('vi-VN')} / ${ORIGIN_MAX.toLocaleString('vi-VN')} ký tự` : ''; };
  const check = () => {
    const lines = url.value.split('\n').map(x => x.trim()).filter(Boolean), bad = lines.filter(x => !fixUrl(x));
    $('#orUrlHint').textContent = bad.length ? `⚠ Không phải đường link: ${bad.slice(0, 2).join(', ')}${bad.length > 2 ? '…' : ''} (sẽ bị bỏ khi lưu)` : lines.length ? `${lines.length} link` : '';
    $('#orUrlHint').classList.toggle('warn', !!bad.length);
  };
  ta.addEventListener('input', () => { count(); autoGrow(ta); });
  url.addEventListener('input', () => { check(); autoGrow(url); });
  $('#orPaste').onclick = async () => {
    let t = '';
    try { t = (await navigator.clipboard.readText()).trim(); } catch { /* bị chặn */ }
    if (!t) { toast('Không đọc được bộ nhớ tạm. Hãy bấm vào ô rồi nhấn Ctrl+V (điện thoại: giữ ngón tay → Dán).'); ta.focus(); return; }
    if (fixUrl(t) && !/\s/.test(t)) { url.value = (url.value.trim() ? url.value.trim() + '\n' : '') + t; check(); autoGrow(url); toast('Đã dán vào ô link'); }
    else { ta.value = (ta.value.trim() ? ta.value.trim() + '\n\n' : '') + t; ta.value = ta.value.slice(0, ORIGIN_MAX); count(); autoGrow(ta); toast('Đã dán đoạn văn'); }
  };
  count(); check();
}
// Chuẩn hoá một link: thêm https:// nếu thiếu; trả về '' nếu không phải link
function fixUrl(s) {
  s = String(s || '').trim(); if (!s || /\s/.test(s)) return '';
  if (/^www\.|^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(s) && !/^[a-z]+:/i.test(s)) s = 'https://' + s;
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : ''; } catch { return ''; }
}
const originLinks = s => [...new Set(String(s || '').split('\n').map(fixUrl).filter(Boolean))];
function autoGrow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 320) + 'px'; }
// Ô “Từ liên quan”: từ có trong sổ thành thẻ liên kết; gợi ý các từ trong sổ trùng với đồng nghĩa / trái nghĩa / họ từ / đã nhắc tới từ này
function renderRelBox() {
  const box = $('#relBox'); if (!box) return;
  const cur = { id: editing.id, word: $('#fWord').value, related: $('#fRelated').value, synonyms: $('#fSyn').value, antonyms: $('#fAnt').value, family: $('#fFamily').value };
  const chosen = splitList(cur.related);
  const chips = chosen.map(t => { const x = Store.findByText(t, cur.id);
    return `<span class="rel-chip ${x ? 'in' : 'out'}" title="${x ? esc(firstMeaning(x)) : 'Chưa có trong sổ'}">${x ? icon('check', 'sm') : ''}${esc(t)}<button type="button" data-rel-del="${esc(t)}" aria-label="Bỏ ${esc(t)}">×</button></span>`; }).join('');
  const sugg = relatedSaved(cur, cur).filter(o => !chosen.some(t => normAns(t) === normAns(o.w.word))).slice(0, 8);
  box.innerHTML = (chips ? `<div>${chips}</div>` : '') +
    (sugg.length ? `<div class="small muted rel-sugg">Gợi ý từ trong sổ: ${sugg.map(o => `<button type="button" class="syn" data-rel-add="${esc(o.w.word)}" title="${esc(o.why.join(', '))} · ${esc(firstMeaning(o.w))}">+ ${esc(o.w.word)}</button>`).join('')}</div>` : '');
}
/* ---- Ô nghĩa (kèm hình minh hoạ cho nghĩa đó) ---- */
function addMeaningRow(text = '', pic = null, focus = false, after = null) {
  const row = document.createElement('div');
  row.className = 'mn-row';
  row._pic = pic ? { ...pic } : null;
  row.innerHTML = `
    <button type="button" class="mn-pic" data-mn-pic title="Chọn hình minh hoạ cho nghĩa này"></button>
    <span class="mn-no"></span>
    <textarea class="mn-text" rows="1" placeholder="Nghĩa tiếng Việt, vd: (adj) kiên cường, mau phục hồi">${esc(text)}</textarea>
    <div class="mn-acts">
      <button type="button" class="icon-btn sm" data-mn-up title="Đưa lên trên" aria-label="Đưa nghĩa lên trên">↑</button>
      <button type="button" class="icon-btn sm" data-mn-del title="Xoá nghĩa" aria-label="Xoá nghĩa">${icon('x')}</button>
    </div>`;
  const ta = row.querySelector('.mn-text');
  ta.addEventListener('input', () => autoGrow(ta));
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); addMeaningRow('', null, true, row); }
    if (e.key === 'Backspace' && !ta.value && $$('#mnList .mn-row').length > 1) { e.preventDefault(); const prev = row.previousElementSibling || row.nextElementSibling; row.remove(); numberMeanings(); prev?.querySelector('.mn-text').focus(); }
  });
  // Dán nhiều dòng → mỗi dòng một nghĩa
  ta.addEventListener('paste', e => {
    const t = e.clipboardData?.getData('text/plain') || '';
    const parts = t.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    if (parts.length < 2) return;
    e.preventDefault();
    ta.value = (ta.value + parts[0]).trim(); autoGrow(ta);
    let last = row; for (const x of parts.slice(1)) last = addMeaningRow(x, null, false, last);
  });
  row.querySelector('[data-mn-del]').onclick = () => {
    if (row._pic && !confirm('Xoá nghĩa này cùng hình đã gắn?')) return;
    if ($$('#mnList .mn-row').length > 1) row.remove(); else { ta.value = ''; row._pic = null; paintMeaningPic(row); }
    numberMeanings();
  };
  row.querySelector('[data-mn-up]').onclick = () => { const p = row.previousElementSibling; if (p) { row.parentNode.insertBefore(row, p); numberMeanings(); } };
  row.querySelector('[data-mn-pic]').onclick = () => {
    const i = $$('#mnList .mn-row').indexOf(row);
    const sense = ta.value.trim();
    if (!sense) { toast('Hãy nhập nghĩa trước khi chọn hình'); ta.focus(); return; }
    if (typeof visOpenPicker !== 'function') return;
    visOpenPicker(i, { word: $('#fWord').value.trim() || 'từ mới', sense, cur: () => row._pic,
      apply: p => { row._pic = p ? { ...p } : null; paintMeaningPic(row); } });
  };
  paintMeaningPic(row);
  const list = $('#mnList');
  if (after && after.parentNode === list) after.after(row); else list.appendChild(row);
  numberMeanings();
  if (focus) ta.focus();
  if (text) requestAnimationFrame(() => autoGrow(ta));
  return row;
}
function paintMeaningPic(row) {
  const b = row.querySelector('.mn-pic'), p = row._pic;
  b.classList.toggle('has', !!p);
  b.innerHTML = p ? `<img src="${esc(p.thumb || p.url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `${icon('image')}<span>Hình</span>`;
  b.title = p ? 'Đổi / bỏ hình của nghĩa này' + (p.src ? ` (nguồn: ${p.src})` : '') : 'Chọn hình minh hoạ cho nghĩa này';
}
function numberMeanings() { $$('#mnList .mn-row').forEach((r, i) => { r.querySelector('.mn-no').textContent = i + 1; }); }
const editorMeanings = () => $$('#mnList .mn-text').map(t => t.value.trim()).filter(Boolean);
// Thêm một nghĩa (từ bảng tra từ điển): điền vào ô trống cuối cùng nếu có
function putMeaning(text) {
  if (editorMeanings().some(t => normAns(t) === normAns(text))) return;
  const empty = $$('#mnList .mn-row').find(r => !r.querySelector('.mn-text').value.trim());
  if (empty) { const ta = empty.querySelector('.mn-text'); ta.value = text; autoGrow(ta); } else addMeaningRow(text);
}

function addExampleRow(en = '', vi = '', gr = '') {
  const row = document.createElement('div');
  row.className = 'ex-row';
  row.innerHTML = `
    <textarea class="ex-en" rows="1" placeholder="Câu ví dụ tiếng Anh">${esc(en)}</textarea>
    <div class="ex-actions">
      <button type="button" class="icon-btn speak" data-ex-speak title="Nghe câu" aria-label="Nghe câu">${icon('vol')}</button>
      <button type="button" class="icon-btn" data-ex-del title="Xoá ví dụ" aria-label="Xoá ví dụ">${icon('x')}</button>
    </div>
    <input class="ex-vi" placeholder="Dịch nghĩa (tuỳ chọn)" value="${esc(vi)}">
    <div class="ex-gr-wrap">
      <div class="ex-gr-head"><span>${icon('book', 'sm')}Phân tích ngữ pháp</span>
        <button type="button" class="mini" data-ex-gr title="Tạo bản nháp phân tích từ câu ví dụ">${icon('sparkle', 'sm')}Gợi ý</button></div>
      <textarea class="ex-gr" rows="2" placeholder="Các điểm ngữ pháp dùng với từ/cụm từ này trong câu: dạng từ, vị trí, cấu trúc đi kèm, thì…">${esc(gr)}</textarea>
    </div>`;
  row.querySelector('[data-ex-speak]').onclick = () => TTS.speak(row.querySelector('.ex-en').value);
  row.querySelector('[data-ex-del]').onclick = () => row.remove();
  row.querySelector('[data-ex-gr]').onclick = () => {
    const en = row.querySelector('.ex-en').value.trim(), word = $('#fWord').value.trim();
    if (!en || !word) { toast('Hãy nhập từ vựng và câu ví dụ trước'); (word ? row.querySelector('.ex-en') : $('#fWord')).focus(); return; }
    const ta = row.querySelector('.ex-gr');
    if (ta.value.trim() && !confirm('Thay phần phân tích hiện có bằng bản gợi ý?')) return;
    ta.value = analyzeGrammar(word, $('#fPos').value, en);
    ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px';
    toast('Đã tạo bản nháp. Hãy đọc lại và chỉnh cho đúng.');
  };
  $('#exList').appendChild(row);
}

const AI_DICT_NOTE = { no_key: 'quản trị viên chưa bật AI', off: 'quản trị viên đang tắt AI', not_allowed: 'tài khoản chưa được cấp quyền dùng AI', limit: 'đã hết số từ tra bằng AI hôm nay' };
async function doLookup() {
  const word = $('#fWord').value.trim();
  const panel = $('#dictPanel');
  if (!word) { $('#fWord').focus(); return; }
  panel.classList.remove('hidden');
  const loading = t => `<div class="dict-loading"><span class="spin" aria-hidden="true"></span><span>${t}</span></div>`;
  panel.innerHTML = loading(`Đang tra “${esc(word)}”…`);
  const same = () => $('#fWord')?.value.trim() === word && !panel.classList.contains('hidden');
  const D = await dictFetch(word);
  if (!same()) return;   // người dùng đã đổi từ khác hoặc đóng bảng
  if (!D) {
    // Trang không chạy trên server của ứng dụng (vd chạy thử bằng dev-server.py) → từ điển Anh–Anh dự phòng
    await renderEnDict(panel, word, `<div class="dict-note">${icon('ext', 'sm')}Từ điển Anh–Việt chỉ hoạt động khi trang chạy trên server của ứng dụng. Bên dưới là từ điển Anh–Anh dự phòng.</div>`);
    return;
  }
  if (D.error) {
    panel.innerHTML = `<div class="row"><span style="color:var(--danger)">${esc(D.error)}</span><span class="spacer"></span><button type="button" class="icon-btn" data-dclose aria-label="Đóng">${icon('x')}</button></div>${dictLinks(word)}`;
    panel.querySelector('[data-dclose]').onclick = () => panel.classList.add('hidden');
    return;
  }
  const st = D.ai?.state;
  const show = (sources, aiLine, pending = false) => {
    const M = mergeAll(word, sources);
    if (M.found) { renderDict(panel, M, word, aiLine); return; }
    if (pending) { panel.innerHTML = loading(`Nguồn mở chưa có “${esc(word)}”. AI đang soạn mục từ…`); return; }
    panel.innerHTML = `<div class="row"><span class="muted">Không tìm thấy “${esc(word)}”${st && st !== 'ready' && st !== 'can' ? ` (AI bổ sung: ${AI_DICT_NOTE[st] || 'chưa dùng được'})` : ''}.</span><span class="spacer"></span><button type="button" class="icon-btn" data-dclose aria-label="Đóng">${icon('x')}</button></div>
      <div class="small muted" style="margin-top:6px">Kiểm tra lại chính tả, hoặc tra ở các trang sau:</div>${dictLinks(word)}`;
    panel.querySelector('[data-dclose]').onclick = () => panel.classList.add('hidden');
  };
  if (st !== 'can') { show(D.sources, st && st !== 'ready' ? `<span class="muted">AI bổ sung: ${AI_DICT_NOTE[st] || 'chưa dùng được'}.</span>` : ''); return; }
  show(D.sources, `<span class="spin sm" aria-hidden="true"></span> AI đang soạn thêm nghĩa tiếng Việt, ví dụ và ghi chú…`, true);
  const A = await dictAiFetch(word);
  if (!same()) return;
  if (A.error) { show(D.sources, `<span style="color:var(--danger)">${esc(A.error)}</span>`); return; }
  show([...D.sources, A.source], `${icon('sparkle', 'sm')} Đã thêm mục do AI soạn${Number.isFinite(A.left) ? ` · hôm nay còn tra được ${A.left} từ mới bằng AI` : ''}.`);
}
function renderDict(panel, v, word, aiLine = '') {
  const nSrc = v.sources.filter(r => r.found).length;
  const senses = v.senses.slice(0, 5).map(s => ({ ...s, items: s.items.slice(0, 6) }));
  const flat = [];
  senses.forEach((s, si) => s.items.forEach((m, mi) => { m.key = si + '.' + mi; m.pos = s.pos; flat.push(m); }));
  const getM = k => flat.find(m => m.key === k);
  const meaningLine = (m, withPos) => (withPos && m.pos ? `(${POS_SHORT[m.pos] || m.pos}) ` : '') + m.main + (m.alt ? '; ' + m.alt : '');
  const multiPos = senses.length > 1;
  const sname = s => DICT_SRC[s].name.replace(/\.(com|net)$/, '');
  const tag = s => `<span class="dtag t-${s}" title="Nguồn: ${DICT_SRC[s].name}">${sname(s)}</span>`;
  const badge = m => `<span class="dagree ${m.srcs.size >= 2 ? 'hi' : ''}" title="Câu chữ theo ${DICT_SRC[m.textSrc].name}">${nSrc > 1 ? `${m.srcs.size}/${nSrc} · ` : ''}${v.order.filter(s => m.srcs.has(s)).map(sname).join(' · ')}</span>`;
  // Mỗi trang góp bao nhiêu mục vào phần đang hiển thị
  const contrib = Object.fromEntries(v.order.map(s => [s, 0]));
  flat.forEach(m => m.srcs.forEach(s => contrib[s]++));
  [...v.phrases.slice(0, 6), ...v.defsEn, ...v.colloc, ...v.notes].forEach(x => contrib[x.src]++);
  const srcLine = [...v.sources].sort((a, b) => DICT_ORDER.indexOf(a.src) - DICT_ORDER.indexOf(b.src)).map(r => { const t = `title="${r.found ? 'Có kết quả' : r.ok ? 'Không có từ này' : 'Không đọc được nguồn này'}"`;
    return r.url ? `<a class="dsrc ${r.found ? 'ok' : 'no'}" href="${esc(r.url)}" target="_blank" rel="noopener" ${t}>${DICT_SRC[r.src].name}</a>` : `<span class="dsrc ${r.found ? 'ok' : 'no'}" ${t}>${DICT_SRC[r.src].name}${r.model ? ` <span class="small muted">(${esc(r.model.replace(/^claude-/, '').replace(/-(\d)-(\d)$/, ' $1.$2'))})</span>` : ''}</span>`; }).join('');
  panel.innerHTML = `
    <div class="row">
      <h4>${esc(v.word)}</h4>${v.ipa ? `<span class="muted">${esc(v.ipa)}</span>` : ''}${levelTag(v.level)}
      ${speakBtn(v.word)}${v.audio ? `<button type="button" class="icon-btn speak" id="dAudio" title="Nghe bản ghi âm người bản xứ">${icon('headphones')}</button>` : ''}
      <span class="spacer"></span>
      <button type="button" class="btn sm primary" id="dFill">${icon('sparkle', 'sm')}Điền tự động</button>
      <button type="button" class="icon-btn" id="dClose" aria-label="Đóng">${icon('x')}</button>
    </div>
    <div class="dict-srcs" style="margin-top:6px"><span class="small muted">Tổng hợp từ:</span>${srcLine}</div>
    ${aiLine ? `<div class="small dict-ai" style="margin-top:4px">${aiLine}</div>` : ''}
    ${nSrc > 1 ? `<div class="small muted" style="margin-top:4px">Đóng góp: ${v.order.map(s => `${DICT_SRC[s].name} <b>${contrib[s]}</b> mục`).join(' · ')}${v.ipaSrcs?.length ? ` · phiên âm theo ${v.ipaSrcs.map(s => DICT_SRC[s].name).join(', ')}` : ''}</div>` : ''}
    <div class="small muted" style="margin-top:2px">Nghĩa được nhiều nguồn cùng nêu xếp trước; các mục còn lại xếp xen kẽ giữa các nguồn. Bấm <b>+ Nghĩa</b> / <b>+ Ví dụ</b> / <b>+ Kết hợp</b>… để chèn vào ô tương ứng, hoặc <b>Điền tự động</b> để điền các ô còn trống.</div>
    ${senses.length ? '' : v.summary ? `<div class="dict-meaning">${esc(v.summary)}</div>` : ''}
    ${senses.map(s => `<div class="dict-meaning"><span class="pos vd">${esc(s.posVi)}</span>
      ${s.items.map(m => `<div class="dict-def"><div class="txt"><b>${esc(m.main)}</b>${m.alt ? `<span class="muted">; ${esc(m.alt)}</span>` : ''} ${badge(m)}
          ${m.expl ? `<div class="expl">${esc(m.expl)} ${nSrc > 1 ? tag(m.explSrc) : ''}</div>` : ''}
          ${m.examples.slice(0, 2).map((e, ei) => `<div class="ex">“${esc(e.en)}”${e.vi ? ` <span class="vi">— ${esc(e.vi)}</span>` : ''} ${nSrc > 1 ? tag(e.src) : ''}
            <button type="button" class="mini" data-de="${m.key}.${ei}">+ Ví dụ</button></div>`).join('')}</div>
        <div class="btns"><button type="button" class="mini" data-dm="${m.key}">+ Nghĩa</button></div></div>`).join('')}
    </div>`).join('')}
    ${v.defsEn.length ? `<div class="dict-meaning"><span class="pos vd">Định nghĩa tiếng Anh</span>
      ${v.defsEn.map((d, i) => `<div class="dict-def"><div class="txt">${d.pos ? `<span class="pos">${esc(POS_SHORT[d.pos] || d.pos)}</span> ` : ''}${esc(d.def)} ${tag(d.src)}</div>
        <div class="btns"><button type="button" class="mini" data-dd="${i}">+ Ghi chú</button></div></div>`).join('')}</div>` : ''}
    ${v.phrases.length ? `<div class="dict-meaning"><span class="pos vd">Cụm từ &amp; thành ngữ</span>
      ${v.phrases.slice(0, 6).map((p, i) => `<div class="dict-def"><div class="txt"><b>${esc(p.text)}</b>${p.label ? ` <span class="pos">${esc(p.label)}</span>` : ''} ${tag(p.src)}<div class="expl">${esc(p.mean)}</div></div>
        <div class="btns"><button type="button" class="mini" data-dp="${i}">+ Kết hợp</button></div></div>`).join('')}</div>` : ''}
    ${v.colloc.length ? `<div class="dict-meaning"><span class="pos vd">Kết hợp từ thường gặp</span>
      ${v.colloc.map((c, i) => `<div class="dict-def"><div class="txt"><b>${esc(c.label)}</b> ${esc(c.words)} ${tag(c.src)}${c.ex ? `<div class="ex">“${esc(c.ex)}”</div>` : ''}</div>
        <div class="btns"><button type="button" class="mini" data-dc="${i}">+ Kết hợp</button></div></div>`).join('')}</div>` : ''}
    ${v.family.length ? `<div class="dict-meaning"><span class="pos vd">Họ từ</span>
      ${v.family.map((f, i) => `<div class="dict-def"><div class="txt"><b>${esc(f.word)}</b>${f.pos ? ` <span class="pos">${esc(POS_SHORT[f.pos] || f.pos)}</span>` : ''} ${esc(f.vi)} ${tag(f.src)}${Store.findByText(f.word) ? ' <span class="small" style="color:var(--success)">✓ có trong sổ</span>' : ''}</div>
        <div class="btns"><button type="button" class="mini" data-df="${i}">+ Họ từ</button></div></div>`).join('')}</div>` : ''}
    ${v.notes.length ? `<div class="dict-meaning"><span class="pos vd">Lưu ý sử dụng</span>
      ${v.notes.map((n, i) => `<div class="dict-def"><div class="txt">${esc(n.text)} ${tag(n.src)}</div><div class="btns"><button type="button" class="mini" data-dn="${i}">+ Ghi chú</button></div></div>`).join('')}</div>` : ''}
    ${v.synonyms.length ? `<div style="margin-top:10px"><b class="small">Đồng nghĩa:</b> ${v.synonyms.map(s => `<button type="button" class="syn" data-dsyn="${esc(s)}">+ ${esc(s)}</button>`).join('')}</div>` : ''}
    ${v.antonyms.length ? `<div style="margin-top:6px"><b class="small">Trái nghĩa:</b> ${v.antonyms.map(s => `<button type="button" class="syn" data-dant="${esc(s)}">+ ${esc(s)}</button>`).join('')}</div>` : ''}
    <div class="small muted dict-credit">${DICT_CREDIT}</div>
    ${dictLinks(word)}`;
  $('#dClose').onclick = () => panel.classList.add('hidden');
  $('#dAudio')?.addEventListener('click', () => new Audio(v.audio).play().catch(() => toast('Không phát được âm thanh', 'error')));
  const addList = (sel, val) => { const cur = splitList($(sel).value); if (!cur.includes(val)) $(sel).value = [...cur, val].join(', '); };
  const hasEx = () => $$('#exList .ex-en').some(t => t.value.trim());
  const collocLine = c => c.words ? `${c.label}: ${c.words}` : c.label + (c.ex ? ` – ${c.ex}` : '');
  const phraseLine = p => `${p.text}${p.label ? ` (${p.label})` : ''}: ${p.mean}`;
  const familyLine = f => `${f.word}${f.pos ? ` (${POS_SHORT[f.pos] || f.pos})` : ''}${f.vi ? ': ' + f.vi : ''}`;
  const grow = sel => autoGrow($(sel));
  panel.onclick = e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.dm) putMeaning(meaningLine(getM(d.dm), multiPos));
    else if (d.de) { const [si, mi, ei] = d.de.split('.'); const ex = getM(si + '.' + mi).examples[+ei]; addExampleRow(ex.en, ex.vi); cleanEmptyExamples(); }
    else if (d.dp) { appendLine($('#fColloc'), phraseLine(v.phrases[+d.dp])); grow('#fColloc'); }
    else if (d.dn) { appendLine($('#fNotes'), v.notes[+d.dn].text); grow('#fNotes'); }
    else if (d.dd) { appendLine($('#fNotes'), v.defsEn[+d.dd].def); grow('#fNotes'); }
    else if (d.dc) { appendLine($('#fColloc'), collocLine(v.colloc[+d.dc])); grow('#fColloc'); }
    else if (d.df) { appendLine($('#fFamily'), familyLine(v.family[+d.df])); grow('#fFamily'); renderRelBox(); }
    else if (d.dsyn) { addList('#fSyn', d.dsyn); renderRelBox(); }
    else if (d.dant) { addList('#fAnt', d.dant); renderRelBox(); }
    else return;
    b.disabled = true;
  };
  $('#dFill').onclick = () => {
    if (!$('#fIpa').value.trim() && v.ipa) $('#fIpa').value = v.ipa;
    if (!$('#fPos').value && senses[0]?.pos && POS.some(x => x[0] === senses[0].pos)) $('#fPos').value = senses[0].pos;
    if (!$('#fLevel').value && v.level) $('#fLevel').value = v.level;
    // Nghĩa: lấy các nghĩa được nhiều nguồn xác nhận nhất (tối đa 5), giữ thứ tự từ loại
    const best = senses.flatMap(s => s.items.slice(0, 3)).sort((a, b) => b.srcs.size - a.srcs.size || a.key - b.key).slice(0, 5);
    const picked = flat.filter(m => best.includes(m));
    if (!editorMeanings().length) (picked.length ? picked.map(m => meaningLine(m, multiPos)) : [v.summary].filter(Boolean)).forEach(putMeaning);
    if (!$('#fColloc').value.trim()) $('#fColloc').value = [...v.colloc.slice(0, 3).map(collocLine), ...v.phrases.slice(0, 3).map(phraseLine)].join('\n');
    if (!$('#fFamily').value.trim()) $('#fFamily').value = v.family.slice(0, 5).map(familyLine).join('\n');
    if (!$('#fNotes').value.trim()) $('#fNotes').value = v.notes.slice(0, 3).map(n => n.text).join('\n');
    if (!$('#fSyn').value.trim() && v.synonyms.length) $('#fSyn').value = v.synonyms.slice(0, 6).join(', ');
    if (!$('#fAnt').value.trim() && v.antonyms.length) $('#fAnt').value = v.antonyms.slice(0, 4).join(', ');
    if (!hasEx()) {
      // 2 ví dụ có bản dịch, ưu tiên lấy từ 2 nguồn khác nhau
      const exs = picked.flatMap(m => m.examples).sort((a, b) => (b.vi ? 1 : 0) - (a.vi ? 1 : 0) || a.k - b.k);
      const two = []; for (const e of exs) if (two.length < 2 && !two.some(x => x.src === e.src)) two.push(e);
      for (const e of exs) if (two.length < 2 && !two.includes(e)) two.push(e);
      two.forEach(ex => addExampleRow(ex.en, ex.vi)); cleanEmptyExamples();
    }
    ['#fColloc', '#fFamily', '#fNotes'].forEach(grow); renderRelBox();
    toast(`Đã điền thông tin tổng hợp từ ${nSrc} nguồn. Hãy kiểm tra lại, rồi gắn hình cho từng nghĩa nếu muốn!`, 'success');
  };
}
async function renderEnDict(panel, word, note = '') {
  let d;
  try { d = await lookupWord(word); }
  catch (e) { panel.innerHTML = `${note}<span style="color:var(--danger)">Không tra được (kiểm tra kết nối mạng).</span>${dictLinks(word)}`; return; }
  if (!d) { panel.innerHTML = `${note}<span class="muted">Từ điển dự phòng không có “${esc(word)}”. Thử tra ở các trang sau:</span>${dictLinks(word)}`; return; }
  const meanings = d.meanings.slice(0, 5);
  panel.innerHTML = `${note}
    <div class="row">
      <h4>${esc(d.word)}</h4><span class="muted">${esc(d.ipa)}</span>
      ${d.audio ? `<button type="button" class="icon-btn speak" id="dAudio" title="Nghe bản ghi âm người bản xứ">${icon('headphones')}</button>` : ''}
      <span class="spacer"></span>
      <button type="button" class="btn sm primary" id="dFill">${icon('sparkle', 'sm')}Điền tự động</button>
      <button type="button" class="icon-btn" id="dClose" aria-label="Đóng">${icon('x')}</button>
    </div>
    <div class="small muted" style="margin-top:4px">Định nghĩa Anh–Anh. Bấm <b>+ Nghĩa</b>/<b>+ Ví dụ</b> để chèn vào ô tương ứng.</div>
    ${meanings.map((m, mi) => `<div class="dict-meaning">${posTag(m.pos)}
      ${m.defs.map((x, di) => `<div class="dict-def"><div class="txt">${esc(x.def)}${x.ex ? `<div class="ex">“${esc(x.ex)}”</div>` : ''}</div>
        <div class="btns"><button type="button" class="mini" data-dm="${mi}.${di}">+ Nghĩa</button>${x.ex ? `<button type="button" class="mini" data-de="${mi}.${di}">+ Ví dụ</button>` : ''}</div></div>`).join('')}
    </div>`).join('')}
    ${d.synonyms.length ? `<div style="margin-top:10px"><b class="small">Đồng nghĩa:</b> ${d.synonyms.map(s => `<button type="button" class="syn" data-dsyn="${esc(s)}">+ ${esc(s)}</button>`).join('')}</div>` : ''}
    ${dictLinks(word)}`;
  const get = k => { const [a, b] = k.split('.').map(Number); return meanings[a].defs[b]; };
  $('#dAudio')?.addEventListener('click', () => new Audio(d.audio).play().catch(() => toast('Không phát được âm thanh', 'error')));
  $('#dClose').onclick = () => panel.classList.add('hidden');
  panel.onclick = e => {
    const m = e.target.closest('[data-dm]'), x = e.target.closest('[data-de]'), s = e.target.closest('[data-dsyn]');
    if (m) { putMeaning(get(m.dataset.dm).def); m.disabled = true; }
    if (x) { addExampleRow(get(x.dataset.de).ex); x.disabled = true; cleanEmptyExamples(); }
    if (s) { const cur = splitList($('#fSyn').value); if (!cur.includes(s.dataset.dsyn)) $('#fSyn').value = [...cur, s.dataset.dsyn].join(', '); s.disabled = true; }
  };
  $('#dFill').onclick = () => {
    if (!$('#fIpa').value.trim() && d.ipa) $('#fIpa').value = d.ipa;
    if (!$('#fPos').value && meanings[0]) { const p = meanings[0].pos; if (POS.some(x => x[0] === p)) $('#fPos').value = p; }
    if (!$('#fSyn').value.trim() && d.synonyms.length) $('#fSyn').value = d.synonyms.slice(0, 6).join(', ');
    if (!$('#fAnt').value.trim() && d.antonyms.length) $('#fAnt').value = d.antonyms.slice(0, 4).join(', ');
    if (!$('#fNotes').value.trim() && meanings[0]?.defs[0]) $('#fNotes').value = 'EN: ' + meanings[0].defs[0].def;
    if (!$$('#exList .ex-en').some(t => t.value.trim())) {
      meanings.flatMap(m => m.defs.filter(x => x.ex).map(x => x.ex)).slice(0, 2).forEach(ex => addExampleRow(ex)); cleanEmptyExamples();
    }
    toast('Đã điền thông tin từ từ điển. Hãy bổ sung nghĩa tiếng Việt!');
    if (!editorMeanings().length) $('#mnList .mn-text')?.focus();
  };
}
const cleanLines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean).join('\n');
function appendLine(el, text) { el.value = el.value.trim() ? el.value.trim() + '\n' + text : text; }
function cleanEmptyExamples() { $$('#exList .ex-row').forEach(r => { if (!r.querySelector('.ex-en').value.trim() && !r.querySelector('.ex-vi').value.trim() && !r.querySelector('.ex-gr').value.trim() && $$('#exList .ex-row').length > 1) r.remove(); }); }

function saveEditor() {
  const w = editing;
  const word = $('#fWord').value.trim().replace(/\s+/g, ' ');
  if (!word) { $('#fWord').focus(); return; }
  const rows = $$('#mnList .mn-row').map(r => ({ text: r.querySelector('.mn-text').value.trim().replace(/\s*\n\s*/g, ' '), pic: r._pic })).filter(r => r.text);
  const meaning = rows.map(r => r.text).join('\n');
  if (!meaning) { toast('Hãy nhập nghĩa của từ'); $('#mnList .mn-text')?.focus(); return; }
  const dup = Store.findByText(word, w.id);
  if (dup && !confirm(`“${word}” đã có trong sổ. Vẫn lưu thành một mục riêng?`)) return;
  Object.assign(w, {
    word, meaning,
    ipa: $('#fIpa').value.trim(), pos: $('#fPos').value, level: $('#fLevel').value, notes: $('#fNotes').value.trim(),
    colloc: cleanLines($('#fColloc').value), family: cleanLines($('#fFamily').value),
    synonyms: splitList($('#fSyn').value).join(', '), antonyms: splitList($('#fAnt').value).join(', '),
    related: [...new Map(splitList($('#fRelated').value).filter(t => normAns(t) !== normAns(word)).map(t => [normAns(t), t])).values()].join(', '),
    // hình gắn theo nội dung nghĩa (và vị trí), dùng chung với “Học qua hình ảnh”
    pics: rows.map((r, i) => r.pic && { sense: r.text, i, url: r.pic.url, thumb: r.pic.thumb || '', title: r.pic.title || '', by: r.pic.by || '', lic: r.pic.lic || '', link: r.pic.link || '', src: r.pic.src || '' }).filter(Boolean),
    origin: $('#fOrigin').value.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, ORIGIN_MAX),
    originUrl: originLinks($('#fOriginUrl').value).join('\n'),
    tags: splitList($('#fTags').value).join(', '),
    examples: $$('#exList .ex-row').map(r => ({ en: r.querySelector('.ex-en').value.trim(), vi: r.querySelector('.ex-vi').value.trim(), gr: r.querySelector('.ex-gr').value.trim() })).filter(e => e.en)
  });
  const isNew = !Store.byId(w.id);
  Store.upsert(w);
  toast(isNew ? `Đã thêm “${word}”` : 'Đã lưu thay đổi', 'success');
  const again = $('#edAgain')?.checked;
  $('#editor').close();
  refreshCurrent();
  if (again) openEditor(null);
  if (!isNew && $('#detail').dataset.id === w.id && $('#detail').open) openDetail(w.id);
}
function refreshCurrent() {
  if (current === 'list') renderListItems();
  else if (current === 'stats') renderStats();
  else if (current === 'study' && !Study.active) renderStudy();
  else if (current === 'write') renderWrite();
}
function confirmDelete(id) {
  const w = Store.byId(id);
  if (!w || !confirm(`Xoá “${w.word}” khỏi sổ từ vựng?`)) return false;
  Store.remove(id);
  toast('Đã xoá');
  $('#detail').close();
  refreshCurrent();
  return true;
}

/* =========================================================
   CỬA SỔ: CHI TIẾT TỪ
   ========================================================= */
function openDetail(id) {
  const w = Store.byId(id);
  if (!w) return;
  const dlg = $('#detail');
  dlg.dataset.id = id;
  const st = status(w), a = accuracy(w);
  dlg.innerHTML = `
    <div class="dlg-head">
      <span class="badge st-${st}">${STATUS_LABEL[st]}</span>
      <h2></h2>
      <button type="button" class="icon-btn ${w.starred ? 'on' : ''}" data-star="${w.id}" title="Đánh dấu">${icon('star')}</button>
      <button type="button" class="icon-btn" data-close aria-label="Đóng">${icon('x')}</button>
    </div>
    <div class="dlg-body">
      <div class="row" style="align-items:flex-start;flex-wrap:nowrap">
        <div style="flex:1;min-width:0">
          <h3 class="det-word">${esc(w.word)}</h3>
          <div class="det-sub">${w.ipa ? `<span>${esc(w.ipa)}</span>` : ''}${posTag(w.pos)}${levelTag(w.level)}</div>
        </div>
        ${speakBtn(w.word, 'lg')}${slowBtn(w.word)}
      </div>
      ${recControls('w:' + w.id, w.word)}
      ${detOrigin(w)}
      <div class="det-sec"><h5>Nghĩa</h5>${detMeanings(w)}</div>
      ${w.examples.length ? `<div class="det-sec"><h5>Ví dụ</h5>${w.examples.map((e, i) => exampleItem(e, `e:${w.id}:${i}`)).join('')}</div>` : ''}
      ${w.colloc ? `<div class="det-sec"><h5>Kết hợp từ &amp; cụm từ</h5>${detLines(w.colloc, w.id)}</div>` : ''}
      ${w.family ? `<div class="det-sec"><h5>Họ từ</h5>${detLines(w.family, w.id)}</div>` : ''}
      ${w.notes ? `<div class="det-sec"><h5>Ghi chú &amp; mẹo nhớ</h5><div class="det-notes">${esc(w.notes)}</div></div>` : ''}
      ${w.synonyms ? `<div class="det-sec"><h5>Đồng nghĩa</h5>${splitList(w.synonyms).map(s => synChip(s, w.id)).join('')}</div>` : ''}
      ${w.antonyms ? `<div class="det-sec"><h5>Trái nghĩa</h5>${splitList(w.antonyms).map(s => synChip(s, w.id)).join('')}</div>` : ''}
      ${detRelated(w)}
      ${w.tags ? `<div class="det-sec"><h5>Chủ đề</h5>${splitList(w.tags).map(t => `<span class="tag">#${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="det-sec"><h5>Tiến độ học</h5>
        <div class="stat-grid">
          <div><b>${w.stats.reviews}</b><span>Số lần học</span></div>
          <div><b>${a === null ? '—' : a + '%'}</b><span>Tỉ lệ nhớ đúng</span></div>
          <div><b>${w.stats.writes}</b><span>Lần luyện viết</span></div>
          <div><b>${fmtAgo(w.stats.lastStudied)}</b><span>Học lần cuối</span></div>
          <div><b>${fmtDue(w)}</b><span>Lịch ôn tiếp</span></div>
          <div><b>${fmtDate(w.createdAt)}</b><span>Ngày thêm</span></div>
        </div>
      </div>
      ${dictLinks(w.word)}
    </div>
    <div class="dlg-foot">
      <button type="button" class="btn danger" data-d="del">${icon('trash', 'sm')}<span>Xoá</span></button>
      <button type="button" class="btn" data-d="learned">${icon('check', 'sm')}${w.learned ? 'Bỏ “đã thuộc”' : 'Đánh dấu đã thuộc'}</button>
      <span class="spacer"></span>
      <button type="button" class="btn" data-d="write">${icon('pen', 'sm')}Luyện viết</button>
      <button type="button" class="btn primary" data-d="edit">${icon('pen', 'sm')}Sửa</button>
    </div>`;
  dlg.querySelector('.dlg-body').addEventListener('click', e => {
    if (e.target.closest('[data-or-copy]')) { copyText(w.origin, 'Đã sao chép đoạn văn'); return; }
    if (e.target.closest('[data-or-speak]')) { TTS.speak(w.origin.slice(0, 1500)); return; }
    const a = e.target.closest('[data-add-word]'); if (!a) return;
    dlg.close(); openEditor(null, a.dataset.addWord);
  });
  dlg.querySelector('.dlg-foot').onclick = e => {
    const b = e.target.closest('[data-d]'); if (!b) return;
    const act = b.dataset.d;
    if (act === 'del') confirmDelete(id);
    if (act === 'edit') { dlg.close(); openEditor(id); }
    if (act === 'write') { dlg.close(); Write.ids = null; Write.source = 'all'; Write.focusId = id; go('write'); }
    if (act === 'learned') {
      w.learned = !w.learned;
      if (!w.learned && w.srs.interval >= 21) w.srs.interval = 7;
      Store.upsert(w); refreshCurrent(); openDetail(id);
      toast(w.learned ? 'Đã đánh dấu là đã thuộc' : 'Đã đưa trở lại danh sách đang học');
    }
  };
  dlg.querySelector('#detOrigin')?.addEventListener('toggle', e => { try { localStorage.setItem('vn.origin', e.target.open ? '1' : '0'); } catch { /* ignore */ } });
  if (!dlg.open) dlg.showModal();
  if (Store.settings.autoSpeak) TTS.speak(w.word);
}
// Nghĩa kèm hình minh hoạ của từng nghĩa
function detMeanings(w) {
  const lines = w.meaning.split('\n').map(x => x.trim()).filter(Boolean), pics = w.pics || [];
  if (!pics.length && lines.length < 2) return `<div class="det-meaning">${esc(w.meaning)}</div>`;
  return `<ol class="det-mn">${lines.map((t, i) => { const p = pics.find(x => x.sense === t) || pics.find(x => x.i === i && !lines.includes(x.sense));
    const href = p && (p.link || (/^https:/.test(p.url) ? p.url : ''));
    const img = p ? `<img src="${esc(p.thumb || p.url)}" alt="${esc(t)}" loading="lazy" referrerpolicy="no-referrer">` : '', tip = p ? esc([p.title, p.by, p.lic, p.src].filter(Boolean).join(' · ')) : '';
    return `<li>${p ? (href ? `<a class="det-pic" href="${esc(href)}" target="_blank" rel="noopener" title="${tip}">${img}</a>` : `<span class="det-pic" title="${tip}">${img}</span>`) : ''}<span>${esc(t)}</span></li>`; }).join('')}</ol>`;
}
// Thẻ từ: bấm để nghe; nếu từ đã có trong sổ thì có nút mở từ đó
function synChip(t, selfId) {
  const x = Store.findByText(t, selfId);
  return `<span class="syn ${x ? 'in-book' : ''}"><span class="syn-t" data-speak="${esc(t)}">${icon('vol', 'sm')}${esc(t)}</span>${x ? `<button type="button" class="rel-open" data-open="${x.id}" title="Mở “${esc(x.word)}” trong sổ" aria-label="Mở ${esc(x.word)}">${icon('book', 'sm')}</button>` : ''}</span>`;
}
// Mỗi dòng: phần tiếng Anh đầu dòng đọc được, phần sau là nghĩa / ví dụ
function detLines(text, selfId) {
  return `<ul class="det-lines">${String(text).split('\n').filter(l => l.trim()).map(l => { const h = lineHead(l), x = h && Store.findByText(h, selfId);
    return `<li>${h ? speakBtn(h, '', 'Nghe') : ''}<span><b>${esc(h)}</b>${esc(l.trim().slice(h.length))}</span>${x ? `<button type="button" class="mini" data-open="${x.id}" title="Có trong sổ">Mở</button>` : ''}</li>`; }).join('')}</ul>`;
}
/* Nguồn gốc của từ: nút gập/mở; mở ra là đoạn văn (từ cần học được tô sáng) và các link nguồn */
function markWord(text, word) {
  const t = String(text || ''), wd = String(word || '').trim();
  if (!wd) return esc(t);
  const stem = wd.length > 4 && !/\s/.test(wd) ? wd.replace(/(e|y)$/i, '') : wd; // dance → dancing, study → studied
  const re = new RegExp(stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+') + "(?:ies|ied|ying|ings|ing|es|ed|ly|'s|s|e|y|d)?(?![a-z])", 'gi');
  let out = '', last = 0, m;
  while ((m = re.exec(t))) {
    const end = m.index + m[0].length;
    if (/[a-z]/i.test(t[m.index - 1] || '')) continue;
    out += esc(t.slice(last, m.index)) + '<mark>' + esc(m[0]) + '</mark>'; last = end;
  }
  return out + esc(t.slice(last));
}
function copyText(t, ok = 'Đã sao chép') {
  if (!navigator.clipboard?.writeText) { toast('Trình duyệt không cho sao chép', 'error'); return; }
  navigator.clipboard.writeText(t).then(() => toast(ok, 'success'), () => toast('Không sao chép được', 'error'));
}
function originHost(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } }
function detOrigin(w) {
  const links = originLinks(w.originUrl);
  if (!w.origin && !links.length) return '';
  let open = false; try { open = localStorage.getItem('vn.origin') === '1'; } catch { /* ignore */ }
  const meta = [w.origin && 'đoạn văn', links.length && `${links.length} link`].filter(Boolean).join(' · ');
  return `<details class="det-origin" id="detOrigin" ${open ? 'open' : ''}>
    <summary>${icon('file', 'sm')}<b>Nguồn gốc của từ</b><span class="muted small">${meta}</span></summary>
    <div class="or-body">
      ${w.origin ? `<blockquote class="or-text">${markWord(w.origin, w.word)}</blockquote>
      <div class="or-tools"><button type="button" class="mini" data-or-speak>${icon('vol', 'sm')}Nghe đoạn văn</button><button type="button" class="mini" data-or-copy>${icon('file', 'sm')}Sao chép</button></div>` : ''}
      ${links.length ? `<ul class="or-links">${links.map(u => `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${icon('ext', 'sm')}<b>${esc(originHost(u))}</b><span>${esc(u.replace(/^https?:\/\/(www\.)?/, ''))}</span></a></li>`).join('')}</ul>` : ''}
    </div></details>`;
}
function detRelated(w) {
  const rel = relatedSaved(w);
  const missing = splitList(w.related).filter(t => !Store.findByText(t, w.id));
  if (!rel.length && !missing.length) return '';
  return `<div class="det-sec"><h5>Từ liên quan trong sổ</h5><div class="rel-list">
    ${rel.map(o => `<button type="button" class="rel-card" data-open="${o.w.id}"><b>${esc(o.w.word)}</b>${posTag(o.w.pos)}<span class="muted small">${esc(firstMeaning(o.w))}</span><span class="rel-why">${esc(o.why.join(' · '))}</span></button>`).join('')}
    ${missing.map(t => `<button type="button" class="rel-card out" data-add-word="${esc(t)}" title="Chưa có trong sổ – bấm để thêm"><b>${esc(t)}</b><span class="muted small">chưa có trong sổ</span><span class="rel-why">${icon('plus', 'sm')}Thêm vào sổ</span></button>`).join('')}
  </div></div>`;
}
const exampleItem = (e, key) => `<div class="ex-item">${speakBtn(e.en, '', 'Nghe câu ví dụ')}<div style="flex:1;min-width:0"><div class="en">${esc(e.en)}</div>${e.vi ? `<div class="vi">${esc(e.vi)}</div>` : ''}${e.gr ? `<div class="gr"><b>${icon('book', 'sm')}Ngữ pháp</b><div>${esc(e.gr).replace(/\n/g, '<br>')}</div></div>` : ''}${key ? recControls(key, e.en) : ''}</div></div>`;

/* =========================================================
   THU ÂM TẠM THỜI (để tự so sánh với giọng chuẩn)
   Bản thu chỉ giữ trong bộ nhớ, mất khi tải lại trang.
   ========================================================= */
const Rec = {
  map: new Map(), cur: null, audio: null,
  supported: !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder),
  async toggle(key) {
    if (this.cur) { const same = this.cur.key === key; this.stop(); if (same) return; }
    await this.start(key);
  },
  async start(key) {
    if (!this.supported) { toast('Trình duyệt này không hỗ trợ thu âm', 'error'); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { toast('Chưa được phép dùng micro. Hãy cho phép micro trong trình duyệt rồi thử lại.', 'error'); return; }
    if (TTS.supported) speechSynthesis.cancel();
    this.audio?.pause();
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(m => MediaRecorder.isTypeSupported?.(m));
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' });
      const old = this.map.get(key); if (old) URL.revokeObjectURL(old);
      if (blob.size) this.map.set(key, URL.createObjectURL(blob));
      this.refresh(key);
      if (blob.size) this.play(key);
    };
    this.cur = { key, rec, timer: setTimeout(() => this.stop(), 15000) };
    rec.start();
    this.refresh(key);
  },
  stop() {
    const c = this.cur; if (!c) return;
    clearTimeout(c.timer); this.cur = null;
    try { c.rec.stop(); } catch { /* ignore */ }
    this.refresh(c.key);
  },
  play(key) {
    const u = this.map.get(key); if (!u) return;
    if (TTS.supported) speechSynthesis.cancel();
    this.audio?.pause();
    this.audio = new Audio(u);
    this.audio.play().catch(e => toast('Không phát được bản thu: ' + e.message, 'error'));
  },
  compare(key, text) {
    const u = TTS.speak(text);
    if (u) u.onend = () => setTimeout(() => this.play(key), 350); else this.play(key);
  },
  refresh(key) {
    $$('[data-rec-wrap]').forEach(el => { if (el.dataset.recWrap === key) el.outerHTML = recControls(key, el.dataset.text); });
  }
};
function recControls(key, text) {
  const has = Rec.map.has(key), on = Rec.cur?.key === key;
  return `<span class="rec" data-rec-wrap="${esc(key)}" data-text="${esc(text)}">
    <button type="button" class="rec-btn ${on ? 'recording' : ''}" data-rec="${esc(key)}" title="${on ? 'Bấm để dừng thu' : 'Thu âm giọng bạn (tối đa 15 giây)'}">${icon(on ? 'stop' : 'mic', 'sm')}${on ? 'Dừng' : 'Thu âm'}</button>
    ${has && !on ? `<button type="button" class="rec-btn" data-rec-play="${esc(key)}" title="Nghe lại giọng bạn">${icon('play', 'sm')}Giọng tôi</button>
    <button type="button" class="rec-btn" data-rec-cmp="${esc(key)}" title="Phát giọng chuẩn rồi đến giọng bạn">${icon('compare', 'sm')}So sánh</button>` : ''}
  </span>`;
}

/* =========================================================
   MÀN HÌNH: HỌC & ÔN TẬP
   ========================================================= */
const Study = { active: false };

function buildQueue(source, size) {
  const words = Store.words;
  let pool;
  if (source === 'due') {
    const due = words.filter(isDue).sort((a, b) => a.srs.due - b.srs.due);
    const fresh = words.filter(w => status(w) === 'new' && !w.learned).sort((a, b) => a.createdAt - b.createdAt).slice(0, Store.settings.newPerSession);
    pool = [...due, ...shuffle(fresh)];
    pool = size ? pool.slice(0, size) : pool;
    return shuffle(pool).map(w => w.id);
  }
  if (source === 'all') pool = words;
  else if (source === 'unlearned') pool = words.filter(w => status(w) !== 'mastered');
  else if (source === 'starred') pool = words.filter(w => w.starred);
  else if (source === 'hard') pool = words.filter(w => w.stats.wrong > 0).sort((a, b) => (a.stats.correct / a.stats.reviews) - (b.stats.correct / b.stats.reviews)).slice(0, size || undefined);
  else if (source === 'recent') pool = [...words].sort((a, b) => b.createdAt - a.createdAt).slice(0, size || 20);
  else if (source.startsWith('tag:')) { const t = source.slice(4); pool = words.filter(w => splitList(w.tags).includes(t)); }
  else pool = words;
  pool = shuffle(pool);
  return (size ? pool.slice(0, size) : pool).map(w => w.id);
}

/* ----- Cài đặt chung (Học từ nào / Số lượng từ / Chiều hỏi) + tuỳ chỉnh riêng từng thẻ ----- */
const DIR_OPTS = [['en-vi', 'Anh → Việt'], ['vi-en', 'Việt → Anh'], ['mixed', 'Trộn lẫn']];
const SIZE_OPTS = [5, 10, 20, 30, 50, 0];
// Thẻ nào dùng mục nào: s = Học từ nào, n = Số lượng từ, d = Chiều hỏi
const MODE_FIELDS = { flash: 'snd', quiz: 'snd', type: 'snd', listen: 'sn', write: 'sn', visual: 'sn', sentence: 'sn', reading: 's', shadow: 's' };
const modeFields = k => MODE_FIELDS[k] || (k.startsWith('g-') ? 'sn' : '');
function srcOptions() {
  const words = Store.words, s = Store.settings;
  const due = words.filter(isDue).length, fresh = words.filter(w => status(w) === 'new').length;
  // Số từ của mỗi mục (đếm đúng như khi học, chưa giới hạn bởi “Số lượng từ muốn học”)
  const n = src => buildQueue(src, 0).length;
  return [['due', `Đến hạn ôn + từ mới (${due} + ${Math.min(fresh, s.newPerSession)})`], ['all', `Tất cả các từ (${words.length})`],
    ['unlearned', `Chưa thuộc (${n('unlearned')})`], ['hard', `Từ hay sai (${n('hard')})`], ['recent', `Từ mới thêm gần đây (${n('recent')})`], ['starred', `★ Từ đã đánh dấu (${n('starred')})`],
    ...allTags().map(t => ['tag:' + t, `Chủ đề: ${t} (${n('tag:' + t)})`])];
}
const globalOpts = () => { const s = Store.settings; return { source: s.studySource, size: +s.sessionSize, dir: s.direction }; };
const customOpts = k => Store.settings.modeOpts?.[k] || null;
function modeOpts(k) {
  const g = globalOpts(), c = customOpts(k);
  if (!c) return { ...g, custom: false };
  const f = modeFields(k);
  return { source: f.includes('s') ? c.source : g.source, size: f.includes('n') ? +c.size : g.size, dir: f.includes('d') ? c.dir : g.dir, custom: true };
}
function optSummary(o, k) {
  const f = modeFields(k), src = (srcOptions().find(x => x[0] === o.source)?.[1] || 'Tất cả các từ').replace(/\s*\(.*\)$/, '');
  return [f.includes('s') && src, f.includes('n') && (o.size ? `${o.size} từ` : 'tất cả số từ'), f.includes('d') && DIR_OPTS.find(x => x[0] === o.dir)?.[1]].filter(Boolean).join(' · ');
}
/* Ý nghĩa từng nhóm trong “Học từ nào?” – gồm những từ nào, vì sao có nhóm này, nên dùng khi nào */
const SRC_HELP = {
  due: { c: 'var(--danger)', name: 'Đến hạn ôn + từ mới',
    what: s => `Các từ đã học <b>tới ngày hẹn ôn hôm nay</b> (hoặc quá hạn), cộng thêm tối đa <b>${s.newPerSession}</b> từ mới chưa học lần nào.`,
    why: 'Ứng dụng dùng phương pháp ôn tập ngắt quãng: mỗi từ được hẹn ôn lại đúng lúc bạn sắp quên, vì ôn lúc đó nhớ lâu nhất mà tốn ít công nhất. Số từ mới mỗi ngày được giới hạn để bạn không bị quá tải.',
    when: 'Học hằng ngày. Đây là lựa chọn nên để mặc định.', ex: 'Số “(2 + 2)” nghĩa là 2 từ đến hạn ôn + 2 từ mới.' },
  all: { c: 'var(--text)', name: 'Tất cả các từ',
    what: () => 'Mọi từ trong sổ, xáo trộn ngẫu nhiên.',
    why: 'Để ôn tổng quát toàn bộ sổ, không phụ thuộc lịch ôn.',
    when: 'Trước kỳ thi, khi muốn kiểm tra lại hết, hoặc khi hôm nay không có từ đến hạn.' },
  unlearned: { c: 'var(--warn)', name: 'Chưa thuộc',
    what: () => 'Các từ ở nhóm <b>Mới</b> và <b>Đang học</b>, tức là bỏ qua những từ đã thuộc.',
    why: 'Dồn thời gian vào phần chưa vững thay vì ôn lại từ đã nhớ chắc.',
    when: 'Khi muốn học thêm ngoài lịch hằng ngày, học dồn cho nhanh thuộc.' },
  hard: { c: '#ea580c', name: 'Từ hay sai',
    what: () => 'Các từ bạn đã trả lời <b>sai ít nhất 1 lần</b>, từ có tỉ lệ đúng thấp nhất xếp trước.',
    why: 'Từ hay sai là “điểm yếu” của bạn. Luyện riêng chúng giúp sửa lỗi nhanh hơn là học lẫn với từ dễ.',
    when: 'Sau một phiên ôn có nhiều lỗi, hoặc ôn bù cuối tuần.', ex: 'Nhóm trống nếu bạn chưa trả lời sai từ nào.' },
  recent: { c: 'var(--primary)', name: 'Từ mới thêm gần đây',
    what: () => 'Các từ bạn <b>thêm vào sổ gần nhất</b> (20 từ, hoặc theo “Số lượng từ muốn học”), dù đã học hay chưa.',
    why: 'Từ vừa gặp dễ quên nhất trong 1–2 ngày đầu. Ôn sớm vài lần giúp “giữ” từ lại.',
    when: 'Ngay sau khi vừa thêm một loạt từ từ bài đọc, bài học hay video.' },
  starred: { c: '#eab308', name: '★ Từ đã đánh dấu',
    what: () => 'Các từ bạn bấm ngôi sao ☆ (trong danh sách hoặc khi xem từ).',
    why: 'Để bạn tự gom những từ quan trọng, cần cho kỳ thi hay công việc thành một nhóm ôn riêng.',
    when: 'Ôn có chủ đích cho mục tiêu của riêng bạn.' },
  tag: { c: 'var(--success)', name: 'Chủ đề: …',
    what: () => 'Các từ có gắn nhãn chủ đề đó (đặt ở ô <b>Chủ đề / nhãn</b> khi thêm hoặc sửa từ).',
    why: 'Học theo chủ đề giúp nhớ theo ngữ cảnh và liên tưởng các từ cùng lĩnh vực với nhau.',
    when: 'Chuẩn bị cho một tình huống cụ thể: phỏng vấn, du lịch, chuyên ngành…' },
};
const srcKey = src => String(src || '').startsWith('tag:') ? 'tag' : (SRC_HELP[src] ? src : 'all');
let srcHelpOpen = (() => { try { return localStorage.getItem('vn.srcHelp') === '1'; } catch { return false; } })();
// Dòng giải thích ngắn dưới ô chọn + nút mở phần giải thích đầy đủ
function srcWhyHTML(src, pre) {
  const h = SRC_HELP[srcKey(src)];
  return `<div class="src-why" id="${pre}Why"><span>${h.what(Store.settings)}</span>
    <button type="button" class="src-help-btn" data-srchelp="${pre}" aria-expanded="${srcHelpOpen}" aria-controls="${pre}Help">${icon('help', 'sm')}${srcHelpOpen ? 'Ẩn giải thích các nhóm' : 'Các nhóm này là gì, vì sao có?'}</button></div>`;
}
function srcHelpHTML(src, pre) {
  const k = srcKey(src), s = Store.settings;
  return `<div class="src-help" id="${pre}Help" ${srcHelpOpen ? '' : 'hidden'}>
    <p class="sh-intro"><b>“Học từ nào?”</b> chọn <b>nhóm từ</b> sẽ được đưa vào thẻ học, ôn tập hay trò chơi. Các nhóm được ứng dụng <b>tự cập nhật</b> theo kết quả học của bạn, nên mỗi ngày số từ trong ngoặc có thể khác nhau. Số trong ngoặc là số từ hiện có trong nhóm; ô <b>Số lượng từ muốn học</b> giới hạn số từ lấy ra mỗi lượt.</p>
    <div class="src-help-list">${Object.entries(SRC_HELP).map(([key, h]) => `<div class="sh-item ${key === k ? 'on' : ''}">
      <div class="sh-name"><span class="gh-dot" style="--c:${h.c}"></span><b>${h.name}</b>${key === k ? '<span class="sh-cur">đang chọn</span>' : ''}</div>
      <dl><dt>Gồm</dt><dd>${h.what(s)}${h.ex ? ` <span class="muted">${h.ex}</span>` : ''}</dd>
      <dt>Vì sao</dt><dd>${h.why}</dd>
      <dt>Nên dùng</dt><dd>${h.when}</dd></dl></div>`).join('')}</div>
    <p class="small muted" style="margin:8px 0 0">Gợi ý lộ trình: hằng ngày học <b>Đến hạn ôn + từ mới</b> → khi rảnh luyện thêm <b>Từ hay sai</b> → trước kỳ thi ôn <b>★ Từ đã đánh dấu</b> hoặc theo <b>Chủ đề</b>.</p>
  </div>`;
}
function optSelects(o, pre, f = 'snd') {
  return `${f.includes('s') ? `<div class="field"><label for="${pre}Source">Học từ nào?</label>
      <select id="${pre}Source">${srcOptions().map(([v, l]) => `<option value="${esc(v)}" ${o.source === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      ${srcWhyHTML(o.source, pre)}
      ${srcListBtn(o.source, pre)}</div>` : ''}
    ${f.includes('n') ? `<div class="field"><label for="${pre}Size">Số lượng từ muốn học</label>
      <select id="${pre}Size">${SIZE_OPTS.map(n => `<option value="${n}" ${+o.size === n ? 'selected' : ''}>${n || 'Tất cả'}</option>`).join('')}</select></div>` : ''}
    ${f.includes('d') ? `<div class="field"><label for="${pre}Dir">Chiều hỏi</label>
      <select id="${pre}Dir">${DIR_OPTS.map(([v, l]) => `<option value="${v}" ${o.dir === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` : ''}`;
}
/* Danh sách từ của mục đang chọn trong “Học từ nào?” — xổ ra để xem, chạm vào từ để mở thông tin chi tiết */
let srcListOpen = (() => { try { return localStorage.getItem('vn.srcList') === '1'; } catch { return false; } })();
function srcWords(src) {
  const ws = buildQueue(src, 0).map(id => Store.byId(id)).filter(Boolean);
  const acc = w => w.stats.reviews ? w.stats.correct / w.stats.reviews : 2;
  const by = src === 'recent' ? (a, b) => b.createdAt - a.createdAt
    : src === 'hard' ? (a, b) => acc(a) - acc(b)
    : src === 'due' ? (a, b) => (isDue(b) - isDue(a)) || (a.srs.due - b.srs.due) || (a.createdAt - b.createdAt)
    : (a, b) => a.word.localeCompare(b.word);
  return ws.sort(by);
}
function srcListBtn(src, pre) {
  const n = srcWords(src).length;
  return `<button type="button" class="src-list-btn" data-srclist="${pre}" aria-expanded="${srcListOpen}" aria-controls="${pre}List" ${n ? '' : 'disabled'}>
    ${icon('book', 'sm')}<span>${n ? `${srcListOpen ? 'Ẩn' : 'Xem'} danh sách ${n} từ` : 'Mục này chưa có từ nào'}</span><i class="chev" aria-hidden="true">▾</i></button>`;
}
function srcListHTML(src, pre) {
  const ws = srcWords(src);
  const label = (srcOptions().find(x => x[0] === src)?.[1] || '').replace(/\s*\(.*\)$/, '');
  return `<div class="src-list" id="${pre}List" ${srcListOpen && ws.length ? '' : 'hidden'}>
    <div class="sl-head"><b>${esc(label)}</b><span class="muted small">${ws.length} từ · chạm vào một từ để xem nghĩa, ví dụ, ghi chú</span></div>
    <div class="sl-grid">${ws.map(w => `<div class="sl-item" role="button" tabindex="0" data-open="${w.id}">
      <div class="sl-top"><b>${esc(w.word)}</b>${posTag(w.pos)}<span class="sl-sp"></span>${speakBtn(w.word, 'sm')}</div>
      ${w.ipa ? `<div class="sl-ipa">${esc(w.ipa)}</div>` : ''}
      <div class="sl-mean">${esc(w.meaning.split('\n')[0] || '—')}</div>
      <div class="sl-foot">${isDue(w) ? '<span class="badge st-due">Đến hạn ôn</span>' : `<span class="badge st-${status(w)}">${STATUS_LABEL[status(w)]}</span>`}${w.starred ? '<span class="sl-star" title="Đã đánh dấu">★</span>' : ''}${w.pics?.length ? `<span class="sl-pic" title="Có ${w.pics.length} hình">${icon('image', 'sm')}</span>` : ''}</div></div>`).join('')}</div></div>`;
}
function bindSrcList(root, pre, getSrc) {
  const sel = root.querySelector(`#${pre}Source`); if (!sel) return;
  const refresh = () => {
    const src = getSrc();
    root.querySelector(`[data-srclist="${pre}"]`).outerHTML = srcListBtn(src, pre);
    root.querySelector(`#${pre}List`).outerHTML = srcListHTML(src, pre);
    root.querySelector(`#${pre}Why`).outerHTML = srcWhyHTML(src, pre);
    root.querySelector(`#${pre}Help`).outerHTML = srcHelpHTML(src, pre);
  };
  sel.addEventListener('change', refresh);
  root.addEventListener('click', e => {
    if (e.target.closest(`[data-srchelp="${pre}"]`)) {
      srcHelpOpen = !srcHelpOpen;
      try { localStorage.setItem('vn.srcHelp', srcHelpOpen ? '1' : '0'); } catch { /* ignore */ }
      refresh();
      if (srcHelpOpen) root.querySelector(`#${pre}Help`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    if (!e.target.closest(`[data-srclist="${pre}"]`)) return;
    srcListOpen = !srcListOpen;
    try { localStorage.setItem('vn.srcList', srcListOpen ? '1' : '0'); } catch { /* ignore */ }
    refresh();
    if (srcListOpen) root.querySelector(`#${pre}List`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  root.addEventListener('keydown', e => { const it = e.target.closest?.('.sl-item'); if (it && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDetail(it.dataset.open); } });
}
/* Nút ⚙ trên thẻ + dòng “Cài đặt riêng” khi thẻ đang dùng cài đặt riêng */
function optBtn(k, label) {
  const c = !!customOpts(k);
  return `<button type="button" class="opt-btn ${c ? 'on' : ''}" data-mopt="${k}" title="${c ? 'Thẻ này đang dùng cài đặt riêng – bấm để xem/đổi' : 'Chỉnh riêng Học từ nào, Số lượng từ… cho thẻ này'}" aria-label="Tuỳ chỉnh ${esc(label)}">${icon('settings', 'sm')}</button>`;
}
function optLine(k) {
  return customOpts(k) ? `<span class="mode-opt">${icon('settings', 'sm')}Riêng: ${esc(optSummary(modeOpts(k), k))}</span>` : '';
}
function modeCard(k, { ic, c, label, desc, attr = `data-mode="${k}"` }) {
  return `<div class="mode-wrap"><button class="mode" ${attr}><div class="ic ${c}">${icon(ic)}</div><div><b>${label}</b><span>${desc}</span>${optLine(k)}</div></button>${optBtn(k, label)}${pinBtn(k, label)}</div>`;
}
function openModeOpts(k) {
  const F = pinFeatures(), name = F[k]?.label || k, f = modeFields(k);
  if (!f) return;
  let d = $('#modeOptDlg');
  if (!d) { d = document.createElement('dialog'); d.id = 'modeOptDlg'; d.className = 'dlg mopt-dlg'; document.body.appendChild(d); }
  const c = customOpts(k), o = modeOpts(k);
  d.innerHTML = `<div class="dlg-head"><h2>Tuỳ chỉnh: ${esc(name)}</h2><button type="button" class="icon-btn" data-close aria-label="Đóng">${icon('x')}</button></div>
    <div class="dlg-body">
      <div class="mopt-choice" role="radiogroup">
        <label class="${c ? '' : 'on'}"><input type="radio" name="mopt" value="global" ${c ? '' : 'checked'}><span><b>Dùng cài đặt chung</b><small>${esc(optSummary(globalOpts(), k))}</small></span></label>
        <label class="${c ? 'on' : ''}"><input type="radio" name="mopt" value="custom" ${c ? 'checked' : ''}><span><b>Dùng cài đặt riêng cho thẻ này</b><small>Không ảnh hưởng tới các thẻ khác</small></span></label>
      </div>
      <div class="mopt-fields ${c ? '' : 'dim'}">${optSelects(o, 'mo', f)}</div>
      ${f.includes('s') ? srcHelpHTML(o.source, 'mo') + srcListHTML(o.source, 'mo') : ''}
      ${k === 'reading' ? '<p class="small muted">Số từ trong mỗi đoạn văn chọn ngay trong trang Đọc hiểu.</p>' : ''}
    </div>
    <div class="dlg-foot"><span class="spacer" style="flex:1"></span><button type="button" class="btn" data-close>Huỷ</button><button type="button" class="btn" data-mopt-save="${k}">Lưu</button><button type="button" class="btn primary" data-mopt-save="${k}" data-start="1">${icon('play', 'sm')}Lưu &amp; bắt đầu</button></div>`;
  const sync = () => { const cu = d.querySelector('[name=mopt]:checked').value === 'custom'; d.querySelector('.mopt-fields').classList.toggle('dim', !cu); d.querySelectorAll('.mopt-choice label').forEach(l => l.classList.toggle('on', l.querySelector('input').checked)); };
  d.querySelectorAll('[name=mopt]').forEach(r => r.onchange = sync);
  // đổi một ô ⇒ tự chuyển sang “cài đặt riêng”
  d.querySelectorAll('.mopt-fields select').forEach(sel => sel.onchange = () => { d.querySelector('[value=custom]').checked = true; sync(); });
  if (!d._sl) { d._sl = 1; bindSrcList(d, 'mo', () => $('#moSource')?.value); }
  d.querySelectorAll('[data-close]').forEach(b => b.onclick = () => d.close());
  d.querySelectorAll('[data-mopt-save]').forEach(b => b.onclick = () => {
    const s = Store.settings;
    s.modeOpts = { ...(s.modeOpts || {}) };
    if (d.querySelector('[name=mopt]:checked').value === 'custom') {
      const g = globalOpts();
      s.modeOpts[k] = { source: $('#moSource')?.value ?? g.source, size: +($('#moSize')?.value ?? g.size), dir: $('#moDir')?.value ?? g.dir };
    } else delete s.modeOpts[k];
    Store.saveSettings();
    d.close();
    if (k === 'reading') Read.passage = null;
    if (k === 'sentence') Sent.poolIds = null;
    if (b.dataset.start) { F[k]?.run(); return; }
    toast(customOpts(k) ? `“${name}” dùng cài đặt riêng` : `“${name}” dùng cài đặt chung`, 'success');
    if (current === 'study' && !Study.active) renderStudy(); else if (current === 'games' && !Games.cur) renderGames(); else if (current === 'reading') renderReading();
  });
  d.showModal();
}
/* Danh sách từ (id) cho một thẻ theo cài đặt của thẻ đó */
const modeIds = k => { const o = modeOpts(k); return buildQueue(o.source, o.size); };

function renderStudy() {
  if (Study.active) return renderSession();
  const view = $('#view');
  const words = Store.words;
  if (!words.length) {
    view.innerHTML = `<div class="card empty"><div class="big">${icon('cards', 'lg')}</div><h3>Chưa có từ nào để học</h3><p>Hãy thêm vài từ vựng vào sổ trước nhé.</p><button class="btn primary lg" data-act="add">${icon('plus')}Thêm từ</button></div>`;
    return;
  }
  const s = Store.settings;
  const due = words.filter(isDue).length;
  const fresh = words.filter(w => status(w) === 'new').length;
  const today = Store.data.log[dayKey()] || {};
  const pct = Math.min(100, Math.round(100 * (today.reviews || 0) / Math.max(1, s.dailyGoal)));
  const nCustom = Object.keys(s.modeOpts || {}).length;
  view.innerHTML = `
    <section class="card study-hero">
      <div>
        <h2>${due ? `Có ${due} từ đến hạn ôn tập` : fresh ? 'Sẵn sàng học từ mới!' : 'Bạn đã ôn hết bài hôm nay 🎉'}</h2>
        <p>${fresh} từ chưa học · ${streak()} ngày học liên tiếp ${streak() ? '🔥' : ''}</p>
      </div>
      <div class="goal"><div class="ring" style="--p:${pct}"><div>${today.reviews || 0}<small>/${s.dailyGoal} lượt</small></div></div></div>
    </section>
    <section class="card opts-global">
      <div class="og-head">${icon('settings', 'sm')}<b>Cài đặt chung cho tất cả các thẻ bên dưới</b></div>
      <p class="og-sub">Thay đổi ở đây áp dụng cho mọi thẻ học, ôn tập và trò chơi. Muốn một thẻ học khác đi, bấm nút ${icon('settings', 'sm')} trên thẻ đó.${nCustom ? ` Hiện có <b>${nCustom}</b> thẻ dùng cài đặt riêng.` : ''}</p>
      <div class="opts">${optSelects(globalOpts(), 'st')}</div>
      ${srcHelpHTML(globalOpts().source, 'st')}
      ${srcListHTML(globalOpts().source, 'st')}
    </section>
    <h3 class="sec-title">Ghi nhớ từ vựng</h3>
    <div class="mode-grid">
      ${modeCard('flash', { ic: 'cards', c: 'c1', label: 'Thẻ ghi nhớ', desc: 'Lật thẻ rồi tự chấm: Quên, Khó, Nhớ hay Dễ. Ứng dụng tự hẹn ngày ôn lại.' })}
      ${modeCard('quiz', { ic: 'quiz', c: 'c2', label: 'Trắc nghiệm', desc: 'Chọn nghĩa đúng trong 4 đáp án.' })}
      ${modeCard('type', { ic: 'keyboard', c: 'c3', label: 'Gõ từ', desc: 'Xem nghĩa và gõ lại từ tiếng Anh cho đúng chính tả.' })}
      ${modeCard('listen', { ic: 'headphones', c: 'c5', label: 'Nghe &amp; chép', desc: 'Nghe máy đọc rồi gõ lại từ bạn nghe được.' })}
      ${modeCard('write', { ic: 'pen', c: 'c4', label: 'Luyện viết tay', desc: 'Viết từ bằng ngón tay / bút trên màn hình.' })}
    </div>
    <h3 class="sec-title">Luyện dùng từ trong câu</h3>
    <div class="mode-grid">
      ${modeCard('sentence', { ic: 'chat', c: 'c6', label: 'Đặt câu với từ vựng', desc: 'Viết tay, gõ phím hoặc nói để đặt câu. Nghe đọc lại và kiểm tra ngữ pháp.' })}
      ${modeCard('reading', { ic: 'article', c: 'c7', label: 'Ứng dụng đọc hiểu', desc: 'Đọc đoạn văn có các từ cần học, nghe đọc mẫu, làm bài điền từ.' })}
      ${modeCard('visual', { ic: 'image', c: 'c8', label: 'Học qua hình ảnh, video', desc: 'Mỗi nghĩa một hình. Đặt câu theo hình, dịch nghĩa, thu âm, kiểm tra ngữ pháp, xem video.' })}
    </div>
    <h3 class="sec-title">Luyện âm với từ vựng</h3>
    <div class="mode-grid">
      ${modeCard('shadow', { ic: 'shadow', c: 'c9', label: 'Luyện nói nhại (Shadowing)', desc: 'Nghe giọng mẫu và nói đuổi theo. Chấm từ đúng, tốc độ, độ trôi chảy. AI soạn bài theo cấp độ và nhận xét giọng đọc.' })}
    </div>
    <h3 class="sec-title">Trò chơi từ vựng</h3>
    <div class="mode-grid">${typeof gameCards === 'function' ? gameCards() : ''}</div>`;
  $('#stSource').onchange = e => { s.studySource = e.target.value; Store.saveSettings(); renderStudy(); };
  bindSrcList($('.opts-global'), 'st', () => Store.settings.studySource);
  $('#stSize').onchange = e => { s.sessionSize = +e.target.value; Store.saveSettings(); renderStudy(); };
  $('#stDir').onchange = e => { s.direction = e.target.value; Store.saveSettings(); renderStudy(); };
}

function startSession(mode, ids) {
  const o = modeOpts(mode);
  ids ||= buildQueue(o.source, o.size);
  if (!ids.length) {
    toast(o.source === 'due' ? 'Không có từ đến hạn. Thử chọn “Tất cả các từ” ở mục Học từ nào?' : 'Không có từ nào phù hợp lựa chọn “Học từ nào?” này.');
    return;
  }
  if (mode === 'write') { Write.ids = ids; Write.idx = 0; go('write'); return; }
  if (mode === 'visual') { visStart(ids); return; }
  if (mode === 'sentence') { Sent.poolIds = ids; Sent.id = null; Sent.text = ''; Sent.result = null; Sent.hint = false; go('sentence'); return; }
  if (mode === 'reading') { Read.passage = null; Read.quiz = null; go('reading'); return; }
  if (mode === 'shadow') { go('shadow'); return; }
  if ((mode === 'quiz') && Store.words.length < 2) { toast('Cần ít nhất 2 từ trong sổ để làm trắc nghiệm.'); return; }
  Object.assign(Study, { active: true, mode, ids, idx: 0, correct: 0, wrong: 0, wrongIds: [], requeued: {}, revealed: false, answered: null, opts: null, dir: null, dirPref: o.dir, hint: false, total: ids.length });
  if (current !== 'study') go('study'); else renderSession();
}
function curDir() {
  if (Study.dir) return Study.dir;
  const d = Study.dirPref || Store.settings.direction;
  Study.dir = d === 'mixed' ? (Math.random() < .5 ? 'en-vi' : 'vi-en') : d;
  return Study.dir;
}
function nextCard() {
  Study.idx++;
  Object.assign(Study, { revealed: false, answered: null, opts: null, dir: null, hint: false, typed: '' });
  renderSession();
}
function renderSession() {
  const view = $('#view');
  // bỏ qua từ đã bị xoá
  while (Study.idx < Study.ids.length && !Store.byId(Study.ids[Study.idx])) Study.idx++;
  if (Study.idx >= Study.ids.length) return renderDone();
  const w = Store.byId(Study.ids[Study.idx]);
  const head = `<div class="sess-head">
      <button class="icon-btn" data-act="end-session" title="Thoát" aria-label="Thoát">${icon('x')}</button>
      <div class="progress"><i style="width:${100 * Study.idx / Study.ids.length}%"></i></div>
      <span class="sess-count">${Study.idx + 1}/${Study.ids.length}</span></div>`;
  const body = Study.mode === 'flash' ? flashHTML(w) : Study.mode === 'quiz' ? quizHTML(w) : typeHTML(w);
  view.innerHTML = `<div class="session">${head}${body}</div>`;
  if (Study.mode === 'type' || Study.mode === 'listen') {
    const inp = $('#typeIn');
    if (inp && !Study.answered) setTimeout(() => inp.focus(), 30);
    $('#typeForm')?.addEventListener('submit', e => { e.preventDefault(); checkTyped(w); });
  }
  const autoSpeak = Store.settings.autoSpeak;
  if (Study.mode === 'listen' && !Study.answered) setTimeout(() => TTS.speak(w.word), 250);
  else if (autoSpeak && !Study.answered && !Study.revealed && curDir() === 'en-vi' && Study.mode !== 'type') TTS.speak(w.word);
}

function wordFace(w, big = true) {
  return `<div class="${big ? 'fw' : 'fw" style="font-size:28px'}">${esc(w.word)}</div>
    <div class="row" style="justify-content:center;gap:6px">${w.ipa ? `<span class="muted">${esc(w.ipa)}</span>` : ''}${posTag(w.pos)}${levelTag(w.level)}${speakBtn(w.word)}${slowBtn(w.word)}</div>`;
}
function flashHTML(w) {
  const dir = curDir();
  const hasPic = (w.pics || []).length > 0;
  // Nghĩa có hình minh hoạ thì hiện kèm hình (gợi nhớ tốt hơn)
  const mean = hasPic ? `<div class="fm fm-pics">${detMeanings(w)}</div>` : `<div class="fm">${esc(w.meaning)}</div>`;
  const front = dir === 'en-vi' ? wordFace(w) : `<div class="qlabel muted small">Từ tiếng Anh nào có nghĩa là…</div>${mean}${posTag(w.pos)}`;
  const back = dir === 'en-vi' ? mean.replace('class="fm', 'style="margin-top:0" class="fm') : wordFace(w, false);
  const lines = (t, n) => String(t || '').split('\n').filter(l => l.trim()).slice(0, n).map(esc).join('<br>');
  const extra = `<div style="margin-top:10px">${recControls('w:' + w.id, w.word)}</div>${w.notes ? `<div class="det-notes" style="text-align:left;margin-top:12px">${esc(w.notes)}</div>` : ''}
    ${w.examples.slice(0, 2).map((e, i) => exampleItem(e, `e:${w.id}:${i}`)).join('')}
    ${w.colloc ? `<div class="small fl-more"><b>Kết hợp:</b> ${lines(w.colloc, 3)}</div>` : ''}
    ${w.family ? `<div class="small fl-more"><b>Họ từ:</b> ${lines(w.family, 4)}</div>` : ''}
    ${w.synonyms ? `<div class="small muted" style="margin-top:8px">≈ ${esc(w.synonyms)}</div>` : ''}`;
  return `<div class="card flash" id="flashCard">
      ${front}
      ${Study.revealed ? `<div class="answer">${back}${extra}</div>` : `<div class="tap-hint">Hãy cố nhớ ${dir === 'en-vi' ? 'nghĩa của từ' : 'từ tiếng Anh'} trước, rồi chạm vào thẻ (hoặc nhấn phím Cách) để xem đáp án</div>`}
    </div>
    ${Study.revealed ? rateButtons(w)
      : `<div style="margin-top:14px"><button class="btn primary lg w100" data-act="reveal">${icon('eye')}Xem đáp án</button></div>`}`;
}
const RATE_INFO = [
  { q: 0, cls: 'r0', emo: '😵', name: 'Quên', desc: 'Không nhớ ra, hoặc nhớ sai' },
  { q: 1, cls: 'r1', emo: '😓', name: 'Khó', desc: 'Nhớ ra, nhưng phải nghĩ rất lâu' },
  { q: 2, cls: 'r2', emo: '🙂', name: 'Nhớ', desc: 'Nhớ đúng sau một chút suy nghĩ' },
  { q: 3, cls: 'r3', emo: '🤩', name: 'Dễ', desc: 'Nhớ ngay lập tức, rất chắc chắn' }
];
const rateWhen = (w, q) => q === 0 ? 'Hỏi lại ngay trong buổi này' : 'Ôn lại sau ' + fmtInterval(nextSrs(w.srs, q).interval);
function rateButtons(w) {
  return `<div class="rate-ask"><b>Bạn nhớ từ này đến mức nào?</b>
      <span>So với đáp án, hãy tự chấm thật lòng. Ứng dụng sẽ dựa vào đó để hẹn ngày ôn lại.</span>
      <button type="button" class="link-btn" data-act="rate-info">${Study.rateInfo ? 'Ẩn giải thích' : 'Bốn mức này khác nhau thế nào?'}</button></div>
    ${Study.rateInfo ? `<div class="rate-explain">
      <p>VocabNote dùng phương pháp <b>ôn tập ngắt quãng</b>: từ nào bạn nhớ tốt thì lâu mới hỏi lại, từ nào còn khó thì hỏi lại sớm. Nhờ vậy bạn dành thời gian cho đúng những từ cần ôn.</p>
      <ul><li><b class="t0">😵 Quên</b>: từ được đưa lại cuối buổi học hôm nay và bắt đầu học lại từ đầu.</li>
        <li><b class="t1">😓 Khó</b>: hẹn ôn lại sớm; khoảng cách giữa các lần ôn tăng chậm.</li>
        <li><b class="t2">🙂 Nhớ</b>: hẹn ôn lại theo nhịp bình thường. Đây là lựa chọn thường dùng nhất.</li>
        <li><b class="t3">🤩 Dễ</b>: khoảng cách tăng nhanh. Chỉ chọn khi bạn nhớ ngay và rất chắc chắn.</li></ul>
      <p class="muted">Dòng chữ nhỏ dưới mỗi nút cho biết khi nào từ này sẽ quay lại nếu bạn chọn nút đó.</p></div>` : ''}
    <div class="rate-row">${RATE_INFO.map(r => `<button class="rate ${r.cls}" data-rate-q="${r.q}" aria-label="${r.name}: ${r.desc}. ${rateWhen(w, r.q)}">
      <span class="emo" aria-hidden="true">${r.emo}</span><b>${r.name}</b><span class="rd">${r.desc}</span><small>${rateWhen(w, r.q)}</small><kbd>${r.q + 1}</kbd></button>`).join('')}</div>
    <div class="kbd-hint">Phím tắt: 1 Quên · 2 Khó · 3 Nhớ · 4 Dễ</div>`;
}
function revealCard() {
  if (Study.revealed) return;
  Study.revealed = true;
  renderSession();
  const w = Store.byId(Study.ids[Study.idx]);
  if (curDir() === 'vi-en' && Store.settings.autoSpeak) TTS.speak(w.word);
}
function rateCard(q) {
  const w = Store.byId(Study.ids[Study.idx]);
  if (!w) return;
  applyReview(w, q);
  if (q === 0) {
    Study.wrong++; if (!Study.wrongIds.includes(w.id)) Study.wrongIds.push(w.id);
    const n = Study.requeued[w.id] || 0;
    if (n < 2) { Study.requeued[w.id] = n + 1; Study.ids.push(w.id); }
  } else Study.correct++;
  nextCard();
}

function quizHTML(w) {
  const dir = curDir();
  if (!Study.opts) {
    const others = shuffle(Store.words.filter(x => x.id !== w.id && normAns(x.meaning) !== normAns(w.meaning) && normAns(x.word) !== normAns(w.word)));
    // ưu tiên đáp án nhiễu cùng từ loại
    others.sort((a, b) => (b.pos === w.pos) - (a.pos === w.pos));
    Study.opts = shuffle([w, ...others.slice(0, 3)]).map(x => x.id);
  }
  const label = x => dir === 'en-vi' ? x.meaning.split('\n')[0] : x.word;
  const q = dir === 'en-vi' ? wordFace(w) : `<div class="fm">${esc(w.meaning)}</div>${posTag(w.pos)}`;
  const ans = Study.answered;
  return `<div class="card q-card"><div class="qlabel">${dir === 'en-vi' ? 'Chọn nghĩa đúng của từ' : 'Chọn từ tiếng Anh đúng'}</div>${q}</div>
    <div class="options">${Study.opts.map((id, i) => {
      const x = Store.byId(id); if (!x) return '';
      const cls = ans ? (id === w.id ? 'correct' : id === ans ? 'wrong' : '') : '';
      return `<button class="opt ${cls}" data-opt="${id}" ${ans ? 'disabled' : ''}><span class="k">${i + 1}</span><span>${esc(label(x))}</span></button>`;
    }).join('')}</div>
    ${ans ? `<div class="feedback ${ans === w.id ? 'ok' : 'bad'}">${ans === w.id ? '✓ Chính xác!' : '✗ Chưa đúng'}
        <div class="ans">${esc(w.word)} ${w.ipa ? `<span class="muted small">${esc(w.ipa)}</span>` : ''}</div><div class="small" style="color:var(--text)">${esc(w.meaning)}</div></div>
      <div style="margin-top:14px"><button class="btn primary lg w100" data-act="next">Tiếp tục →</button></div>` : '<div class="kbd-hint">Phím tắt: 1–4 để chọn</div>'}`;
}
function answerQuiz(id) {
  if (Study.answered) return;
  const w = Store.byId(Study.ids[Study.idx]);
  Study.answered = id;
  const ok = id === w.id;
  applyReview(w, ok ? 2 : 0);
  if (ok) Study.correct++; else { Study.wrong++; if (!Study.wrongIds.includes(w.id)) Study.wrongIds.push(w.id); }
  renderSession();
  if (curDir() === 'vi-en' || !ok) TTS.speak(w.word);
}

function typeHTML(w) {
  const listen = Study.mode === 'listen';
  const ans = Study.answered;
  const mask = w.word.replace(/[A-Za-z]/g, '_').split('').map((c, i) => i === 0 ? w.word[0] : c).join('');
  const prompt = listen
    ? `<div class="qlabel">Nghe và gõ lại từ bạn nghe được</div>
       <div class="row" style="justify-content:center;margin:16px 0 6px">
         <button class="btn soft lg" data-speak="${esc(w.word)}">${icon('vol')}Nghe lại</button>
         <button class="btn lg" data-speak="${esc(w.word)}" data-rate="0.5">${icon('vol')}Đọc chậm</button></div>`
    : `<div class="qlabel">Gõ từ tiếng Anh có nghĩa là</div><div class="fm">${esc(w.meaning)}</div>${posTag(w.pos)}`;
  return `<div class="card q-card">${prompt}
      ${Study.hint && !ans ? `<div class="hint-mask">${esc(mask)}</div>` : ''}
      <form id="typeForm" style="margin-top:18px" autocomplete="off">
        <input id="typeIn" class="input type-input ${ans ? (ans === 'ok' ? 'ok' : 'bad') : ''}" placeholder="Gõ từ tiếng Anh…" value="${esc(Study.typed || '')}"
          autocapitalize="off" autocorrect="off" spellcheck="false" ${ans ? 'readonly' : ''}>
        ${ans ? '' : `<div class="row" style="margin-top:12px">
          <button type="button" class="btn" data-act="hint">${icon('eye', 'sm')}Gợi ý</button>
          <button type="button" class="btn ghost" data-act="skip">Không biết</button>
          <span class="spacer"></span><button type="submit" class="btn primary">Kiểm tra</button></div>`}
      </form>
    </div>
    ${ans ? `<div class="feedback ${ans === 'ok' ? 'ok' : 'bad'}">${ans === 'ok' ? '✓ Chính xác!' : '✗ Đáp án đúng là'}
        <div class="ans">${esc(w.word)} ${speakBtn(w.word)}</div>
        ${ans !== 'ok' && Study.typed ? `<div class="small diff" style="color:var(--text)">Bạn gõ: ${diffHTML(Study.typed, w.word)}</div>` : ''}
        <div class="small" style="color:var(--text)">${w.ipa ? esc(w.ipa) + ' · ' : ''}${esc(w.meaning)}</div></div>
      <div style="margin-top:14px"><button class="btn primary lg w100" data-act="next" id="nextBtn">Tiếp tục →</button></div>` : ''}`;
}
function diffHTML(typed, correct) {
  const a = typed, b = correct;
  return [...a].map((c, i) => c.toLowerCase() === (b[i] || '').toLowerCase() ? esc(c) : `<span class="x">${esc(c)}</span>`).join('') || '(trống)';
}
function checkTyped(w, giveUp = false) {
  if (Study.answered) return;
  const val = giveUp ? '' : $('#typeIn').value;
  if (!giveUp && !val.trim()) { $('#typeIn').focus(); return; }
  Study.typed = val;
  const ok = !giveUp && normAns(val) === normAns(w.word);
  Study.answered = ok ? 'ok' : 'bad';
  applyReview(w, ok ? (Study.hint ? 1 : 2) : 0);
  if (ok) Study.correct++; else { Study.wrong++; if (!Study.wrongIds.includes(w.id)) Study.wrongIds.push(w.id); }
  renderSession();
  TTS.speak(w.word);
  setTimeout(() => $('#nextBtn')?.focus(), 30);
}

function renderDone() {
  const total = Study.correct + Study.wrong;
  const pct = total ? Math.round(100 * Study.correct / total) : 0;
  const wrongs = Study.wrongIds.map(id => Store.byId(id)).filter(Boolean);
  $('#view').innerHTML = `<div class="session"><div class="card done">
    <div class="big" style="width:64px;height:64px;margin:0 auto 10px;border-radius:20px;display:grid;place-items:center;background:var(--success-soft);color:var(--success)">${icon('trophy', 'lg')}</div>
    <h2 style="margin:0">Hoàn thành phiên học!</h2>
    <div class="score">${pct}%</div>
    <div class="muted">${Study.correct} lượt đúng · ${Study.wrong} lượt sai · ${new Set(Study.ids).size} từ</div>
    ${wrongs.length ? `<h4 style="margin:22px 0 0;text-align:left">Từ cần ôn thêm</h4><ul>${wrongs.map(w => `<li><b>${esc(w.word)}</b><span class="muted" style="text-align:right">${esc(w.meaning.split('\n')[0])}</span></li>`).join('')}</ul>` : '<p>Tuyệt vời, bạn không sai từ nào! 🎉</p>'}
    <div class="row" style="justify-content:center;margin-top:18px">
      ${wrongs.length ? `<button class="btn primary" data-act="retry-wrong">${icon('repeat', 'sm')}Học lại từ sai</button>` : ''}
      <button class="btn" data-act="again">${icon('refresh', 'sm')}Phiên mới</button>
      <button class="btn ghost" data-act="end-session">Về trang Học</button>
    </div></div></div>`;
  Study.finished = true;
}

/* =========================================================
   MÀN HÌNH: LUYỆN VIẾT TAY
   ========================================================= */
const Write = {
  ids: null, source: 'all', idx: 0, focusId: null, guide: true, reveal: false, showMeaning: true,
  color: '', size: 5, eraser: false, strokes: [], drawing: null
};
const INK_COLORS = ['ink', '#2563eb', '#dc2626', '#059669', '#7c3aed'];

function writeList() {
  if (Write.ids) return Write.ids.map(id => Store.byId(id)).filter(Boolean);
  const w = Store.words;
  if (Write.source === 'unlearned') return w.filter(x => status(x) !== 'mastered');
  if (Write.source === 'starred') return w.filter(x => x.starred);
  if (Write.source === 'due') return w.filter(isDue);
  if (Write.source === 'random') return Write._rand && Write._rand.length === w.length ? Write._rand.map(id => Store.byId(id)).filter(Boolean) : (Write._rand = shuffle(w).map(x => x.id)).map(id => Store.byId(id));
  return w;
}

function renderWrite() {
  const view = $('#view');
  let list = writeList();
  if (Write.focusId) { const i = list.findIndex(w => w.id === Write.focusId); if (i < 0) { Write.ids = null; Write.source = 'all'; list = writeList(); } Write.idx = Math.max(0, list.findIndex(w => w.id === Write.focusId)); Write.focusId = null; }
  if (!list.length) {
    view.innerHTML = `<div class="card empty"><div class="big">${icon('pen', 'lg')}</div><h3>Chưa có từ để luyện viết</h3>
      <p>${Store.words.length ? 'Không có từ nào trong nhóm đã chọn.' : 'Hãy thêm từ vựng vào sổ trước.'}</p>
      ${Store.words.length ? `<button class="btn primary" data-act="write-all">Luyện tất cả các từ</button>` : `<button class="btn primary" data-act="add">${icon('plus')}Thêm từ</button>`}</div>`;
    return;
  }
  Write.idx = ((Write.idx % list.length) + list.length) % list.length;
  const w = list[Write.idx];
  const sources = [['all', 'Tất cả từ'], ['unlearned', 'Chưa thuộc'], ['due', 'Đến hạn ôn'], ['starred', '★ Đánh dấu'], ['random', 'Ngẫu nhiên']];
  const isPhone = matchMedia('(max-width: 860px)').matches;
  view.innerHTML = `<div class="write ${Write.full ? 'full' : ''}">
    <div class="card write-head">
      <button class="icon-btn" data-w="prev" aria-label="Từ trước">${icon('left')}</button>
      <div class="ww">
        ${Write.showMeaning ? `<div class="m">${esc(w.meaning.split('\n')[0])} ${posTag(w.pos)}</div>` : ''}
        <div class="w ${Write.reveal || Write.guide ? '' : 'blur'}">${esc(w.word)}</div>
        <div class="meta">${Write.idx + 1}/${list.length}${w.ipa ? ' · ' + esc(w.ipa) : ''} · đã viết ${w.stats.writes} lần</div>
      </div>
      ${speakBtn(w.word)}
      <button class="icon-btn" data-w="next" aria-label="Từ tiếp">${icon('right')}</button>
    </div>
    <div class="write-bar">
      ${Write.ids ? `<span class="chip active">Phiên học (${list.length})</span><button class="btn sm ghost" data-w="exit-session">Bỏ chọn</button>` :
        `<select class="input write-select" id="wSource">${sources.map(([v, l]) => `<option value="${v}" ${Write.source === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`}
      <button class="btn sm toggle-btn ${Write.guide ? 'active' : ''}" data-w="guide" title="Hiện chữ mẫu mờ để tô theo">${icon('eye', 'sm')}Mẫu</button>
      ${!Write.guide ? `<button class="btn sm toggle-btn ${Write.reveal ? 'active' : ''}" data-w="reveal">${Write.reveal ? 'Ẩn' : 'Đáp án'}</button>` : ''}
      <button class="btn sm toggle-btn ${Write.showMeaning ? 'active' : ''}" data-w="meaning">Nghĩa</button>
      <select class="input write-select lines-select" id="wLines" title="Số dòng trên bảng (ít dòng = chữ to hơn)">
        ${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${writeLines() === n ? 'selected' : ''}>${n} dòng</option>`).join('')}</select>
      <button class="btn sm toggle-btn ${Write.full ? 'active' : ''}" data-w="full" title="${Write.full ? 'Thu nhỏ' : 'Phóng to bảng viết toàn màn hình'}">${icon(Write.full ? 'shrink' : 'expand', 'sm')}${isPhone ? '' : (Write.full ? 'Thu nhỏ' : 'Toàn màn hình')}</button>
    </div>
    <div class="pad-box" id="padBox"><canvas id="padBg"></canvas><canvas id="padInk"></canvas></div>
    <div class="pad-tools">
      ${INK_COLORS.map(c => `<button class="swatch ${!Write.eraser && (Write.color || 'ink') === c ? 'active' : ''}" data-color="${c}" style="background:${c === 'ink' ? 'var(--ink)' : c}" aria-label="Màu bút"></button>`).join('')}
      <span class="sep"></span>
      ${[3, 6, 10].map(s => `<button class="size-dot ${Write.size === s ? 'active' : ''}" data-size="${s}" aria-label="Cỡ bút ${s}"><i style="width:${s + 2}px;height:${s + 2}px"></i></button>`).join('')}
      <button class="icon-btn toggle-btn ${Write.eraser ? 'active' : ''}" data-w="eraser" title="Tẩy">${icon('eraser')}</button>
      <button class="icon-btn" data-w="undo" title="Hoàn tác">${icon('undo')}</button>
      <button class="icon-btn" data-w="clear" title="Xoá bảng">${icon('trash')}</button>
      <span class="spacer"></span>
      <button class="btn primary" data-w="done">${icon('check', 'sm')}${isPhone ? 'Tiếp' : 'Xong · từ tiếp'}</button>
    </div>
  </div>`;
  document.body.classList.toggle('write-full', !!Write.full);
  $('#wLines').addEventListener('change', e => { Write.lines = +e.target.value; Store.settings.writeLines = Write.lines; Store.saveSettings(); drawBg(); redrawInk(); });
  $('#wSource')?.addEventListener('change', e => { Write.source = e.target.value; Write.idx = 0; Write._rand = null; Write.strokes = []; renderWrite(); });
  setupPad(w);
}

function setupPad(w) {
  const box = $('#padBox'), bg = $('#padBg'), ink = $('#padInk');
  if (!box) return;
  Write.word = w;
  const resize = () => {
    const r = box.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    for (const c of [bg, ink]) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0); }
    Write.cw = r.width; Write.ch = r.height;
    drawBg(); redrawInk();
  };
  resize();
  Write.resize = resize;
  if (document.fonts?.load) document.fonts.load('48px "Patrick Hand"').then(() => { if (Write.word === w) drawBg(); }).catch(() => {});

  const pos = e => { const r = ink.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, e.pointerType === 'pen' ? (e.pressure || .5) : .5]; };
  ink.onpointerdown = e => {
    if (Write.drawing && Write.drawing.pid !== e.pointerId) return;   // chống chạm nhầm lòng bàn tay
    e.preventDefault();
    ink.setPointerCapture(e.pointerId);
    const s = { color: Write.color || 'ink', size: Write.size, eraser: Write.eraser, pts: [pos(e)], pid: e.pointerId };
    Write.drawing = s; Write.strokes.push(s);
    drawDot(s);
  };
  ink.onpointermove = e => {
    const s = Write.drawing;
    if (!s || s.pid !== e.pointerId) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of (evs.length ? evs : [e])) { s.pts.push(pos(ev)); drawSegment(s, s.pts.length - 1); }
  };
  const end = e => { if (Write.drawing && Write.drawing.pid === e.pointerId) Write.drawing = null; };
  ink.onpointerup = end; ink.onpointercancel = end;
}

function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
function writeLines() {
  return Write.lines || Store.settings.writeLines || (matchMedia('(max-width: 860px)').matches ? 2 : 3);
}
function rowMetrics() {
  const rows = writeLines();
  return { rowH: (Write.ch - 8) / rows, rows };
}
function drawBg() {
  const c = $('#padBg'); if (!c) return;
  const ctx = c.getContext('2d');
  const W = Write.cw, H = Write.ch;
  ctx.clearRect(0, 0, W, H);
  const { rowH, rows } = rowMetrics();
  const rule = cssVar('--rule'), strong = cssVar('--rule-strong'), mid = cssVar('--rule-mid');
  const top0 = (H - rows * rowH) / 2;
  const w = Write.word;
  for (let r = 0; r < rows; r++) {
    const y = top0 + r * rowH;
    const asc = y + rowH * .18, xh = y + rowH * .42, base = y + rowH * .68, desc = y + rowH * .90;
    const line = (yy, color, dash = [], width = 1) => { ctx.beginPath(); ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.moveTo(14, yy); ctx.lineTo(W - 14, yy); ctx.stroke(); };
    line(asc, rule); line(xh, mid, [6, 6]); line(base, strong, [], 1.4); line(desc, rule);
    if (Write.guide && w && (r < 2 || rows <= 2)) {
      let fs = (base - asc) * 1.05;
      ctx.font = `${fs}px "Patrick Hand", "Comic Sans MS", cursive`;
      const maxW = W - 48;
      const tw = ctx.measureText(w.word).width;
      if (tw > maxW) { fs *= maxW / tw; ctx.font = `${fs}px "Patrick Hand", "Comic Sans MS", cursive`; }
      ctx.setLineDash([]);
      ctx.globalAlpha = r === 0 ? .30 : .15;
      ctx.fillStyle = cssVar('--ink');
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(w.word, 24, base);
      ctx.globalAlpha = 1;
    }
  }
  ctx.setLineDash([]);
}
function strokeStyle(ctx, s) {
  ctx.globalCompositeOperation = s.eraser ? 'destination-out' : 'source-over';
  ctx.strokeStyle = ctx.fillStyle = s.color === 'ink' ? cssVar('--ink') : s.color;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
}
const widthOf = (s, p) => (s.eraser ? s.size * 4 : s.size) * (0.55 + p * 0.9);
function drawDot(s) {
  const ctx = $('#padInk')?.getContext('2d'); if (!ctx) return;
  strokeStyle(ctx, s);
  const [x, y, p] = s.pts[0];
  ctx.beginPath(); ctx.arc(x, y, widthOf(s, p) / 2, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}
function drawSegment(s, i) {
  const ctx = $('#padInk')?.getContext('2d'); if (!ctx || i < 1) return;
  strokeStyle(ctx, s);
  const p0 = s.pts[i - 2] || s.pts[i - 1], p1 = s.pts[i - 1], p2 = s.pts[i];
  const m1 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2], m2 = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
  ctx.lineWidth = widthOf(s, p2[2]);
  ctx.beginPath(); ctx.moveTo(m1[0], m1[1]); ctx.quadraticCurveTo(p1[0], p1[1], m2[0], m2[1]); ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
}
function redrawInk() {
  const c = $('#padInk'); if (!c) return;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, Write.cw, Write.ch);
  for (const s of Write.strokes) { drawDot(s); for (let i = 1; i < s.pts.length; i++) drawSegment(s, i); }
}
function writeAction(a) {
  const list = writeList();
  if (a === 'prev' || a === 'next') { Write.idx += a === 'next' ? 1 : -1; Write.strokes = []; Write.reveal = false; renderWrite(); }
  else if (a === 'done') {
    const w = list[Write.idx];
    if (w && Write.strokes.length) { w.stats.writes++; Store.logDay('writes'); Store.upsert(w); }
    if (Write.ids && Write.idx >= list.length - 1) { toast('Đã luyện viết hết các từ trong phiên! 🎉', 'success'); Write.ids = null; Write.idx = 0; }
    else Write.idx++;
    Write.strokes = []; Write.reveal = false; renderWrite();
    const nw = writeList()[Write.idx]; if (nw && Store.settings.autoSpeak) TTS.speak(nw.word);
  }
  else if (a === 'undo') { Write.strokes.pop(); redrawInk(); }
  else if (a === 'clear') { Write.strokes = []; redrawInk(); }
  else if (a === 'eraser') { Write.eraser = !Write.eraser; renderWrite(); }
  else if (a === 'guide') { Write.guide = !Write.guide; renderWrite(); }
  else if (a === 'reveal') { Write.reveal = !Write.reveal; renderWrite(); }
  else if (a === 'meaning') { Write.showMeaning = !Write.showMeaning; renderWrite(); }
  else if (a === 'full') { Write.full = !Write.full; renderWrite(); window.scrollTo(0, 0); }
  else if (a === 'exit-session') { Write.ids = null; Write.idx = 0; Write.strokes = []; renderWrite(); }
}

/* =========================================================
   MÀN HÌNH: THỐNG KÊ
   ========================================================= */
function streak() {
  const log = Store.data.log;
  const active = k => { const d = log[k]; return d && ((d.reviews || 0) + (d.writes || 0)) > 0; };
  let n = 0, t = Date.now();
  if (!active(dayKey(t))) t -= DAY;
  while (active(dayKey(t))) { n++; t -= DAY; }
  return n;
}
function renderStats() {
  const view = $('#view');
  const words = Store.words, set = Store.settings, now = Date.now();
  const cnt = { new: 0, learning: 0, mastered: 0 };
  let reviews = 0, correct = 0, writes = 0;
  for (const w of words) { cnt[status(w)]++; reviews += w.stats.reviews; correct += w.stats.correct; writes += w.stats.writes; }
  const due = words.filter(isDue).length;
  const starred = words.filter(w => w.starred).length;
  const noEx = words.filter(w => !w.examples.length).length;
  const total = Math.max(1, words.length);
  const hard = words.filter(w => w.stats.reviews >= 2 && w.stats.wrong > 0).sort((a, b) => a.stats.correct / a.stats.reviews - b.stats.correct / b.stats.reviews).slice(0, 8);
  const addedWeek = words.filter(w => w.createdAt > now - 7 * DAY).length;
  const today = Store.data.log[dayKey()] || {};
  const goalPct = Math.min(100, Math.round(100 * (today.reviews || 0) / Math.max(1, set.dailyGoal)));
  const acc = reviews ? Math.round(100 * correct / reviews) : 0;
  const st = streak();
  // 14 ngày qua: lượt ôn đúng / sai
  const days = [...Array(14)].map((_, i) => { const t = now - (13 - i) * DAY; const k = dayKey(t); return { k, t, d: Store.data.log[k] || {} }; });
  const max = Math.max(1, ...days.map(x => x.d.reviews || 0));
  const dd = t => new Date(t).getDate() + '/' + (new Date(t).getMonth() + 1);
  // Lịch ôn 7 ngày tới (hôm nay gồm cả từ quá hạn)
  const sod = startOfDay();
  const fc = [...Array(7)].map((_, i) => ({ t: sod + i * DAY, n: 0 }));
  for (const w of words) {
    if (w.learned || !w.stats.reviews) continue;
    const i = Math.max(0, Math.floor((w.srs.due - sod) / DAY));
    if (i < 7) fc[i].n++;
  }
  const fmax = Math.max(1, ...fc.map(x => x.n));
  const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  // Lịch hoạt động 12 tuần (mỗi ô một ngày)
  const actOf = d => Object.entries(d || {}).reduce((s, [k, v]) => s + (k === 'correct' || k === 'added' || typeof v !== 'number' ? 0 : v), 0);
  const firstDay = sod - ((new Date(sod).getDay() + 6) % 7) * DAY - 11 * 7 * DAY;   // thứ Hai của 12 tuần trước
  const cells = [...Array(84)].map((_, i) => { const t = firstDay + i * DAY; const d = Store.data.log[dayKey(t)]; return { t, n: t > now ? -1 : actOf(d), d: d || {} }; });
  const hmax = Math.max(1, ...cells.map(c => c.n));
  const lvl = n => n <= 0 ? 0 : Math.min(4, Math.ceil(4 * n / hmax));
  const activeDays = cells.filter(c => c.n > 0).length;
  // Gợi ý học
  const tips = [];
  if (due) tips.push({ ic: 'clock', c: 'danger', t: `<b>${due} từ đến hạn ôn</b> – bạn sắp quên những từ này, ôn ngay bây giờ là hiệu quả nhất.`, b: 'Ôn ngay', act: 'study-due' });
  if (hard.length) tips.push({ ic: 'repeat', c: 'warn', t: `<b>${hard.length} từ hay quên</b> – ôn lại ngay bằng Thẻ ghi nhớ để nhớ chắc hơn.`, b: 'Ôn lại các từ này', act: 'study-hard' });
  if (cnt.new) tips.push({ ic: 'plus', c: 'primary', t: `<b>${cnt.new} từ mới</b> chưa học lần nào – học ${Math.min(cnt.new, set.newPerSession)} từ hôm nay.`, b: 'Học từ mới', act: 'study-new' });
  if ((today.reviews || 0) < set.dailyGoal) tips.push({ ic: 'target', c: 'primary', t: `Còn <b>${set.dailyGoal - (today.reviews || 0)} lượt ôn</b> nữa để đạt mục tiêu hôm nay (${set.dailyGoal} lượt).${!st ? ' Học 1 lượt để bắt đầu chuỗi ngày học.' : ''}` });
  if (noEx && words.length) tips.push({ ic: 'chat', c: 'success', t: `<b>${noEx} từ chưa có câu ví dụ</b> – tự đặt câu giúp nhớ cách dùng từ.`, b: 'Đặt câu', act: 'go-sentence' });
  if (starred) tips.push({ ic: 'star', c: 'warn', t: `<b>${starred} từ đã đánh dấu ★</b> – ôn riêng nhóm từ quan trọng.`, b: 'Ôn từ đánh dấu', act: 'study-starred' });
  if (!tips.length) tips.push({ ic: 'check', c: 'success', t: words.length ? 'Tuyệt vời! Hôm nay bạn đã hoàn thành mọi việc. Hãy thêm từ mới để học tiếp nhé.' : 'Hãy thêm vài từ vào sổ để bắt đầu học.', b: 'Thêm từ', act: 'add' });
  const legendRow = (k, c, label, n) => `<button type="button" class="dist-row" data-act="filter-${k}" title="Xem các từ ${label.toLowerCase()} trong sổ"><span class="sw" style="--c:${c}"></span><span>${label}</span><b>${n}</b><span class="muted small">${Math.round(100 * n / total)}%</span>${icon('right', 'sm')}</button>`;
  view.innerHTML = `
    <section class="card tips">
      <h3>${icon('sparkle', 'sm')}Gợi ý cho bạn hôm nay</h3>
      <ul class="tip-list">${tips.slice(0, 5).map(x => `<li><span class="tip-ic t-${x.c}">${icon(x.ic, 'sm')}</span><span class="tip-t">${x.t}</span>${x.b ? `<button class="btn sm ${x.c === 'danger' ? 'primary' : 'soft'}" data-act="${x.act}">${x.b}</button>` : ''}</li>`).join('')}</ul>
    </section>
    <div class="stats-grid">
      <div class="card stat"><div class="k">${icon('target', 'sm')}Hôm nay</div><div class="v">${today.reviews || 0}<small>/${set.dailyGoal}</small></div>
        <div class="meter" title="${goalPct}% mục tiêu"><i style="width:${goalPct}%"></i></div><div class="s">${goalPct >= 100 ? 'Đã đạt mục tiêu 🎉' : `${goalPct}% mục tiêu lượt ôn`}</div></div>
      <div class="card stat"><div class="k">${icon('flame', 'sm')}Chuỗi ngày học</div><div class="v">${st}<small> ngày</small></div><div class="s">${activeDays} ngày có học trong 12 tuần</div></div>
      <div class="card stat"><div class="k">${icon('book', 'sm')}Tổng số từ</div><div class="v">${words.length}</div><div class="s">+${addedWeek} từ trong 7 ngày qua</div></div>
      <div class="card stat"><div class="k">${icon('check', 'sm')}Tỉ lệ nhớ đúng</div><div class="v">${acc}<small>%</small></div>
        <div class="meter ok" title="${correct}/${reviews} lượt đúng"><i style="width:${acc}%"></i></div><div class="s">${reviews} lượt ôn · ${writes} lượt viết</div></div>
    </div>
    <div class="two-col">
      <div class="card pad"><h3>Lượt ôn tập 14 ngày qua</h3>
        <div class="legend"><span style="--c:var(--success)">Nhớ đúng</span><span style="--c:var(--danger)">Chưa đúng</span></div>
        <div class="bars">${days.map((x, i) => { const r = x.d.reviews || 0, c = Math.min(r, x.d.correct || 0); return `<div class="bar" title="${dd(x.t)}: ${r} lượt ôn (${c} đúng, ${r - c} chưa đúng) · ${x.d.added || 0} từ mới · ${x.d.writes || 0} lượt viết">
          <span class="n">${r || ''}</span>
          <div class="stack ${i === 13 ? 'today' : ''}" style="height:${100 * r / max}%">${r - c ? `<i class="bad" style="flex:${r - c}"></i>` : ''}${c ? `<i class="ok" style="flex:${c}"></i>` : ''}</div>
          ${r ? '' : '<div class="col zero"></div>'}
          <span class="d">${i === 13 ? 'H.nay' : dd(x.t)}</span></div>`; }).join('')}</div>
      </div>
      <div class="card pad"><h3>Mức độ ghi nhớ</h3>
        <div class="dist"><i style="width:${100 * cnt.mastered / total}%;background:var(--success)"></i><i style="width:${100 * cnt.learning / total}%;background:var(--warn)"></i><i style="width:${100 * cnt.new / total}%;background:var(--primary)"></i></div>
        <div class="dist-rows">${legendRow('mastered', 'var(--success)', 'Đã thuộc', cnt.mastered)}${legendRow('learning', 'var(--warn)', 'Đang học', cnt.learning)}${legendRow('new', 'var(--primary)', 'Mới', cnt.new)}</div>
        <h3 style="margin-top:20px">Từ hay quên nhất</h3>
        ${hard.length ? `<ul class="hard-list">${hard.map(w => { const p = Math.round(100 * w.stats.correct / w.stats.reviews); return `<li data-open="${w.id}"><b>${esc(w.word)}</b><span class="muted small hl-m">${esc(w.meaning.split('\n')[0])}</span><span class="hl-bar" title="Nhớ đúng ${p}%"><i style="width:${p}%"></i></span><span class="pct">${p}%</span></li>`; }).join('')}</ul>
          <button class="btn soft w100" style="margin-top:12px" data-act="study-hard">${icon('repeat', 'sm')}Ôn lại các từ này</button>` : '<p class="muted small">Chưa có từ nào hay quên. Hãy học vài phiên nhé!</p>'}
      </div>
    </div>
    <div class="two-col" style="margin-top:16px">
      <div class="card pad"><h3>Lịch ôn tập 7 ngày tới</h3>
        <p class="small muted" style="margin:0 0 4px">Số từ được hẹn ôn mỗi ngày. Ôn đều mỗi ngày để không bị dồn bài.</p>
        <div class="bars fc">${fc.map((x, i) => `<div class="bar" title="${i ? WD[new Date(x.t).getDay()] + ' ' + dd(x.t) : 'Hôm nay (gồm cả từ quá hạn)'}: ${x.n} từ cần ôn">
          <span class="n">${x.n || ''}</span><div class="col ${x.n ? '' : 'zero'} ${i ? '' : 'today'}" style="height:${100 * x.n / fmax}%"></div>
          <span class="d">${i ? WD[new Date(x.t).getDay()] : 'H.nay'}</span></div>`).join('')}</div>
        ${fc[0].n ? `<button class="btn primary w100" style="margin-top:12px" data-act="study-due">${icon('play', 'sm')}Ôn ${fc[0].n} từ của hôm nay</button>` : ''}
      </div>
      <div class="card pad"><h3>Hoạt động 12 tuần</h3>
        <p class="small muted" style="margin:0 0 8px">Mỗi ô là một ngày; màu càng đậm là học càng nhiều (ôn, viết, đặt câu, đọc, chơi).</p>
        <div class="heat-wrap"><div class="heat-days" aria-hidden="true"><span>T2</span><span></span><span>T4</span><span></span><span>T6</span><span></span><span>CN</span></div>
        <div class="heat">${cells.map(c => `<i class="h${c.n < 0 ? 'x' : lvl(c.n)}" title="${dd(c.t)}: ${c.n < 0 ? '' : c.n ? c.n + ' hoạt động (' + (c.d.reviews || 0) + ' lượt ôn)' : 'không học'}"></i>`).join('')}</div></div>
        <div class="heat-leg small muted">Ít <i class="h0"></i><i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i> Nhiều</div>
      </div>
    </div>`;
}

/* =========================================================
   MÀN HÌNH: CÀI ĐẶT
   ========================================================= */
let installPrompt = null;
function driveStatusHTML() {
  if (!Sync.connected()) {
    return `<div class="drive-box"><div class="av">${icon('cloud')}</div><div class="who"><b>Chưa kết nối</b><span class="small muted">Dữ liệu chưa được đưa lên Google Drive.</span></div>
      <button class="btn primary" data-act="drive-connect">${icon('cloud', 'sm')}Kết nối Google Drive</button></div>
`;
  }
  const name = localStorage.getItem('vn.name') || '';
  return `<div class="drive-box"><div class="av">${esc((name || Drive.email || 'G')[0].toUpperCase())}</div>
    <div class="who"><b>${esc(Drive.email || 'Tài khoản Google')}</b><span class="small muted">Drive › ${FOLDER} › ${esc(Drive.fileName())} · ${Sync.state === 'error' ? `<span style="color:var(--danger)">${esc(Sync.error)}</span>` : 'đồng bộ ' + fmtAgo(Sync.lastSync)}</span></div>
    <button class="btn primary" data-act="drive-sync">${icon('refresh', 'sm')}Đồng bộ ngay</button>
    <button class="btn ghost" data-act="drive-disconnect">${icon('logout', 'sm')}Ngắt kết nối</button></div>
    ${`<p class="small muted" style="margin:-4px 0 12px">Đang học trên máy tính công cộng / máy người khác? Khi học xong hãy bấm
      <button class="btn sm danger" data-act="drive-wipe-local" style="margin-left:4px">${icon('logout', 'sm')}Đăng xuất & xoá dữ liệu trên máy này</button></p>`}`;
}
function appAccountHTML() {
  if (!AppGate.email()) return '';
  return `<section class="card set-sec">
    <h3>${icon('logout')}Tài khoản ứng dụng</h3>
    <div class="drive-box"><div class="av">${esc((AppGate.info.name || AppGate.email())[0].toUpperCase())}</div>
      <div class="who"><b>${esc(AppGate.email())}</b><span class="small muted">${AppGate.info.isAdmin ? 'Quản trị viên' : 'Người dùng đã được cấp quyền'}</span></div>
      ${AppGate.info.isAdmin ? `<a class="btn primary" href="admin">${icon('settings', 'sm')}Quản trị người dùng</a>` : ''}
      <button class="btn ghost" data-act="app-logout">${icon('logout', 'sm')}Đăng xuất</button></div>
  </section>`;
}
function renderSettings() {
  const s = Store.settings;
  $('#view').innerHTML = `${appAccountHTML()}
  <section class="card set-sec">
    <h3>${icon('cloud')}Google Drive – học mọi lúc, mọi nơi</h3>
    <p class="desc">Toàn bộ dữ liệu nằm trong <b>một file duy nhất</b>: <b>Google Drive › ${FOLDER} › ${FNAME}</b> của tài khoản bạn đăng nhập. Điện thoại hay máy tính nào cũng dùng chung file này.</p>
    <div id="driveStatus">${driveStatusHTML()}</div>
    <div class="set-row"><div class="t"><b>Tự động đồng bộ</b><span>Bật: tự gửi thay đổi lên Drive và lấy dữ liệu mới khi mở ứng dụng. Tắt: chỉ đồng bộ khi bạn bấm “Đồng bộ ngay”.</span></div>
      <label class="switch"><input type="checkbox" id="sAuto" ${s.autoSync ? 'checked' : ''}><span></span></label></div>
  </section>

  <section class="card set-sec">
    <h3>${icon('help')}Giới thiệu &amp; hướng dẫn</h3>
    <div class="set-row"><div class="t"><b>Hướng dẫn sử dụng VocabNote</b><span>Giới thiệu các tính năng, cách kết nối Google Drive, cách học và ôn tập hiệu quả.</span></div>
      <button class="btn" data-go="help">${icon('help', 'sm')}Mở hướng dẫn</button></div>
  </section>

  <section class="card set-sec">
    <h3>${icon('vol')}Phát âm</h3>
    <div class="set-row"><div class="t"><b>Giọng đọc</b><span>Anh–Mỹ hoặc Anh–Anh</span></div>
      <select class="input" id="sAccent"><option value="en-US" ${s.accent === 'en-US' ? 'selected' : ''}>🇺🇸 Anh – Mỹ</option><option value="en-GB" ${s.accent === 'en-GB' ? 'selected' : ''}>🇬🇧 Anh – Anh</option><option value="en-AU" ${s.accent === 'en-AU' ? 'selected' : ''}>🇦🇺 Anh – Úc</option></select></div>
    <div class="set-row"><div class="t"><b>Chọn giọng cụ thể</b><span id="voiceInfo">Các giọng có sẵn trên thiết bị</span></div>
      <select class="input" id="sVoice" style="max-width:260px"></select></div>
    <div class="set-row"><div class="t"><b>Tốc độ đọc</b><span id="rateVal">${s.rate}×</span></div>
      <input type="range" id="sRate" min="0.5" max="1.3" step="0.05" value="${s.rate}">
      <button class="btn sm" data-speak="The quick brown fox jumps over the lazy dog.">${icon('vol', 'sm')}Thử</button></div>
    <div class="set-row"><div class="t"><b>Tự động đọc từ</b><span>Đọc to từ vựng khi mở thẻ, xem chi tiết.</span></div>
      <label class="switch"><input type="checkbox" id="sAutoSpeak" ${s.autoSpeak ? 'checked' : ''}><span></span></label></div>
  </section>

  <section class="card set-sec">
    <h3>${icon('target')}Mục tiêu học tập</h3>
    <div class="set-row"><div class="t"><b>Mục tiêu mỗi ngày</b><span>Số lượt ôn tập</span></div>
      <input class="input" type="number" id="sGoal" min="5" max="500" value="${s.dailyGoal}"></div>
    <div class="set-row"><div class="t"><b>Số từ mới mỗi phiên</b><span>Khi học “Đến hạn ôn + từ mới”</span></div>
      <input class="input" type="number" id="sNew" min="0" max="100" value="${s.newPerSession}"></div>
  </section>

  <section class="card set-sec">
    <h3>${icon('palette')}Giao diện</h3>
    <div class="set-row"><div class="t"><b>Chế độ màu</b></div>
      <select class="input" id="sTheme"><option value="auto" ${s.theme === 'auto' ? 'selected' : ''}>Theo hệ thống</option><option value="light" ${s.theme === 'light' ? 'selected' : ''}>Sáng</option><option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Tối</option></select></div>
    <div class="set-row"><div class="t"><b>Cài lên thiết bị</b><span>Dùng như ứng dụng riêng, mở nhanh từ màn hình chính, chạy cả khi offline.</span></div>
      <button class="btn" id="installBtn">${icon('phone', 'sm')}Cài ứng dụng</button></div>
  </section>

  <section class="card set-sec">
    <h3>${icon('db')}Dữ liệu</h3>
    <div class="set-row"><div class="t"><b>File Excel mẫu</b><span>Tải mẫu, điền từ vựng vào Excel / Google Sheets rồi nhập lại vào ứng dụng.</span></div>
      <button class="btn sm" data-act="xl-template">${icon('download', 'sm')}Tải file mẫu</button></div>
    <div class="set-row"><div class="t"><b>Xuất ra Excel</b><span>Toàn bộ sổ từ vựng kèm tiến độ học. Có thể sửa rồi nhập lại để cập nhật.</span></div>
      <button class="btn sm primary" data-act="xl-export">${icon('excel', 'sm')}Xuất Excel</button></div>
    <div class="set-row"><div class="t"><b>Nhập từ Excel</b><span>File .xlsx / .xls / .csv. Từ chưa có sẽ được thêm, từ đã có (trùng chữ) được cập nhật theo các ô có nội dung.</span></div>
      <button class="btn sm" data-act="import">${icon('upload', 'sm')}Chọn file</button><input type="file" id="importFile" accept=".xlsx,.xls,.csv,.ods,.json,application/json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" hidden></div>
    <div class="set-row"><div class="t"><b>Bản sao lưu đầy đủ (JSON)</b><span>Gồm cả lịch ôn tập, thống kê. Nhập lại bằng nút “Chọn file” ở trên.</span></div>
      <button class="btn sm" data-act="export-json">${icon('download', 'sm')}Tải bản sao lưu</button></div>
    <div class="set-row"><div class="t"><b>Đặt lại tiến độ học</b><span>Giữ từ vựng, xoá số lần học & lịch ôn</span></div>
      <button class="btn sm danger" data-act="reset-progress">Đặt lại</button></div>
    <div class="set-row"><div class="t"><b>Xoá toàn bộ từ vựng</b><span>Cũng sẽ xoá trên Google Drive khi đồng bộ. Không thể hoàn tác.</span></div>
      <button class="btn sm danger" data-act="wipe">${icon('trash', 'sm')}Xoá hết</button></div>
  </section>
  <p class="small muted" style="text-align:center">VocabNote v${APP_VERSION} · Dữ liệu của bạn chỉ lưu trên thiết bị và Google Drive của chính bạn.</p>`;

  fillVoiceSelect();
  const bind = (id, key, conv = v => v, after) => $(id).addEventListener('change', e => {
    s[key] = conv(e.target.type === 'checkbox' ? e.target.checked : e.target.value); Store.saveSettings(); after?.();
  });
  bind('#sAuto', 'autoSync', v => v, () => s.autoSync && Sync.schedule(300));
  bind('#sAccent', 'accent', v => v, () => { s.voiceURI = ''; Store.saveSettings(); fillVoiceSelect(); TTS.speak('Hello, welcome to VocabNote.'); });
  bind('#sVoice', 'voiceURI', v => v, () => TTS.speak('Hello, this is my voice.'));
  bind('#sAutoSpeak', 'autoSpeak');
  bind('#sGoal', 'dailyGoal', v => Math.max(1, +v || 20));
  bind('#sNew', 'newPerSession', v => Math.max(0, +v || 0));
  bind('#sTheme', 'theme', v => v, applyTheme);
  $('#sRate').addEventListener('input', e => { s.rate = +e.target.value; $('#rateVal').textContent = s.rate + '×'; Store.saveSettings(); });
  $('#importFile').addEventListener('change', e => { const f = e.target.files[0]; if (f) importFile(f); e.target.value = ''; });
  $('#installBtn').addEventListener('click', doInstall);
}
function fillVoiceSelect() {
  const sel = $('#sVoice'); if (!sel) return;
  const s = Store.settings;
  const vs = TTS.voices.filter(v => v.lang.replace('_', '-').toLowerCase().startsWith(s.accent.toLowerCase()));
  const list = vs.length ? vs : TTS.voices;
  sel.innerHTML = `<option value="">Tự động (khuyên dùng)</option>` + list.map(v => `<option value="${esc(v.voiceURI)}" ${v.voiceURI === s.voiceURI ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('');
  const info = $('#voiceInfo');
  if (info) info.textContent = !TTS.supported ? 'Trình duyệt không hỗ trợ đọc' : TTS.voices.length ? `${list.length} giọng phù hợp trên thiết bị này` : 'Đang tải danh sách giọng…';
}
function applyTheme() {
  const t = Store.settings.theme;
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  $('meta[name="theme-color"]').content = dark ? '#0b1020' : '#4f46e5';
  if (current === 'write') { drawBg(); redrawInk(); }
}
async function doInstall() {
  if (installPrompt) { installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; updateInstallUI(); return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  alert(ios
    ? 'Trên iPhone/iPad: mở trang bằng Safari → bấm nút Chia sẻ (ô vuông có mũi tên) → chọn “Thêm vào MH chính”.'
    : 'Trên Android (Chrome): bấm menu ⋮ → “Cài đặt ứng dụng” hoặc “Thêm vào màn hình chính”.\nTrên máy tính (Chrome/Edge): bấm biểu tượng cài đặt ở thanh địa chỉ.');
}
function updateInstallUI() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $('#installBtnSide').classList.toggle('hidden', !installPrompt || standalone);
}

/* ---------- Xuất / nhập ---------- */
async function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function exportJSON() {
  download(`vocabnote-sao-luu-${dayKey()}.json`, fileText(), 'application/json');
}
/* ---------- Excel ---------- */
let xlsxP = null;
function loadXLSX() {
  return xlsxP ||= new Promise((res, rej) => {
    if (window.XLSX) return res(window.XLSX);
    const sc = document.createElement('script');
    sc.src = 'vendor/xlsx.full.min.js';
    sc.onload = () => res(window.XLSX);
    sc.onerror = () => { xlsxP = null; rej(new Error('Không tải được thư viện Excel (kiểm tra kết nối mạng)')); };
    document.head.appendChild(sc);
  });
}
const XL_COLS = [
  ['word', 'Từ vựng (*)', 22], ['ipa', 'Phiên âm', 18], ['pos', 'Từ loại', 10], ['level', 'Cấp độ', 8], ['meaning', 'Nghĩa (*)', 30],
  ['colloc', 'Kết hợp từ & cụm từ', 30], ['family', 'Họ từ', 26], ['notes', 'Ghi chú & mẹo nhớ', 30],
  ['synonyms', 'Từ đồng nghĩa', 22], ['antonyms', 'Từ trái nghĩa', 18], ['related', 'Từ liên quan', 20],
  ['ex1', 'Ví dụ 1', 40], ['vi1', 'Dịch ví dụ 1', 36], ['gr1', 'Ngữ pháp ví dụ 1', 40],
  ['ex2', 'Ví dụ 2', 40], ['vi2', 'Dịch ví dụ 2', 36], ['gr2', 'Ngữ pháp ví dụ 2', 40],
  ['ex3', 'Ví dụ 3', 40], ['vi3', 'Dịch ví dụ 3', 36], ['gr3', 'Ngữ pháp ví dụ 3', 40],
  ['origin', 'Nguồn gốc (đoạn văn)', 40], ['originUrl', 'Link nguồn', 30], ['tags', 'Chủ đề', 16], ['starred', 'Đánh dấu (x)', 11]
];
const XL_STATS = [['Trạng thái', 11], ['Số lần học', 10], ['Tỉ lệ đúng (%)', 12], ['Ngày thêm', 12]];
const xlRow = w => [w.word, w.ipa, POS_SHORT[w.pos] || w.pos, w.level, w.meaning, w.colloc, w.family, w.notes, w.synonyms, w.antonyms, w.related,
  w.examples[0]?.en || '', w.examples[0]?.vi || '', w.examples[0]?.gr || '', w.examples[1]?.en || '', w.examples[1]?.vi || '', w.examples[1]?.gr || '',
  w.examples.slice(2).map(e => e.en).join(' | '), w.examples.slice(2).map(e => e.vi).join(' | ').replace(/^[\s|]+$/, ''), w.examples.slice(2).map(e => e.gr || '').join(' | ').replace(/^[\s|]+$/, ''),
  w.origin || '', w.originUrl || '', w.tags, w.starred ? 'x' : ''];
function xlGuideSheet(X) {
  const rows = [
    ['HƯỚNG DẪN NHẬP TỪ VỰNG VÀO VOCABNOTE'], [],
    ['1. Điền mỗi từ vựng trên một dòng ở trang "Từ vựng". Không đổi tên các cột ở dòng tiêu đề.'],
    ['2. Bắt buộc: cột "Từ vựng" và "Nghĩa". Các cột khác có thể để trống.'],
    ['3. Từ loại: n, v, adj, adv, pron, prep, conj, interj, phr v, idiom, phrase (hoặc ghi tiếng Việt: danh từ, động từ, tính từ…).'],
    ['4. Đồng nghĩa / trái nghĩa / từ liên quan / chủ đề: nhiều mục cách nhau bằng dấu phẩy. "Từ liên quan" là các từ khác trong sổ mà bạn muốn liên kết với từ này.'],
    ['   Nghĩa, Kết hợp từ & cụm từ, Họ từ: mỗi mục một dòng trong ô (Alt+Enter để xuống dòng), vd "resilience (n): khả năng phục hồi". Cấp độ: A1, A2, B1, B2, C1 hoặc C2.'],
    ['   Hình minh hoạ cho từng nghĩa không nằm trong Excel: hãy gắn hình trong ứng dụng (Sửa từ → Nghĩa & hình ảnh).'],
    ['5. Có tối đa 3 câu ví dụ mỗi từ. Mỗi câu có thể kèm bản dịch và phân tích ngữ pháp (không bắt buộc).'],
    ['6. Cột "Đánh dấu": gõ x để đánh dấu sao cho từ đó.'],
    ['   Nguồn gốc (đoạn văn): câu / đoạn văn nơi bạn gặp từ. Link nguồn: đường link bài báo, video… (nhiều link thì mỗi link một dòng trong ô).'],
    ['7. Lưu file rồi vào ứng dụng: Cài đặt → Dữ liệu → Nhập từ Excel → Chọn file.'],
    ['8. Từ chưa có trong sổ sẽ được THÊM MỚI. Từ đã có (cùng cách viết) sẽ được CẬP NHẬT theo các ô có nội dung; ô trống giữ nguyên dữ liệu cũ.'],
    ['9. Các cột Trạng thái, Số lần học, Tỉ lệ đúng, Ngày thêm (trong file xuất ra) chỉ để xem, ứng dụng bỏ qua khi nhập.']
  ];
  const ws = X.utils.aoa_to_sheet(rows); ws['!cols'] = [{ wch: 120 }];
  return ws;
}
function xlWorkbook(X, rows, withStats) {
  const head = XL_COLS.map(c => c[1]).concat(withStats ? XL_STATS.map(c => c[0]) : []);
  const ws = X.utils.aoa_to_sheet([head, ...rows]);
  ws['!cols'] = XL_COLS.map(c => ({ wch: c[2] })).concat(withStats ? XL_STATS.map(c => ({ wch: c[1] })) : []);
  ws['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(1, rows.length), c: head.length - 1 } }) };
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, ws, 'Từ vựng');
  X.utils.book_append_sheet(wb, xlGuideSheet(X), 'Hướng dẫn');
  return wb;
}
async function exportTemplate() {
  try {
    const X = await loadXLSX();
    const rows = [
      ['resilient', '/rɪˈzɪliənt/', 'adj', 'B2', 'kiên cường\nmau phục hồi (vật liệu, nền kinh tế)', 'resilient to/against something\nremarkably resilient', 'resilience (n): khả năng phục hồi\nresiliently (adv)',
        'Hay dùng trong bài viết IELTS.', 'tough, adaptable', 'fragile', 'tough',
        'Children are often more resilient than adults.', 'Trẻ em thường kiên cường hơn người lớn.', 'Tính từ làm vị ngữ sau "are"; so sánh hơn của tính từ dài: more + adj + than.',
        'The economy proved resilient.', 'Nền kinh tế tỏ ra vững vàng.', 'Tính từ đứng sau liên động từ "prove" (prove + adj = tỏ ra…).', '', '', '', 'IELTS, tính cách', 'x'],
      ['take something for granted', '', 'idiom', 'B2', 'coi là điều hiển nhiên', '', '', '', '', 'appreciate', '',
        'We often take our health for granted.', 'Chúng ta thường coi sức khỏe là điều hiển nhiên.', 'Cấu trúc take + tân ngữ + for granted; hiện tại đơn, trạng từ tần suất "often" đứng trước động từ thường.',
        '', '', '', '', '', '', 'thành ngữ', '']
    ];
    X.writeFile(xlWorkbook(X, rows, false), 'VocabNote-mau-nhap-tu-vung.xlsx');
  } catch (e) { toast(e.message, 'error'); }
}
async function exportExcel() {
  try {
    const X = await loadXLSX();
    const rows = Store.words.map(w => [...xlRow(w), STATUS_LABEL[status(w)], w.stats.reviews, accuracy(w) ?? '', fmtDate(w.createdAt)]);
    X.writeFile(xlWorkbook(X, rows, true), `VocabNote-tu-vung-${dayKey()}.xlsx`);
  } catch (e) { toast(e.message, 'error'); }
}
function parsePos(v) {
  const t = String(v || '').trim().toLowerCase().replace(/\.$/, '');
  if (!t) return '';
  const vi = { 'danh từ': 'noun', 'động từ': 'verb', 'tính từ': 'adjective', 'trạng từ': 'adverb', 'phó từ': 'adverb', 'đại từ': 'pronoun', 'giới từ': 'preposition',
    'liên từ': 'conjunction', 'thán từ': 'interjection', 'cụm động từ': 'phrasal verb', 'thành ngữ': 'idiom', 'cụm từ': 'phrase', 'kết hợp từ': 'collocation' };
  if (vi[t]) return vi[t];
  if (POS.some(p => p[0] === t)) return t;
  const short = Object.entries(POS_SHORT).find(([, sh]) => sh === t);
  if (short) return short[0];
  return { 'phrasal': 'phrasal verb', 'adjective': 'adjective', 'n.': 'noun' }[t] || t;
}
async function importExcel(file) {
  const X = await loadXLSX();
  const wb = X.read(await file.arrayBuffer(), { type: 'array' });
  const sheetName = wb.SheetNames.find(n => n !== 'Hướng dẫn') || wb.SheetNames[0];
  const rows = X.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '', raw: false });
  const norm = h => String(h || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
  const alias = { 'từ': 'word', 'tu vung': 'word', 'word': 'word', 'nghia': 'meaning', 'nghĩa': 'meaning', 'meaning': 'meaning', 'ipa': 'ipa', 'pos': 'pos',
    'notes': 'notes', 'ghi chú': 'notes', 'ghi chú cách dùng': 'notes', 'level': 'level', 'cefr': 'level', 'colloc': 'colloc', 'kết hợp từ': 'colloc',
    'family': 'family', 'related': 'related', 'origin': 'origin', 'nguồn gốc': 'origin', 'link': 'originUrl', 'url': 'originUrl', 'originurl': 'originUrl', 'synonyms': 'synonyms', 'antonyms': 'antonyms', 'tags': 'tags', 'examples': 'examples' };
  let hi = rows.findIndex(r => r.some(c => ['từ vựng', 'word', 'từ'].includes(norm(c))));
  if (hi < 0) throw new Error('Không tìm thấy dòng tiêu đề có cột "Từ vựng". Hãy dùng file mẫu.');
  const idx = {};
  rows[hi].forEach((h, i) => {
    const n = norm(h);
    const col = XL_COLS.find(c => norm(c[1]) === n);
    const key = col ? col[0] : alias[n];
    if (key && idx[key] === undefined) idx[key] = i;
  });
  const truthy = v => /^(x|1|có|co|yes|true|★|\*)$/i.test(String(v).trim());
  let added = 0, updated = 0, skipped = 0;
  for (const r of rows.slice(hi + 1)) {
    const g = k => idx[k] === undefined ? '' : String(r[idx[k]] ?? '').trim();
    const word = g('word').replace(/\s+/g, ' ');
    if (!word) continue;
    const exs = [];
    for (const n of [1, 2, 3]) {
      const sp = k => g(k + n).split('|').map(x => x.trim());
      const ens = sp('ex'), vis = sp('vi'), grs = sp('gr');
      ens.forEach((en, i) => { if (en) exs.push({ en, vi: vis[i] || '', gr: grs[i] || '' }); });
    }
    if (!exs.length && g('examples')) g('examples').split('|').forEach(x => { const [en, vi = '', gr = ''] = x.split('::'); if (en.trim()) exs.push({ en: en.trim(), vi: vi.trim(), gr: gr.trim() }); });
    const lv = g('level').toUpperCase();
    const fields = { ipa: g('ipa'), pos: parsePos(g('pos')), level: LEVELS.includes(lv) ? lv : '', meaning: cleanLines(g('meaning')),
      colloc: cleanLines(g('colloc')), family: cleanLines(g('family')), notes: g('notes'),
      synonyms: splitList(g('synonyms')).join(', '), antonyms: splitList(g('antonyms')).join(', '), related: splitList(g('related')).join(', '), tags: splitList(g('tags')).join(', '),
      origin: g('origin').slice(0, ORIGIN_MAX), originUrl: originLinks(g('originUrl').replace(/\s+/g, '\n')).join('\n') };
    const cur = Store.findByText(word);
    if (cur) {
      const before = wordSig(cur);
      for (const [k, v] of Object.entries(fields)) if (v) cur[k] = v;
      if (exs.length) cur.examples = exs;
      if (idx.starred !== undefined && g('starred') !== '') cur.starred = truthy(g('starred'));
      if (wordSig(cur) !== before) { cur.updatedAt = Date.now(); updated++; } else skipped++;
    } else {
      if (!fields.meaning) { skipped++; continue; }
      const w = Object.assign(blankWord(), fields, { word, examples: exs, starred: truthy(g('starred')) });
      Store.data.words.unshift(w); Store.logDay('added'); added++;
    }
  }
  Store.save();
  refreshCurrent();
  toast(`Excel: thêm ${added} từ mới, cập nhật ${updated} từ${skipped ? `, bỏ qua ${skipped} dòng (không đổi hoặc thiếu nghĩa)` : ''}`, 'success');
}
async function importFile(file) {
  if (!/\.json$/i.test(file.name)) {
    try { await importExcel(file); } catch (e) { toast('Không nhập được file: ' + e.message, 'error'); }
    return;
  }
  try {
    const text = await file.text();
    const j = JSON.parse(text.replace(/^\ufeff/, ''));
    const mode = Store.words.length ? await askMergeMode(text) : 'replace';
    if (!mode) return;
    const n = adoptFile(j, mode);
    Store.save();
    refreshCurrent();
    toast(`Đã nhập dữ liệu từ ${file.name} (${n} thay đổi)`, 'success');
  } catch (e) { toast('File không hợp lệ: ' + e.message, 'error'); }
}

/* =========================================================
   SỰ KIỆN TOÀN CỤC
   ========================================================= */
document.addEventListener('click', () => setTimeout(updateNavActive, 0));   // phiên học / trò chơi đổi mà không đổi trang
document.addEventListener('click', e => {
  const t = e.target;
  const pin = t.closest('[data-pin]');
  if (pin) { e.preventDefault(); e.stopPropagation(); togglePin(pin.dataset.pin); return; }
  const pg = t.closest('[data-pin-go]');
  if (pg) { const f = pinFeatures()[pg.dataset.pinGo]; if (f && !f.on()) f.run(); return; }
  const rb = t.closest('[data-rec]');
  if (rb) { e.stopPropagation(); Rec.toggle(rb.dataset.rec); return; }
  const rp = t.closest('[data-rec-play]');
  if (rp) { e.stopPropagation(); Rec.play(rp.dataset.recPlay); return; }
  const rc = t.closest('[data-rec-cmp]');
  if (rc) { e.stopPropagation(); Rec.compare(rc.dataset.recCmp, rc.closest('[data-rec-wrap]')?.dataset.text || ''); return; }
  const sp = t.closest('[data-speak]');
  if (sp) { e.stopPropagation(); TTS.speak(sp.dataset.speak, sp.dataset.rate ? +sp.dataset.rate : undefined); return; }
  const star = t.closest('[data-star]');
  if (star) {
    e.stopPropagation();
    const w = Store.byId(star.dataset.star); if (!w) return;
    w.starred = !w.starred; Store.upsert(w);
    $$(`[data-star="${w.id}"]`).forEach(b => b.classList.toggle('on', w.starred));
    if (current === 'list' && ListState.filter === 'starred') renderListItems();
    return;
  }
  const nav = t.closest('[data-nav]');
  if (nav) { if (nav.dataset.nav === 'study' && Study.active && current === 'study') { /* giữ phiên */ } go(nav.dataset.nav); return; }
  if (t.closest('[data-close]')) { t.closest('dialog')?.close(); return; }
  const open = t.closest('[data-open]');
  if (open) { openDetail(open.dataset.open); return; }
  const filter = t.closest('[data-filter]');
  if (filter) { ListState.filter = filter.dataset.filter; ListState.limit = 60; renderListItems(); return; }
  const mo = t.closest('[data-mopt]');
  if (mo) { openModeOpts(mo.dataset.mopt); return; }
  const mode = t.closest('[data-mode]');
  if (mode) { startSession(mode.dataset.mode); return; }
  const rq = t.closest('[data-rate-q]');
  if (rq) { rateCard(+rq.dataset.rateQ); return; }
  const opt = t.closest('[data-opt]');
  if (opt) { answerQuiz(opt.dataset.opt); return; }
  const wa = t.closest('[data-w]');
  if (wa) { writeAction(wa.dataset.w); return; }
  const col = t.closest('[data-color]');
  if (col) { Write.color = col.dataset.color; Write.eraser = false; renderWrite(); return; }
  const sz = t.closest('[data-size]');
  if (sz) { Write.size = +sz.dataset.size; renderWrite(); return; }
  if (t.closest('#flashCard') && !Study.revealed && !t.closest('button')) { revealCard(); return; }

  const act = t.closest('[data-act]')?.dataset.act;
  if (!act) return;
  switch (act) {
    case 'add': openEditor(null); break;
    case 'add-q': openEditor(null, ListState.q.trim()); break;
    case 'sample': addSampleWords(); break;
    case 'more': ListState.limit += 100; renderListItems(); break;
    case 'study-due': startSession('flash', buildQueue('due', +Store.settings.sessionSize)); break;
    case 'study-hard': startSession('flash', buildQueue('hard', 20)); break;
    case 'study-new': { const ids = shuffle(Store.words.filter(w => status(w) === 'new' && !w.learned)).slice(0, Store.settings.newPerSession).map(w => w.id); if (ids.length) startSession('flash', ids); break; }
    case 'study-starred': startSession('flash', buildQueue('starred', 0)); break;
    case 'go-sentence': Sent.poolIds = Store.words.filter(w => !w.examples.length).map(w => w.id); Sent.id = null; go('sentence'); break;
    case 'filter-new': case 'filter-learning': case 'filter-mastered': ListState.filter = act.slice(7); ListState.limit = 60; go('list'); break;
    case 'reveal': revealCard(); break;
    case 'next': nextCard(); break;
    case 'hint': Study.hint = true; Study.typed = $('#typeIn')?.value || ''; renderSession(); break;
    case 'skip': checkTyped(Store.byId(Study.ids[Study.idx]), true); break;
    case 'end-session': Study.active = false; renderStudy(); break;
    case 'retry-wrong': startSession(Study.mode, shuffle(Study.wrongIds)); break;
    case 'again': { const m = Study.mode; Study.active = false; startSession(m); break; }
    case 'write-all': Write.ids = null; Write.source = 'all'; renderWrite(); break;
    case 'drive-connect': if (!Sync.clientId()) showGate(); else Sync.run(true).then(() => current === 'settings' && renderSettings()); break;
    case 'drive-sync': Sync.run(true); break;
    case 'drive-wipe-local':
      if (confirm('Đăng xuất Google và XOÁ toàn bộ dữ liệu VocabNote trong trình duyệt của máy này?\nDữ liệu trên Google Drive vẫn còn nguyên.')) {
        clearTimeout(Sync.timer); Drive.disconnect();
        Object.keys(localStorage).filter(k => k.startsWith('vn.')).forEach(k => localStorage.removeItem(k));
        IDB.del('cidFile').catch(() => {}).finally(() => { location.hash = ''; location.reload(); });   // xoá cả dữ liệu cũ của bản ≤1.14
      }
      break;
    case 'xl-template': exportTemplate(); break;
    case 'xl-export': exportExcel(); break;
    case 'gate-connect': gateConnect(); break;
    case 'gate-offline': hideGate(); toast('Đang dùng dữ liệu đã tải lần trước. Bấm nút Drive ở góc trên để đồng bộ khi sẵn sàng.'); break;
    case 'rate-info': Study.rateInfo = !Study.rateInfo; renderSession(); break;
    case 'app-logout': e.preventDefault(); AppGate.logout(); break;
    case 'drive-disconnect':
      if (confirm('Ngắt kết nối Google Drive? Dữ liệu trên Drive vẫn còn nguyên. Để dùng tiếp ứng dụng bạn sẽ cần kết nối lại.')) { Drive.disconnect(); Sync.setState('off'); renderSettings(); showGate(); }
      break;
    case 'export-json': exportJSON(); break;
    case 'import': $('#importFile').click(); break;
    case 'reset-progress':
      if (confirm('Đặt lại toàn bộ tiến độ học (số lần học, lịch ôn, trạng thái đã thuộc)?')) {
        const b = blankWord();
        Store.words.forEach(w => { w.srs = { ...b.srs }; w.stats = { ...b.stats }; w.learned = false; w.updatedAt = Date.now(); });
        Store.data.log = {}; Store.save(); toast('Đã đặt lại tiến độ');
      }
      break;
    case 'wipe':
      if (confirm('Xoá TOÀN BỘ từ vựng? Hành động này không thể hoàn tác.') && confirm('Bạn chắc chắn chứ?')) {
        const now = Date.now(); Store.words.forEach(w => { Store.data.deleted[w.id] = now; });
        Store.data.words = []; Store.save(); toast('Đã xoá toàn bộ'); go('list');
      }
      break;
  }
});

// Đóng dialog khi bấm ra ngoài (nền mờ)
$$('dialog').forEach(d => d.addEventListener('click', e => {
  if (e.target !== d) return;
  const r = d.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
}));
$('#detail').addEventListener('close', () => { if (TTS.supported) speechSynthesis.cancel(); Rec.stop(); Rec.audio?.pause(); });

$('#addBtn').addEventListener('click', () => openEditor(null));
$('#fab').addEventListener('click', () => openEditor(null));
$('#syncPill').addEventListener('click', () => { if (!Sync.connected() || !Sync.clientId()) showGate(); else Sync.run(true); });
$('#installBtnSide').addEventListener('click', doInstall);
document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  if (VIEWS[current]?.ownKeys) return;
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if (current === 'study' && Study.active && !Study.finished) {
    if (Study.mode === 'flash' && !typing) {
      if ((e.key === ' ' || e.key === 'Enter') && !Study.revealed) { e.preventDefault(); revealCard(); }
      else if (Study.revealed && ['1', '2', '3', '4'].includes(e.key)) rateCard(+e.key - 1);
    } else if (Study.mode === 'quiz' && !typing) {
      if (!Study.answered && ['1', '2', '3', '4'].includes(e.key)) { const id = Study.opts?.[+e.key - 1]; if (id) answerQuiz(id); }
      else if (Study.answered && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); nextCard(); }
    }
    return;
  }
  if (!typing && current === 'list' && (e.key === '/' )) { e.preventDefault(); $('#q')?.focus(); }
  if (!typing && (e.key === 'n' || e.key === 'N') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); openEditor(null); }
});

let resizeT;
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (current === 'write') Write.resize?.(); }, 120); });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Sync.connected() && Drive.hasToken() && Date.now() - Sync.lastSync > 30e3) Sync.run(false);
  if (document.visibilityState === 'hidden' && Sync.state === 'pending') Sync.run(false);
});
setInterval(() => { if (document.visibilityState === 'visible' && Sync.connected() && Drive.hasToken() && !Sync.busy) Sync.run(false); else renderSyncUI(); }, 5 * 60e3);

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; updateInstallUI(); });
window.addEventListener('appinstalled', () => { installPrompt = null; updateInstallUI(); toast('Đã cài VocabNote!', 'success'); });

/* Kho IndexedDB nhỏ (bản ≤1.14 lưu quyền đọc file mã kết nối ở đây; nay chỉ còn dùng để xoá sạch) */
const IDB = {
  db: null,
  open() {
    return this.db ||= new Promise((res, rej) => {
      const r = indexedDB.open('vocabnote', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  },
  async run(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => { const q = fn(db.transaction('kv', mode).objectStore('kv')); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  },
  get(k) { return this.run('readonly', s => s.get(k)); },
  set(k, v) { return this.run('readwrite', s => s.put(v, k)); },
  del(k) { return this.run('readwrite', s => s.delete(k)); }
};
/* =========================================================
   MÀN HÌNH KẾT NỐI GOOGLE DRIVE (khi mở ứng dụng)
   ========================================================= */
let gateMsg = '', gateBusy = false;
const isLocalDev = () => ['localhost', '127.0.0.1'].includes(location.hostname);
function showGate(msg = '') {
  gateMsg = msg; gateBusy = false;
  $('#gate').classList.remove('hidden'); renderSyncBanner('off');
  document.body.classList.add('gated');
  renderGate();
}
function renderGate() {
  const gate = $('#gate');
  if (gate.classList.contains('hidden')) return;
  const back = Sync.connected() || !!Drive.email;
  const email = AppGate.email(), name = AppGate.info?.name || '';
  const first = name.trim().split(/\s+/).pop();
  // Chạy thử trên máy không có máy chủ (dev-server.py): cho nhập mã kết nối tạm thời, chỉ giữ trong bộ nhớ
  const dev = !AppGate.info && isLocalDev();
  const noInfo = !Sync.clientId() && !dev;
  const label = gateBusy ? 'Đang kết nối…' : Drive.needConsent ? 'Cấp quyền Google Drive &amp; kết nối' : noInfo ? 'Thử kết nối lại' : 'Kết nối Google Drive';
  gate.innerHTML = `<div class="gate-card card" role="dialog" aria-labelledby="gateTitle">
    <div class="gate-brand"><img src="icons/icon.svg" width="44" height="44" alt=""><div><b>VocabNote</b><span>Sổ tay từ vựng tiếng Anh</span></div></div>
    <div class="gate-head">
      <h2 id="gateTitle">${back ? 'Chào mừng bạn trở lại' : 'Chào mừng bạn'}${first ? `, ${esc(first)}` : ''}!</h2>
      <p class="muted">${back ? 'Kết nối Google Drive để tải sổ từ vựng và đồng bộ những gì bạn học trên mọi thiết bị.'
        : 'Sổ từ vựng của bạn được lưu an toàn trong Google Drive của chính bạn và dùng chung trên mọi máy tính, điện thoại.'}</p>
    </div>
    ${email ? `<div class="gate-acct">
      <div class="av" aria-hidden="true">${esc((name || email)[0].toUpperCase())}</div>
      <div class="who"><b>${esc(name || email)}</b><span>${name ? esc(email) : 'Tài khoản đã đăng nhập'}</span></div>
      <div class="acts">${AppGate.info.isAdmin ? `<a href="admin" title="Trang quản trị">Quản trị</a>` : ''}<a href="#" data-act="app-logout" title="Đăng xuất để dùng tài khoản khác">Đổi tài khoản</a></div>
    </div>` : ''}
    ${dev ? `<div class="gate-dev"><label for="gateDevCid">Chạy thử trên máy: Google OAuth Client ID</label>
      <input id="gateDevCid" type="password" autocomplete="off" spellcheck="false" placeholder="xxxx.apps.googleusercontent.com" value="${esc(Sync.cid)}"></div>` : ''}
    <button class="btn primary lg w100 gate-go" data-act="gate-connect" ${gateBusy ? 'disabled aria-busy="true"' : ''}>${gateBusy ? '<span class="spin" aria-hidden="true"></span>' : icon('cloud')}${label}</button>
    ${(Drive.needConsent || !Sync.connected()) && !noInfo ? `<p class="gs-consent small ${Drive.needConsent ? 'warn' : ''}">Trong cửa sổ Google, hãy <b>tích ô Google Drive</b> (hoặc <b>Chọn tất cả</b>) rồi bấm <b>Tiếp tục</b> để ứng dụng lưu được dữ liệu.</p>` : ''}
    ${back && Store.words.length ? `<button class="btn ghost w100" data-act="gate-offline">Học tạm với dữ liệu trên máy này (${Store.words.length} từ)</button>` : ''}
    <div class="gate-err" id="gateErr" role="alert">${esc(gateMsg || (noInfo ? 'Chưa nhận được thông tin kết nối từ máy chủ. Kiểm tra mạng rồi bấm “Thử kết nối lại”.' : ''))}</div>
    <ul class="gate-trust">
      <li>${icon('folder', 'sm')}<span>Dữ liệu nằm trong <b class="nw">Google Drive ›</b> <b class="nw">${FOLDER} ›</b> <b class="nw">${FNAME}</b> của bạn: đã có thì tải về, chưa có thì tự tạo.</span></li>
      <li>${icon('check', 'sm')}<span>Ứng dụng chỉ thấy file do chính nó tạo, không đọc các file khác trong Drive.</span></li>
    </ul>
    <div class="gate-links"><button type="button" class="link-btn" data-help-dlg>${icon('help', 'sm')}Giới thiệu &amp; hướng dẫn sử dụng</button></div>
  </div>`;
}
function hideGate() { $('#gate').classList.add('hidden'); document.body.classList.remove('gated'); renderSyncBanner(Sync.connected() ? Sync.state : 'off'); }
async function gateConnect() {
  if (gateBusy) return;
  gateMsg = '';
  if (!AppGate.info && isLocalDev()) {
    const v = ($('#gateDevCid')?.value || '').trim();
    if (!/^[0-9]+-[a-z0-9_]+\.apps\.googleusercontent\.com$/i.test(v)) { gateMsg = 'Hãy nhập Google OAuth Client ID để chạy thử.'; renderGate(); return; }
    Sync.cid = v;
  }
  gateBusy = true; renderGate();
  // Mở ứng dụng lúc mất mạng thì chưa có mã kết nối → hỏi lại máy chủ
  if (!Sync.clientId() && (await AppGate.load()) === 'redirect') return;
  if (!Sync.clientId()) { gateBusy = false; renderGate(); return; }
  await Sync.run(true, { pick: !AppGate.email() && !Drive.email });
  gateBusy = false;
  if (Sync.state === 'ok') { hideGate(); if (current === 'settings') renderSettings(); else route(); }
  else if (!$('#gate').classList.contains('hidden')) { gateMsg = Sync.error || 'Chưa kết nối được. Hãy thử lại.'; renderGate(); }
}
/* =========================================================
   KHỞI ĐỘNG
   ========================================================= */
function init() {
  Store.load();
  applyTheme();
  buildNav();
  TTS.init();
  Drive.restore();
  window.addEventListener('hashchange', route);
  route();
  updateBadges();
  if (Sync.connected()) Sync.state = Drive.hasToken() ? 'idle' : 'auth';
  renderSyncUI();
  // Thông tin liên hệ nằm trong trang Giới thiệu & hướng dẫn (không hiện ở chân menu)
  const slogan = '<span class="slogan">Tiếng Anh mở rộng chân trời của bạn</span>';
  $('#appFoot').innerHTML = slogan; $('#sideContact').innerHTML = slogan;   // điện thoại: dưới thanh menu; máy tính/máy tính bảng: dưới ô đồng bộ
  // Dọn dữ liệu của các bản cũ: mã kết nối từng lưu trong trình duyệt (bản 1.2) / quyền đọc file mã kết nối (bản ≤1.14)
  if ('clientId' in Store.settings) { delete Store.settings.clientId; Store.saveSettings(); }
  IDB.del('cidFile').catch(() => {});
  // Mỗi lần mở: máy chủ xác nhận tài khoản và cấp mã kết nối → hiện màn hình kết nối Google Drive
  AppGate.load().then(g => {
    if (g === 'redirect') return;
    showGate();
    if (current === 'settings') renderSettings();
  });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW', err));
  }
}
// Chạy sau khi mọi file script (app.js, learn.js) đã nạp xong
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
