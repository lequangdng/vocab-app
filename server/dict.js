// VocabNote – Tra từ điển Anh–Việt từ nguồn MỞ + AI bổ sung (thay cho việc đọc hộ vdict.com / Naver / tudien.net).
//   GET  /api/dict?q=từ   → dữ liệu mở (Wiktionary tiếng Việt + Free Dictionary API) + phần AI nếu đã có trong bộ nhớ đệm
//   POST /api/dict/ai {q} → AI (Claude, mặc định Haiku – rẻ nhất) soạn mục từ: nghĩa tiếng Việt, ví dụ có dịch, ghi chú, cụm từ…
// Nguồn và giấy phép:
//   - Wiktionary tiếng Việt (vi.wiktionary.org) – CC BY-SA 4.0: phiên âm, nghĩa tiếng Việt theo từ loại, ví dụ có dịch, thành ngữ.
//   - Free Dictionary API (dictionaryapi.dev, dữ liệu Wiktionary tiếng Anh, CC BY-SA): phiên âm, âm đọc, định nghĩa Anh–Anh, đồng/trái nghĩa.
//   - AI: nội dung do Claude tự soạn, không chép từ điển nào.
// Kết quả lưu trong bảng D1 dict_cache: dữ liệu mở giữ 30 ngày; phần AI giữ lâu dài và dùng chung cho mọi người
// (mỗi từ chỉ tốn tiền AI một lần). Trả về cùng dạng "nguồn" mà app.js (mergeDict) đang dùng để tổng hợp.
import { ensure, today, usage, bump, askClaude, clip } from './ai.js';

export const DICT_POS = ['noun', 'verb', 'adjective', 'adverb', 'pronoun', 'preposition', 'conjunction', 'interjection', 'phrasal verb', 'idiom', 'phrase'];
const OPEN_TTL = 30 * 86400e3;
const emptySrc = (src, word) => ({ src, ok: true, found: false, word, ipa: '', audio: '', summary: '', level: '', senses: [], phrases: [], notes: [], synonyms: [], antonyms: [], defsEn: [], colloc: [], family: [] });

export function normWord(q) {
  const w = String(q || '').normalize('NFC').replace(/[’‘]/g, "'").trim().replace(/\s+/g, ' ').toLowerCase();
  return /^[a-z][a-z' .\-]{0,59}$/.test(w) ? w : '';
}
const splitMain = s => { s = String(s).trim().replace(/\.$/, '').trim(); const i = s.indexOf(';'); return i < 0 ? { main: s, alt: '' } : { main: s.slice(0, i).trim(), alt: s.slice(i + 1).trim().replace(/\.$/, '') }; };
const upFirst = s => s ? s[0].toUpperCase() + s.slice(1) : s;

/* ---------- Wiktionary tiếng Việt (mã wiki) ---------- */
// Các tiêu đề mục bên trong một ngôn ngữ; gặp tiêu đề {{-xxx-}} khác (vd {{-vie-}}, {{-fra-}}) là sang ngôn ngữ khác
const W_POS = { noun: 'noun', verb: 'verb', 'tr-verb': 'verb', 'intr-verb': 'verb', 'trans-verb': 'verb', 'verb-tr': 'verb', 'verb-intr': 'verb', adj: 'adjective', adv: 'adverb',
  pronoun: 'pronoun', 'pro-noun': 'pronoun', prep: 'preposition', conj: 'conjunction', intj: 'interjection', interj: 'interjection', phrase: 'phrase', idiom: 'idiom',
  'phrasal-verb': 'phrasal verb', 'phr-verb': 'phrasal verb', abbr: '', num: '', det: '', article: '', particle: '', prefix: '', suffix: '', 'proper-noun': 'noun', 'prop-noun': 'noun' };
const W_OTHER = new Set(['pron', 'expr', 'syn', 'ant', 'forms', 'ref', 'etym', 'paro', 'homo', 'deriv', 'rel', 'usage', 'note', 'see', 'trans', 'also', 'compounds', 'hyper', 'hypo', 'desc', 'cont', 'drv', 'related', 'proverb', 'anagram', 'anagrams', 'alt']);
const known = h => h in W_POS || W_OTHER.has(h);
const TEMPLATE_LABEL = /^(term|context|label|lb|cx|qualifier|q|i|gloss|sense)$/i;
function untemplate(s) {
  for (let n = 0; n < 6 && /\{\{[^{}]*\}\}/.test(s); n++) {
    s = s.replace(/\{\{([^{}]*)\}\}/g, (_, t) => {
      const a = t.split('|').map(x => x.trim());
      const name = a[0];
      if (TEMPLATE_LABEL.test(name)) { const args = a.slice(1).filter(x => x && !/^(en|eng|vi)$/.test(x) && !x.includes('=')); return args.length ? '(' + args.join(', ') + ')' : ''; }
      if (/^see-entry$/i.test(name) && a[1]) return 'xem ' + a[1];
      if (/^(l|m|w)$/i.test(name)) return a[2] || a[1] || '';
      return '';
    });
  }
  return s;
}
export function wikiText(s) {
  s = String(s).replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').replace(/<[^>]+>/g, '');
  s = untemplate(s);
  s = s.replace(/\[\[(?:Thể loại|Category|Tập tin|File|Hình|Image):[^\]]*\]\]/gi, '')
    .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2').replace(/\[\[([^\]]*)\]\]/g, '$1')
    .replace(/'{2,}/g, '').replace(/\s+/g, ' ').replace(/\s+([,.;:!?)])/g, '$1').replace(/\(\s+/g, '(').replace(/^[\s,;:]+/, '').trim();
  return s;
}
export function parseWiktionary(text, word) {
  const out = emptySrc('wikt', word);
  const i = text.indexOf('{{-eng-}}');
  if (i < 0) return out;
  let body = text.slice(i + 9);
  const hdr = /\{\{-([a-zôơưăâêđ-]+)-\}\}/g;
  let m;
  while ((m = hdr.exec(body))) if (!known(m[1])) { body = body.slice(0, m.index); break; }
  const parts = body.split(/\{\{-([a-z-]+)-\}\}/);   // [trước, tiêu đề1, nội dung1, tiêu đề2, nội dung2…]
  const groups = new Map();
  for (let k = 1; k < parts.length; k += 2) {
    const h = parts[k], sec = parts[k + 1] || '';
    const ipa = (sec.match(/\{\{IPA(?:-old)?\|(?:en\|)?\/?([^}|/]+)\/?/) || [])[1];
    if (ipa && !out.ipa) out.ipa = '/' + ipa.trim().replace(/'/g, 'ˈ') + '/';
    if (h in W_POS) {
      const pos = W_POS[h];
      if (!groups.has(pos)) groups.set(pos, []);
      const items = groups.get(pos);
      let cur = null;
      for (const line of sec.split('\n')) {
        if (/^#\s*[^:*#]/.test(line)) {
          const t = wikiText(line.replace(/^#\s*/, ''));
          if (!t) { cur = null; continue; }
          let rest = t, mm, ctx = [];
          while ((mm = rest.match(/^\(([^)]{1,40})\)\s*,?\s*/))) { ctx.push(mm[1]); rest = rest.slice(mm[0].length); }
          const { main, alt } = splitMain(upFirst(rest));
          if (!main) { cur = null; continue; }
          cur = { main, alt, expl: ctx.join(', '), examples: [] };
          if (items.length < 10) items.push(cur); else cur = null;
        } else if (/^#:/.test(line) && cur && cur.examples.length < 3) {
          const t = wikiText(line.replace(/^#:\s*/, ''));
          const [en, vi] = t.split(/\s+[—–]\s+|\s+-\s+(?=[^a-z]*[A-ZÀ-ỹa-zà-ỹ])/, 2).map(x => (x || '').trim());
          if (en && /[a-z]/i.test(en)) cur.examples.push({ en: upFirst(en), vi: vi || '' });
        }
      }
    } else if (h === 'expr') {
      let cur = null;
      for (const line of sec.split('\n')) {
        const mm = line.match(/^\*\s*'''(.+?)'''\s*:?\s*(.*)$/);
        if (mm) { cur = { text: wikiText(mm[1]), label: '', mean: wikiText(mm[2]).replace(/^:\s*/, '') }; if (cur.text && out.phrases.length < 12) out.phrases.push(cur); continue; }
        const sub = line.match(/^\*#\s*([^:].*)$/);
        if (sub && cur) { const t = wikiText(sub[1]); if (t) cur.mean = cur.mean ? cur.mean + '; ' + t : t; }
      }
    } else if (h === 'syn' || h === 'ant') {
      const list = [...sec.matchAll(/\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]/g)].map(x => x[1].trim()).filter(x => /^[a-z][a-z' -]*$/i.test(x) && x.toLowerCase() !== word);
      (h === 'syn' ? out.synonyms : out.antonyms).push(...list);
    }
  }
  out.phrases = out.phrases.filter(p => p.mean && !/^xem /.test(p.mean));
  out.senses = [...groups].filter(([, items]) => items.length).map(([pos, items]) => ({ pos, items }));
  out.synonyms = [...new Set(out.synonyms)].slice(0, 10);
  out.antonyms = [...new Set(out.antonyms)].slice(0, 8);
  out.found = !!(out.senses.length || out.phrases.length);
  return out;
}

/* ---------- Free Dictionary API (Anh–Anh) ---------- */
export function parseFreeDict(j, word) {
  const out = emptySrc('fdict', word);
  if (!Array.isArray(j) || !j.length) return out;
  const syn = new Set(), ant = new Set();
  for (const [ei, e] of j.entries()) {
    const ph = e.phonetics || [];
    if (!out.ipa) out.ipa = e.phonetic || ph.find(p => p.text)?.text || '';
    if (!out.audio) out.audio = (ph.find(p => p.audio && /-us\.mp3$/.test(p.audio)) || ph.find(p => p.audio))?.audio || '';
    for (const m of e.meanings || []) {
      const pos = DICT_POS.includes(m.partOfSpeech) ? m.partOfSpeech : '';
      (m.definitions || []).slice(0, 3).forEach(d => { if (d.definition && out.defsEn.length < 8 && (ei === 0 || out.defsEn.length < 2)) out.defsEn.push({ pos, def: clip(d.definition, 300), ex: clip(d.example, 300) }); if (ei === 0) { (d.synonyms || []).forEach(x => syn.add(x)); (d.antonyms || []).forEach(x => ant.add(x)); } });
      if (ei === 0) { (m.synonyms || []).forEach(x => syn.add(x)); (m.antonyms || []).forEach(x => ant.add(x)); }
    }
  }
  out.synonyms = [...syn].slice(0, 12); out.antonyms = [...ant].slice(0, 8);
  out.found = out.defsEn.length > 0;
  return out;
}

async function getText(url, fetchImpl, headers, ms = 7000) {
  const r = await fetchImpl(url, { headers, signal: AbortSignal.timeout(ms) });
  return { status: r.status, text: r.status === 200 ? await r.text() : '' };
}
export async function fetchOpen(word, { fetchImpl = fetch, ua = 'VocabNote/1.0 (dictionary lookup)' } = {}) {
  const H = { 'user-agent': ua, 'api-user-agent': ua };
  const wikt = (async () => {
    try {
      let title = word.replace(/ /g, '_');
      for (let hop = 0; hop < 2; hop++) {
        const r = await getText('https://vi.wiktionary.org/w/index.php?action=raw&title=' + encodeURIComponent(title), fetchImpl, H);
        if (r.status === 404) return emptySrc('wikt', word);
        if (r.status !== 200) return { ...emptySrc('wikt', word), ok: false };
        const red = r.text.match(/^#(?:REDIRECT|đổi|CHUYỂN)\s*\[\[([^\]]+)\]\]/i);
        if (red) { title = red[1].trim().replace(/ /g, '_'); continue; }
        return parseWiktionary(r.text, word);
      }
      return emptySrc('wikt', word);
    } catch { return { ...emptySrc('wikt', word), ok: false }; }
  })();
  const fdict = (async () => {
    try {
      const r = await getText('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word), fetchImpl, { 'user-agent': ua, accept: 'application/json' });
      if (r.status === 404) return emptySrc('fdict', word);
      if (r.status !== 200) return { ...emptySrc('fdict', word), ok: false };
      return parseFreeDict(JSON.parse(r.text), word);
    } catch { return { ...emptySrc('fdict', word), ok: false }; }
  })();
  const [a, b] = await Promise.all([wikt, fdict]);
  return { wikt: a, fdict: b };
}

/* ---------- AI soạn mục từ ---------- */
const D_SYSTEM = `You are an expert English–Vietnamese lexicographer writing a concise bilingual learner's dictionary entry for Vietnamese learners.
Be accurate and do not invent senses. If the input is not a real English word or phrase, return empty lists.
- ipa: General American IPA between slashes, e.g. /rɪˈzɪliənt/ (empty for long phrases).
- senses: group by part of speech, most common first (max 3 parts of speech, max 4 meanings each, most common first).
  vi: the Vietnamese equivalent(s) as a dictionary lists them, comma-separated, no final period.
  explain: one short Vietnamese note on context or usage of this meaning (may be empty).
  examples: 1–2 natural everyday English sentences using this meaning, each with a natural Vietnamese translation.
- phrases: up to 4 common idioms, phrasal verbs or fixed phrases containing the word, with Vietnamese meaning.
- collocations: up to 4 frequent collocations (e.g. "do the chores"), each with a short example sentence.
- level: the CEFR level (A1–C2) of the most common meaning for learners, or "" if unsure.
- family: up to 5 other members of the word family / derived forms (e.g. for "resilient": resilience, resiliently), each with its part of speech and a short Vietnamese meaning. Do not repeat the headword.
- notes: up to 3 short Vietnamese notes: common learner mistakes, grammar patterns, register or US/UK differences.
- synonyms (max 6) and antonyms (max 4): English words or short phrases.`;
const D_SCHEMA = {
  type: 'object',
  properties: {
    ipa: { type: 'string' },
    level: { type: 'string', enum: ['', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'] },
    senses: { type: 'array', items: { type: 'object', properties: {
      pos: { type: 'string', enum: DICT_POS },
      meanings: { type: 'array', items: { type: 'object', properties: {
        vi: { type: 'string' }, explain: { type: 'string' },
        examples: { type: 'array', items: { type: 'object', properties: { en: { type: 'string' }, vi: { type: 'string' } }, required: ['en', 'vi'], additionalProperties: false } }
      }, required: ['vi', 'explain', 'examples'], additionalProperties: false } }
    }, required: ['pos', 'meanings'], additionalProperties: false } },
    phrases: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, meaning: { type: 'string' } }, required: ['text', 'meaning'], additionalProperties: false } },
    collocations: { type: 'array', items: { type: 'object', properties: { pattern: { type: 'string' }, example: { type: 'string' } }, required: ['pattern', 'example'], additionalProperties: false } },
    family: { type: 'array', items: { type: 'object', properties: { word: { type: 'string' }, pos: { type: 'string', enum: DICT_POS }, vi: { type: 'string' } }, required: ['word', 'pos', 'vi'], additionalProperties: false } },
    notes: { type: 'array', items: { type: 'string' } },
    synonyms: { type: 'array', items: { type: 'string' } },
    antonyms: { type: 'array', items: { type: 'string' } }
  },
  required: ['ipa', 'level', 'senses', 'phrases', 'collocations', 'family', 'notes', 'synonyms', 'antonyms'],
  additionalProperties: false
};
const arr = x => Array.isArray(x) ? x : [];
export function cleanDictAI(o, word, model) {
  const out = { ...emptySrc('ai', word), model: model || '' };
  out.ipa = /^\/[^/]{1,60}\/$/.test(String(o?.ipa || '').trim()) ? String(o.ipa).trim() : '';
  const seen = new Set();
  for (const s of arr(o?.senses)) {
    if (!DICT_POS.includes(s?.pos) || seen.has(s.pos) || out.senses.length >= 4) continue;
    seen.add(s.pos);
    const items = arr(s.meanings).map(m => {
      const { main, alt } = splitMain(upFirst(clip(m?.vi, 160)));
      return { main, alt, expl: clip(m?.explain, 300), examples: arr(m?.examples).map(e => ({ en: clip(e?.en, 300), vi: clip(e?.vi, 300) })).filter(e => /[a-z]/i.test(e.en)).slice(0, 2) };
    }).filter(m => m.main).slice(0, 5);
    if (items.length) out.senses.push({ pos: s.pos, items });
  }
  out.phrases = arr(o?.phrases).map(p => ({ text: clip(p?.text, 80), label: '', mean: clip(p?.meaning, 200) })).filter(p => p.text && p.mean).slice(0, 5);
  out.colloc = arr(o?.collocations).map(c => ({ label: clip(c?.pattern, 80), words: '', ex: clip(c?.example, 240) })).filter(c => c.label).slice(0, 5);
  out.level = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(o?.level) ? o.level : '';
  out.family = arr(o?.family).map(f => ({ word: clip(f?.word, 40), pos: DICT_POS.includes(f?.pos) ? f.pos : '', vi: clip(f?.vi, 120) }))
    .filter(f => /^[a-z][a-z' -]*$/i.test(f.word) && f.word.toLowerCase() !== word).slice(0, 6);
  out.notes = arr(o?.notes).map(n => clip(n, 300)).filter(Boolean).slice(0, 4);
  const words = (x, n) => [...new Set(arr(x).map(w => clip(w, 40)).filter(w => /^[a-z][a-z' -]*$/i.test(w) && w.toLowerCase() !== word))].slice(0, n);
  out.synonyms = words(o?.synonyms, 8); out.antonyms = words(o?.antonyms, 6);
  out.found = out.senses.length > 0;
  return out;
}

/* ---------- Bộ nhớ đệm D1 & hai đường dẫn API ---------- */
async function readRow(d1, word) { await ensure(d1); return d1.prepare(`SELECT open, open_at, ai, ai_model FROM dict_cache WHERE word = ?`).bind(word).first(); }
const parse = s => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
const dictKey = email => 'dict:' + email;
export function dictAiState(cfg) {
  return !cfg.key ? 'no_key' : cfg.access === 'off' ? 'off' : !cfg.allowed ? 'not_allowed' : cfg.dictLimit <= 0 ? 'limit' : 'can';
}
export async function dictGet({ q, d1, cfg, fetchImpl, ua }) {
  const word = normWord(q);
  if (!word) return { status: 400, body: { error: 'bad_word', message: 'Từ cần tra không hợp lệ.' } };
  const row = await readRow(d1, word);
  let open = row && row.open_at > Date.now() - OPEN_TTL ? parse(row.open) : null;
  if (!open) {
    open = await fetchOpen(word, { fetchImpl, ua });
    if (open.wikt.ok && open.fdict.ok) {
      await d1.prepare(`INSERT INTO dict_cache (word, open, open_at) VALUES (?, ?, ?) ON CONFLICT(word) DO UPDATE SET open = excluded.open, open_at = excluded.open_at`)
        .bind(word, JSON.stringify(open), Date.now()).run().catch(() => {});
    }
  }
  const ai = parse(row?.ai);
  let state = ai ? 'ready' : dictAiState(cfg), left = 0;
  if (state === 'can') { left = Math.max(0, cfg.dictLimit - await usage(d1, dictKey(cfg.email), today())); if (!left) state = 'limit'; }
  return { status: 200, body: { word, sources: [open.wikt, open.fdict, ...(ai ? [ai] : [])], ai: { state, left, model: ai?.model || cfg.dictModel } } };
}
export async function dictAi({ q, d1, cfg, baseURL }) {
  const word = normWord(q);
  if (!word) return { status: 400, body: { error: 'bad_word', message: 'Từ cần tra không hợp lệ.' } };
  const row = await readRow(d1, word);
  const cached = parse(row?.ai);
  if (cached) return { status: 200, body: { source: cached, state: 'ready', cached: true } };
  const st = dictAiState(cfg);
  const MSG = { no_key: 'Quản trị viên chưa bật AI.', off: 'Quản trị viên đang tắt AI.', not_allowed: 'Tài khoản của bạn chưa được cấp quyền dùng AI.', limit: 'Bạn đã tra hết số từ mới bằng AI hôm nay.' };
  if (st !== 'can') return { status: 403, body: { error: st, message: MSG[st] } };
  const day = today();
  if (await usage(d1, dictKey(cfg.email), day) >= cfg.dictLimit) return { status: 429, body: { error: 'limit', message: `Bạn đã tra ${cfg.dictLimit} từ mới bằng AI hôm nay. Từ đã có người tra vẫn xem được.` } };
  const open = parse(row?.open);
  const hints = (open?.fdict?.defsEn || []).slice(0, 6).map(d => `- (${d.pos || '?'}) ${d.def}`).join('\n');
  const prompt = `Word or phrase: ${word}${hints ? `\n\nEnglish definitions for reference (may be incomplete):\n${hints}` : ''}`;
  const out = await askClaude({ cfg: { ...cfg, model: cfg.dictModel }, kind: 'dict', baseURL, system: D_SYSTEM, schema: D_SCHEMA, prompt, effort: 'low',
    cut: 'AI soạn chưa xong mục từ. Hãy thử lại.', refusal: 'AI không soạn mục từ này.' });
  if (out.error) return out.error;
  const src = cleanDictAI(out.data, word, out.msg.model);
  await bump(d1, dictKey(cfg.email), day);
  await d1.prepare(`INSERT INTO dict_cache (word, ai, ai_at, ai_model) VALUES (?, ?, ?, ?) ON CONFLICT(word) DO UPDATE SET ai = excluded.ai, ai_at = excluded.ai_at, ai_model = excluded.ai_model`)
    .bind(word, JSON.stringify(src), Date.now(), String(out.msg.model || '')).run().catch(() => {});
  return { status: 200, body: { source: src, state: 'ready', cached: false, left: Math.max(0, cfg.dictLimit - await usage(d1, dictKey(cfg.email), day)) } };
}
