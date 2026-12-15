// VocabNote – AI viết đoạn văn / câu chuyện luyện đọc từ danh sách từ đang học (Ứng dụng đọc hiểu).
// Gọi Claude API (Anthropic) từ server, khoá API nằm trong secret ANTHROPIC_API_KEY của Worker – trình duyệt không bao giờ thấy khoá.
//   GET  /api/ai/status → { enabled, left, limit }
//   POST /api/ai/story  → { title, title_vi, sentences:[{en,vi}], used:[{word,form}], questions:[{q,options,answer,explain}] }
//   (Tra từ điển bằng AI: server/dict.js, dùng chung cài đặt & nhật ký chi phí ở đây, kind 'dict')
//   POST /api/ai/shadow, /api/ai/shadow-check → Luyện nói nhại (Shadowing): soạn bài theo cấp độ, nhận xét bài nói
//   POST /api/ai/grammar → phân tích sâu một câu người học đặt (Đặt câu với từ vựng, Học qua hình ảnh): lỗi, câu sửa, cách dùng từ, cấu trúc, câu hay hơn
// Quản trị viên cài đặt tại /admin (lưu trong D1): mô hình Claude, ai được dùng AI (người được chọn / tất cả / tắt),
// số lượt mỗi ngày (chung và riêng từng người). Bảng D1: ai_usage (đếm lượt theo ngày), ai_users (quyền & hạn mức riêng),
// ai_log (mỗi lần gọi: mô hình, token, chi phí USD – nền tảng cho tính tiền người dùng sau này).
import Anthropic from '@anthropic-ai/sdk';

export const AI_DEFAULT_MODEL = 'claude-opus-5-5';
const LEVELS = { A2: 'A2 (elementary): short, simple sentences, very common words', B1: 'B1 (intermediate): clear everyday language, some compound sentences', B2: 'B2 (upper-intermediate): natural, varied sentences and some idioms', C1: 'C1 (advanced): rich, natural prose with complex structures' };
const GENRES = { story: 'a short story with characters, a clear beginning, middle and end', daily: 'a slice-of-life paragraph about everyday situations', dialogue: 'a natural conversation between two people (write each turn as "Name: ...")', news: 'a short news-style or informative article', letter: 'a personal letter or email', diary: 'a diary entry written in the first person' };
const LENGTHS = { short: [90, 130], medium: [150, 220], long: [250, 340] };

const SYSTEM = `You write graded reading passages for Vietnamese learners of English.
Write one coherent, logical, engaging text that naturally uses every target word (inflected forms are fine), keeping each word in the sense given.
The text must make sense as a whole: one setting, connected events or ideas, smooth transitions. Never list unrelated sentences.
Match the requested CEFR level and length. Avoid rare words other than the targets. Keep content friendly for all ages.
Translate each sentence into natural Vietnamese. Then write 3 multiple-choice comprehension questions about the text (in English, 4 options each, one correct) with a short Vietnamese explanation.`;

const SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    title_vi: { type: 'string' },
    sentences: { type: 'array', items: { type: 'object', properties: { en: { type: 'string' }, vi: { type: 'string' } }, required: ['en', 'vi'], additionalProperties: false } },
    used: { type: 'array', items: { type: 'object', properties: { word: { type: 'string' }, form: { type: 'string' } }, required: ['word', 'form'], additionalProperties: false } },
    questions: { type: 'array', items: { type: 'object', properties: { q: { type: 'string' }, options: { type: 'array', items: { type: 'string' } }, answer: { type: 'integer' }, explain: { type: 'string' } }, required: ['q', 'options', 'answer', 'explain'], additionalProperties: false } }
  },
  required: ['title', 'title_vi', 'sentences', 'used', 'questions'],
  additionalProperties: false
};

export const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const today = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);   // ngày theo giờ Việt Nam

// Các mô hình quản trị viên được chọn (giá USD / 1 triệu token: gửi đi / nhận về)
export const AI_MODELS = [
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', in: 4, out: 20, tag: 'Chất lượng cao nhất' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', in: 2, out: 10, tag: 'Cân bằng chất lượng và chi phí' },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', in: 0.10, out: 0.50, tag: 'Rẻ nhất, nhanh nhất' }
];
export const AI_ACCESS = ['selected', 'all', 'off'];
export const modelOf = id => AI_MODELS.find(m => id && String(id).startsWith(m.id)) || null;
const costOf = (model, u) => { const m = modelOf(model); return m ? ((+u?.input_tokens || 0) + (+u?.cache_creation_input_tokens || 0) * 1.25 + (+u?.cache_read_input_tokens || 0) * 0.1) * m.in / 1e6 + (+u?.output_tokens || 0) * m.out / 1e6 : 0; };

const TABLES = [
  `CREATE TABLE IF NOT EXISTS ai_usage (email TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (email, day))`,
  `CREATE TABLE IF NOT EXISTS ai_users (email TEXT PRIMARY KEY, allowed INTEGER, daily INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL DEFAULT 0, updated_by TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS ai_log (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, model TEXT NOT NULL, in_tok INTEGER NOT NULL DEFAULT 0, out_tok INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 1)`,
  `CREATE INDEX IF NOT EXISTS ai_log_at ON ai_log (at)`,
  `CREATE TABLE IF NOT EXISTS dict_cache (word TEXT PRIMARY KEY, open TEXT NOT NULL DEFAULT '', open_at INTEGER NOT NULL DEFAULT 0, ai TEXT NOT NULL DEFAULT '', ai_at INTEGER NOT NULL DEFAULT 0, ai_model TEXT NOT NULL DEFAULT '')`
];
export const AI_DICT_DEFAULT_MODEL = 'claude-haiku-5-5';
const readyFor = new WeakMap();
export const ensure = d1 => { let r = readyFor.get(d1); if (!r) { r = d1.batch(TABLES.map(q => d1.prepare(q))).catch(e => { readyFor.delete(d1); throw e; }); readyFor.set(d1, r); } return r; };

// Cài đặt chung (quản trị viên đặt tại /admin; chưa đặt thì dùng biến của Worker, rồi tới mặc định)
export async function aiGlobal(env, db) {
  const get = k => db.getConfig(k).catch(() => '');
  const [m, acc, lim, dm, dl] = await Promise.all([get('ai_model'), get('ai_access'), get('ai_limit'), get('ai_dict_model'), get('ai_dict_limit')]);
  const envModel = env('AI_MODEL');
  const model = modelOf(m) ? m : envModel || AI_DEFAULT_MODEL;
  const envLimit = Math.max(0, parseInt(env('AI_DAILY_LIMIT') || '20', 10) || 0);
  return {
    key: env('ANTHROPIC_API_KEY'), model, modelSource: modelOf(m) ? 'admin' : envModel ? 'env' : 'default', envModel,
    access: AI_ACCESS.includes(acc) ? acc : 'selected',
    limit: /^\d+$/.test(lim) ? +lim : envLimit, limitSource: /^\d+$/.test(lim) ? 'admin' : 'env',
    // Tra từ điển: AI soạn mục từ (mặc định Haiku – rẻ nhất), số từ MỚI mỗi người mỗi ngày (từ đã có trong bộ nhớ đệm không tính)
    dictModel: modelOf(dm) ? dm : AI_DICT_DEFAULT_MODEL, dictLimit: /^\d+$/.test(dl) ? +dl : 60
  };
}
// Cài đặt cho một tài khoản: có được dùng AI không, bao nhiêu lượt/ngày
export async function aiConfig({ env, db, d1, email, isAdmin }) {
  const G = await aiGlobal(env, db);
  await ensure(d1);
  const u = await d1.prepare(`SELECT allowed, daily FROM ai_users WHERE email = ?`).bind(email).first();
  const allowed = G.access !== 'off' && (isAdmin || (G.access === 'all' ? !(u && u.allowed === 0) : !!(u && u.allowed === 1)));
  const limit = u && +u.daily > 0 ? +u.daily : isAdmin ? G.limit * 5 : G.limit;
  return { key: G.key, model: G.model, access: G.access, allowed, limit, d1, email, dictModel: G.dictModel, dictLimit: isAdmin ? G.dictLimit * 5 : G.dictLimit };
}

export async function usage(d1, email, day) {
  await ensure(d1);
  const r = await d1.prepare(`SELECT count FROM ai_usage WHERE email = ? AND day = ?`).bind(email, day).first();
  return r ? +r.count || 0 : 0;
}
export async function bump(d1, email, day) {
  await d1.prepare(`INSERT INTO ai_usage (email, day, count) VALUES (?, ?, 1) ON CONFLICT(email, day) DO UPDATE SET count = count + 1`).bind(email, day).run();
  await d1.prepare(`DELETE FROM ai_usage WHERE day < ?`).bind(new Date(Date.now() - 7 * 86400e3).toISOString().slice(0, 10)).run();
}
async function logCall(cfg, kind, msg, ok) {
  try {
    await cfg.d1.prepare(`INSERT INTO ai_log (email, at, kind, model, in_tok, out_tok, cost, ok) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(cfg.email, Date.now(), kind, String(msg.model || cfg.model), +msg.usage?.input_tokens || 0, +msg.usage?.output_tokens || 0, costOf(msg.model || cfg.model, msg.usage), ok ? 1 : 0).run();
  } catch { /* không để lỗi ghi nhật ký làm hỏng kết quả */ }
}
const DENY = {
  no_key: [503, 'Quản trị viên chưa bật tính năng AI (chưa khai báo khoá ANTHROPIC_API_KEY).'],
  off: [403, 'Quản trị viên đang tắt tính năng AI.'],
  not_allowed: [403, 'Tài khoản của bạn chưa được cấp quyền dùng AI. Hãy liên hệ quản trị viên.']
};
const denyReason = cfg => !cfg.key ? 'no_key' : cfg.access === 'off' ? 'off' : !cfg.allowed ? 'not_allowed' : '';
const denied = r => ({ status: DENY[r][0], body: { error: r, message: DENY[r][1] } });

export async function aiStatus({ d1, email, cfg }) {
  const r = denyReason(cfg);
  if (r) return { enabled: false, reason: r };
  const used = await usage(d1, email, today());
  return { enabled: cfg.limit > 0, limit: cfg.limit, left: Math.max(0, cfg.limit - used) };
}

// Kiểm tra & làm sạch dữ liệu người dùng gửi lên
export function parseStoryReq(b) {
  const words = (Array.isArray(b?.words) ? b.words : []).slice(0, 12)
    .map(w => ({ word: clip(w?.word, 60), pos: clip(w?.pos, 20), meaning: clip(w?.meaning, 120) }))
    .filter(w => /[a-z]/i.test(w.word));
  const uniq = [...new Map(words.map(w => [w.word.toLowerCase(), w])).values()];
  return {
    words: uniq,
    level: LEVELS[b?.level] ? b.level : 'B1',
    genre: GENRES[b?.genre] ? b.genre : 'story',
    length: LENGTHS[b?.length] ? b.length : 'medium',
    topic: clip(b?.topic, 100)
  };
}

function cleanStory(o, words) {
  const sentences = (Array.isArray(o?.sentences) ? o.sentences : []).map(s => ({ en: clip(s?.en, 600), vi: clip(s?.vi, 800) })).filter(s => s.en).slice(0, 40);
  const questions = (Array.isArray(o?.questions) ? o.questions : []).map(q => ({
    q: clip(q?.q, 300), options: (Array.isArray(q?.options) ? q.options : []).map(x => clip(x, 200)).filter(Boolean).slice(0, 4),
    answer: Number.isInteger(q?.answer) ? q.answer : -1, explain: clip(q?.explain, 400)
  })).filter(q => q.q && q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length).slice(0, 5);
  const known = new Set(words.map(w => w.word.toLowerCase()));
  const used = (Array.isArray(o?.used) ? o.used : []).map(u => ({ word: clip(u?.word, 60), form: clip(u?.form, 60) })).filter(u => known.has(u.word.toLowerCase()));
  return { title: clip(o?.title, 120) || 'Reading', title_vi: clip(o?.title_vi, 160), sentences, used, questions };
}

export async function aiStory({ d1, email, cfg, body, baseURL }) {
  if (denyReason(cfg)) return denied(denyReason(cfg));
  const R = parseStoryReq(body);
  if (R.words.length < 2) return { status: 400, body: { error: 'few_words', message: 'Cần ít nhất 2 từ vựng.' } };
  const day = today();
  if (await usage(d1, email, day) >= cfg.limit) return { status: 429, body: { error: 'limit', message: `Bạn đã dùng hết ${cfg.limit} lượt AI hôm nay. Hãy quay lại vào ngày mai hoặc dùng cách “Ghép câu ví dụ”.` } };

  const [lo, hi] = LENGTHS[R.length];
  const list = R.words.map(w => `- ${w.word}${w.pos ? ` (${w.pos})` : ''}${w.meaning ? ` — nghĩa: ${w.meaning}` : ''}`).join('\n');
  const prompt = `Target words (use every one, in the given meaning):\n${list}\n\nLevel: ${LEVELS[R.level]}\nText type: ${GENRES[R.genre]}\nLength: ${lo}–${hi} words\n${R.topic ? `Topic or setting requested by the learner: ${R.topic}\n` : ''}\nIn "used", list each target word with the exact form it appears in the text.`;

  const out = await askClaude({ cfg, kind: 'story', baseURL, system: SYSTEM, schema: SCHEMA, prompt, effort: 'low', cut: 'Đoạn văn bị cắt ngang. Hãy chọn độ dài ngắn hơn rồi thử lại.', refusal: 'AI từ chối viết nội dung này. Hãy đổi chủ đề hoặc danh sách từ.' });
  if (out.error) return out.error;
  const msg = out.msg;
  let story;
  try { story = cleanStory(out.data, R.words); } catch { return { status: 502, body: { error: 'parse', message: 'AI trả về dữ liệu không đọc được. Hãy thử lại.' } }; }
  if (story.sentences.length < 2) return { status: 502, body: { error: 'empty', message: 'AI chưa viết được đoạn văn. Hãy thử lại.' } };
  await bump(d1, email, day);
  const left = Math.max(0, cfg.limit - await usage(d1, email, day));
  return { status: 200, body: { ...story, level: R.level, genre: R.genre, model: msg.model, left, limit: cfg.limit } };
}

// Gọi Claude, trả về { msg, data } (data = JSON theo schema) hoặc { error: { status, body } }
export async function askClaude({ cfg, kind, baseURL, system, schema, prompt, effort, cut, refusal }) {
  const client = new Anthropic({ apiKey: cfg.key, ...(baseURL ? { baseURL } : {}), maxRetries: 1, timeout: 90e3 });
  let msg;
  try {
    msg = await client.beta.messages.create({
      model: cfg.model,
      max_tokens: 16000,
      // Opus/Sonnet: khi mô hình từ chối, Anthropic tự chạy lại trên mô hình dự phòng. Haiku không có dự phòng phía server.
      ...(String(cfg.model).startsWith('claude-haiku') ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
      output_config: { effort, format: { type: 'json_schema', schema } },
      system,
      messages: [{ role: 'user', content: prompt }]
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return { error: { status: 503, body: { error: 'busy', message: 'Dịch vụ AI đang bận, hãy thử lại sau ít phút.' } } };
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return { error: { status: 503, body: { error: 'bad_key', message: 'Khoá AI của ứng dụng không hợp lệ – hãy báo quản trị viên.' } } };
    if (e instanceof Anthropic.APIStatusError) return { error: { status: 502, body: { error: 'api', message: `Dịch vụ AI báo lỗi (${e.status}). Hãy thử lại.` } } };
    return { error: { status: 502, body: { error: 'network', message: 'Không kết nối được dịch vụ AI. Hãy thử lại.' } } };
  }
  const fail = async e => { await logCall(cfg, kind, msg, false); return { error: e }; };
  if (msg.stop_reason === 'refusal') return fail({ status: 422, body: { error: 'refusal', message: refusal } });
  if (msg.stop_reason === 'max_tokens') return fail({ status: 502, body: { error: 'cut', message: cut } });
  const text = msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
  let data;
  try { data = JSON.parse(text); } catch { return fail({ status: 502, body: { error: 'parse', message: 'AI trả về dữ liệu không đọc được. Hãy thử lại.' } }); }
  await logCall(cfg, kind, msg, true);
  return { msg, data };
}

/* ---------- Kiểm tra ngữ pháp bằng AI ---------- */
const G_SYSTEM = `You are a patient, precise English teacher for Vietnamese learners. A learner wrote one English sentence (or a few) using a target vocabulary word.
Analyse it thoroughly and accurately, and write every explanation in clear, simple Vietnamese (keep English words/examples in English).
- errors: every real mistake (grammar, spelling, word choice, collocation, punctuation, word order, article, tense, agreement…). For each give the wrong part exactly as written, the fix, and why. Do not invent errors; if the sentence is correct, return an empty list.
- corrected: the minimally corrected sentence (same as the original if already correct).
- word_usage: is the target word used correctly and in the given meaning? Explain, and mention its typical patterns/collocations.
- structure: explain the sentence structure (clauses, subject/verb, tense, voice, notable grammar points) briefly.
- naturalness: how natural it sounds to a native speaker; style/register notes.
- better: 2 improved versions (one natural/simple, one more advanced), each with a Vietnamese translation.
- translation: Vietnamese translation of the learner's corrected sentence.
- score: 0–10 overall (grammar, correct use of the target word, naturalness). verdict: one short encouraging Vietnamese sentence.
If the text is not English or is empty nonsense, say so in verdict, score 0.`;
const G_TYPES = ['grammar', 'spelling', 'word_choice', 'collocation', 'punctuation', 'word_order', 'article', 'tense', 'agreement', 'preposition', 'style', 'other'];
const G_SCHEMA = {
  type: 'object',
  properties: {
    score: { type: 'integer' },
    verdict: { type: 'string' },
    corrected: { type: 'string' },
    errors: { type: 'array', items: { type: 'object', properties: { type: { type: 'string', enum: G_TYPES }, wrong: { type: 'string' }, fix: { type: 'string' }, explain: { type: 'string' } }, required: ['type', 'wrong', 'fix', 'explain'], additionalProperties: false } },
    word_usage: { type: 'object', properties: { ok: { type: 'boolean' }, explain: { type: 'string' } }, required: ['ok', 'explain'], additionalProperties: false },
    structure: { type: 'string' },
    naturalness: { type: 'string' },
    better: { type: 'array', items: { type: 'object', properties: { en: { type: 'string' }, vi: { type: 'string' } }, required: ['en', 'vi'], additionalProperties: false } },
    translation: { type: 'string' }
  },
  required: ['score', 'verdict', 'corrected', 'errors', 'word_usage', 'structure', 'naturalness', 'better', 'translation'],
  additionalProperties: false
};
export function parseGrammarReq(b) {
  return { text: clip(b?.text, 400), word: clip(b?.word, 60), pos: clip(b?.pos, 20), meaning: clip(b?.meaning, 160), task: clip(b?.task, 160) };
}
function cleanGrammar(o) {
  const score = Number.isFinite(+o?.score) ? Math.max(0, Math.min(10, Math.round(+o.score))) : 0;
  return {
    score, verdict: clip(o?.verdict, 300), corrected: clip(o?.corrected, 600),
    errors: (Array.isArray(o?.errors) ? o.errors : []).map(e => ({ type: G_TYPES.includes(e?.type) ? e.type : 'other', wrong: clip(e?.wrong, 200), fix: clip(e?.fix, 200), explain: clip(e?.explain, 600) })).filter(e => e.explain).slice(0, 12),
    word_usage: { ok: !!o?.word_usage?.ok, explain: clip(o?.word_usage?.explain, 800) },
    structure: clip(o?.structure, 1200), naturalness: clip(o?.naturalness, 800),
    better: (Array.isArray(o?.better) ? o.better : []).map(x => ({ en: clip(x?.en, 400), vi: clip(x?.vi, 500) })).filter(x => x.en).slice(0, 3),
    translation: clip(o?.translation, 600)
  };
}
export async function aiGrammar({ d1, email, cfg, body, baseURL }) {
  if (denyReason(cfg)) return denied(denyReason(cfg));
  const R = parseGrammarReq(body);
  if (!/[a-z]{2}/i.test(R.text)) return { status: 400, body: { error: 'empty', message: 'Hãy đặt câu tiếng Anh trước đã.' } };
  const day = today();
  if (await usage(d1, email, day) >= cfg.limit) return { status: 429, body: { error: 'limit', message: `Bạn đã dùng hết ${cfg.limit} lượt AI hôm nay. Hãy dùng “Kiểm tra ngữ pháp” thông thường hoặc quay lại vào ngày mai.` } };
  const prompt = `Target word: ${R.word || '(none)'}${R.pos ? ` (${R.pos})` : ''}${R.meaning ? `\nMeaning the learner should use: ${R.meaning}` : ''}${R.task ? `\nTask: ${R.task}` : ''}\n\nLearner's text:\n<<<\n${R.text}\n>>>`;
  const out = await askClaude({ cfg, kind: 'grammar', baseURL, system: G_SYSTEM, schema: G_SCHEMA, prompt, effort: 'medium', cut: 'Phân tích bị cắt ngang. Hãy thử lại với câu ngắn hơn.', refusal: 'AI từ chối phân tích nội dung này.' });
  if (out.error) return out.error;
  const g = cleanGrammar(out.data);
  await bump(d1, email, day);
  const left = Math.max(0, cfg.limit - await usage(d1, email, day));
  return { status: 200, body: { ...g, text: R.text, model: out.msg.model, left, limit: cfg.limit } };
}

/* ---------- Trang quản trị: cài đặt AI, quyền từng người, thống kê ---------- */
export async function aiAdminData({ env, db, d1 }) {
  const G = await aiGlobal(env, db);
  await ensure(d1);
  const since = Date.now() - 30 * 86400e3;
  const [users, agg, todayRows, tot] = await Promise.all([
    d1.prepare(`SELECT email, allowed, daily FROM ai_users`).all(),
    d1.prepare(`SELECT email, SUM(ok) AS n, SUM(cost) AS cost, SUM(in_tok) AS tin, SUM(out_tok) AS tout FROM ai_log WHERE at >= ? GROUP BY email`).bind(since).all(),
    d1.prepare(`SELECT email, count FROM ai_usage WHERE day = ?`).bind(today()).all(),
    d1.prepare(`SELECT kind, model, SUM(ok) AS n, SUM(cost) AS cost FROM ai_log WHERE at >= ? GROUP BY kind, model`).bind(since).all()
  ]);
  const per = {};
  const row = e => per[e] ||= { allowed: null, daily: 0, today: 0, dictToday: 0, n30: 0, cost30: 0 };
  for (const u of users.results || []) Object.assign(row(u.email), { allowed: u.allowed === null || u.allowed === undefined ? null : +u.allowed, daily: +u.daily || 0 });
  for (const a of agg.results || []) Object.assign(row(a.email), { n30: +a.n || 0, cost30: +a.cost || 0 });
  for (const t of todayRows.results || []) { if (String(t.email).startsWith('dict:')) row(t.email.slice(5)).dictToday = +t.count || 0; else row(t.email).today = +t.count || 0; }
  const byKind = (tot.results || []).map(r => ({ kind: r.kind, model: r.model, n: +r.n || 0, cost: +r.cost || 0 }));
  const { key, ...rest } = G;
  return { ...rest, keySet: !!key, models: AI_MODELS, users: per, byKind };
}
export async function aiAdminUpdate({ env, db, d1, body, by, valid }) {
  const b = body || {};
  if (b.op === 'settings') {
    if ('model' in b) { if (b.model && !modelOf(b.model)) return { status: 400, body: { message: 'Mô hình không hợp lệ' } }; await db.setConfig('ai_model', b.model || ''); }
    if ('dictModel' in b) { if (b.dictModel && !modelOf(b.dictModel)) return { status: 400, body: { message: 'Mô hình không hợp lệ' } }; await db.setConfig('ai_dict_model', b.dictModel || ''); }
    if ('dictLimit' in b) {
      const v = b.dictLimit === '' || b.dictLimit === null ? '' : String(b.dictLimit).trim();
      if (v && !(/^\d+$/.test(v) && +v <= 1000)) return { status: 400, body: { message: 'Số từ tra bằng AI phải từ 0 đến 1000' } };
      await db.setConfig('ai_dict_limit', v);
    }
    if ('access' in b) { if (!AI_ACCESS.includes(b.access)) return { status: 400, body: { message: 'Chế độ không hợp lệ' } }; await db.setConfig('ai_access', b.access); }
    if ('limit' in b) {
      const v = b.limit === '' || b.limit === null ? '' : String(b.limit).trim();
      if (v && !(/^\d+$/.test(v) && +v <= 1000)) return { status: 400, body: { message: 'Số lượt phải từ 0 đến 1000' } };
      await db.setConfig('ai_limit', v);
    }
    return { status: 200, body: { ok: true, message: 'Đã lưu cài đặt AI', ai: await aiAdminData({ env, db, d1 }) } };
  }
  if (b.op === 'user') {
    const emails = [...new Set((Array.isArray(b.emails) ? b.emails : []).map(e => String(e || '').trim().toLowerCase()).filter(Boolean))];
    if (!emails.length || emails.some(e => !valid(e))) return { status: 400, body: { message: 'Email không hợp lệ' } };
    const allowed = b.allowed === true ? 1 : b.allowed === false ? 0 : null;
    const daily = b.daily === null || b.daily === undefined || b.daily === '' ? null : +b.daily;
    if (daily !== null && !(Number.isInteger(daily) && daily >= 0 && daily <= 1000)) return { status: 400, body: { message: 'Hạn mức riêng phải từ 0 đến 1000 (0 = theo cài đặt chung)' } };
    await ensure(d1);
    for (const e of emails) {
      const cur = await d1.prepare(`SELECT allowed, daily FROM ai_users WHERE email = ?`).bind(e).first();
      const nA = 'allowed' in b ? allowed : cur ? cur.allowed : null;
      const nD = 'daily' in b ? daily || 0 : cur ? +cur.daily || 0 : 0;
      if (nA === null && !nD) await d1.prepare(`DELETE FROM ai_users WHERE email = ?`).bind(e).run();
      else await d1.prepare(`INSERT INTO ai_users (email, allowed, daily, updated_at, updated_by) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET allowed = excluded.allowed, daily = excluded.daily, updated_at = excluded.updated_at, updated_by = excluded.updated_by`)
        .bind(e, nA, nD, Date.now(), by).run();
    }
    const msg = 'allowed' in b ? (allowed === 1 ? `Đã cho phép ${emails.length > 1 ? emails.length + ' tài khoản' : emails[0]} dùng AI` : allowed === 0 ? `Đã chặn ${emails.length > 1 ? emails.length + ' tài khoản' : emails[0]} dùng AI` : 'Đã trả về theo cài đặt chung') : 'Đã lưu hạn mức riêng';
    return { status: 200, body: { ok: true, message: msg, ai: await aiAdminData({ env, db, d1 }) } };
  }
  return { status: 400, body: { message: 'Thao tác không hợp lệ' } };
}

/* ---------- Luyện nói nhại (Shadowing) ----------
   POST /api/ai/shadow       → bài nói theo cấp độ: { title, title_vi, level, focus[], sentences:[{en, vi, chunks, stress[], tip, speaker}] }
   POST /api/ai/shadow-check → nhận xét bài nhại dựa trên chữ máy nhận dạng được + số đo tốc độ, ngừng nghỉ
   (Claude không nghe âm thanh: trình duyệt chuyển giọng nói thành chữ rồi gửi chữ và số đo lên.) */
const SH_LEVELS = {
  A2: 'A2 (elementary): 5–9 words per sentence, present/past simple, very common words, short chunks',
  B1: 'B1 (intermediate): 7–12 words per sentence, everyday phrasal verbs, a few linking words',
  B2: 'B2 (upper-intermediate): 9–16 words per sentence, natural idioms, contractions and connected speech',
  C1: 'C1 (advanced): 11–20 words per sentence, rich natural spoken English, varied intonation'
};
const SH_GENRES = { daily: 'an everyday monologue (talking about one\'s day, plans, habits)', dialogue: 'a natural dialogue between two speakers A and B, alternating turns', story: 'a short story told aloud in the first person', speech: 'a short talk or presentation to an audience', news: 'a short spoken news report', interview: 'answers in a job interview or IELTS Speaking test, spoken naturally' };
const SH_LENGTHS = { short: [5, 6], medium: [8, 10], long: [12, 14] };
const SH_SYSTEM = `You write shadowing scripts for Vietnamese learners of English. Shadowing = the learner listens to a sentence read by a text-to-speech voice and repeats it almost at the same time, copying pronunciation, stress, linking, rhythm and intonation.
Write natural SPOKEN English (contractions, everyday expressions), one coherent text, friendly for all ages. Each sentence must be easy to say in one or two breaths at the level. No lists, headings, emojis, numbers written as digits, abbreviations or symbols (write words in full so text-to-speech reads them correctly).
For each sentence give:
- en: the sentence.
- vi: natural Vietnamese translation.
- chunks: the same sentence with " | " between thought groups (where a speaker naturally pauses or breathes). Keep every word and its order exactly.
- stress: the 1–4 words that carry the main sentence stress, written exactly as in the sentence.
- tip: one short, concrete Vietnamese pronunciation tip for THIS sentence (linking like "pick_it_up", weak forms like "to /tə/", final consonants and -s/-ed endings that Vietnamese speakers often drop, word stress, intonation rise/fall). Make each tip different.
- speaker: "A" or "B" for dialogues, otherwise "".
focus: 2–4 Vietnamese bullet phrases naming the pronunciation points this script trains.`;
const SH_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' }, title_vi: { type: 'string' },
    focus: { type: 'array', items: { type: 'string' } },
    sentences: { type: 'array', items: { type: 'object', properties: {
      en: { type: 'string' }, vi: { type: 'string' }, chunks: { type: 'string' }, stress: { type: 'array', items: { type: 'string' } }, tip: { type: 'string' }, speaker: { type: 'string', enum: ['', 'A', 'B'] }
    }, required: ['en', 'vi', 'chunks', 'stress', 'tip', 'speaker'], additionalProperties: false } }
  },
  required: ['title', 'title_vi', 'focus', 'sentences'],
  additionalProperties: false
};
export function parseShadowReq(b) {
  const words = (Array.isArray(b?.words) ? b.words : []).slice(0, 8)
    .map(w => ({ word: clip(w?.word, 60), pos: clip(w?.pos, 20), meaning: clip(w?.meaning, 120) })).filter(w => /[a-z]/i.test(w.word));
  return {
    level: SH_LEVELS[b?.level] ? b.level : 'B1', genre: SH_GENRES[b?.genre] ? b.genre : 'daily', length: SH_LENGTHS[b?.length] ? b.length : 'short',
    topic: clip(b?.topic, 100), accent: b?.accent === 'en-GB' ? 'British' : 'American', words
  };
}
const normWords = t => String(t).toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').trim().split(/\s+/).join(' ');
export function cleanShadow(o) {
  const sentences = (Array.isArray(o?.sentences) ? o.sentences : []).map(s => {
    const en = clip(s?.en, 300);
    let chunks = clip(s?.chunks, 400);
    if (normWords(chunks.replace(/\|/g, ' ')) !== normWords(en)) chunks = '';   // cụm phải khớp đúng câu
    const stress = (Array.isArray(s?.stress) ? s.stress : []).map(w => clip(w, 40)).filter(w => w && new RegExp(`\\b${w.replace(/[^\w' -]/g, '')}\\b`, 'i').test(en)).slice(0, 4);
    return { en, vi: clip(s?.vi, 500), chunks, stress, tip: clip(s?.tip, 300), speaker: ['A', 'B'].includes(s?.speaker) ? s.speaker : '' };
  }).filter(s => /[a-z]{2}/i.test(s.en)).slice(0, 16);
  return { title: clip(o?.title, 120) || 'Shadowing', title_vi: clip(o?.title_vi, 160), focus: (Array.isArray(o?.focus) ? o.focus : []).map(x => clip(x, 120)).filter(Boolean).slice(0, 4), sentences };
}
export async function aiShadow({ d1, email, cfg, body, baseURL }) {
  if (denyReason(cfg)) return denied(denyReason(cfg));
  const R = parseShadowReq(body);
  const day = today();
  if (await usage(d1, email, day) >= cfg.limit) return { status: 429, body: { error: 'limit', message: `Bạn đã dùng hết ${cfg.limit} lượt AI hôm nay. Hãy dùng chế độ Thông thường hoặc quay lại vào ngày mai.` } };
  const [lo, hi] = SH_LENGTHS[R.length];
  const list = R.words.map(w => `- ${w.word}${w.pos ? ` (${w.pos})` : ''}${w.meaning ? ` — nghĩa: ${w.meaning}` : ''}`).join('\n');
  const prompt = `Level: ${SH_LEVELS[R.level]}\nText type: ${SH_GENRES[R.genre]}\nNumber of sentences: ${lo}–${hi}\nAccent of the voice: ${R.accent} English (use ${R.accent} spelling and vocabulary)\n${R.topic ? `Topic requested by the learner: ${R.topic}\n` : ''}${list ? `Naturally use these vocabulary words the learner is studying (in the given meaning):\n${list}\n` : ''}`;
  const out = await askClaude({ cfg, kind: 'shadow', baseURL, system: SH_SYSTEM, schema: SH_SCHEMA, prompt, effort: 'low', cut: 'Bài luyện bị cắt ngang. Hãy chọn độ dài ngắn hơn rồi thử lại.', refusal: 'AI từ chối viết nội dung này. Hãy đổi chủ đề.' });
  if (out.error) return out.error;
  const sh = cleanShadow(out.data);
  if (sh.sentences.length < 2) return { status: 502, body: { error: 'empty', message: 'AI chưa viết được bài luyện. Hãy thử lại.' } };
  await bump(d1, email, day);
  const left = Math.max(0, cfg.limit - await usage(d1, email, day));
  return { status: 200, body: { ...sh, level: R.level, genre: R.genre, model: out.msg.model, left, limit: cfg.limit } };
}

const SC_SYSTEM = `You are an English pronunciation coach for Vietnamese learners doing shadowing practice.
You cannot hear audio. You receive: the target sentence, what a speech recognizer transcribed from the learner's voice (plus alternatives), the target words the recognizer missed or heard differently, and timing measurements (learner speed vs the model voice, long pauses, delay behind the model in simultaneous shadowing).
Infer the most likely pronunciation problems from the mismatches, using what you know about typical Vietnamese-speaker errors (dropped or unreleased final consonants, missing -s/-ed endings, /θ/ /ð/ → t/d/z, /ʃ/ vs /s/, /v/ vs /b/ or /j/, long vs short vowels, word stress, flat intonation, no linking, adding extra syllables). Do not invent problems that the evidence does not suggest; say when a mismatch might just be a recognizer error.
Write everything in clear, encouraging Vietnamese (keep English words and IPA as they are).
- score: 0–10 overall for this attempt.
- verdict: one or two sentences summarising.
- sounds: up to 5 words to fix: word, heard_as (what the recognizer heard, or ""), issue (what probably went wrong, with IPA), tip (how to place the mouth/tongue or practise it).
- rhythm: advice on sentence stress, thought groups, linking and intonation for this exact sentence (mention which words to stress and where to link).
- fluency: comment on speed, pauses and keeping up with the model, using the numbers.
- drill: one short practice exercise (e.g. a minimal pair or a back-chaining sequence for a phrase in this sentence).`;
const SC_SCHEMA = {
  type: 'object',
  properties: {
    score: { type: 'integer' }, verdict: { type: 'string' },
    sounds: { type: 'array', items: { type: 'object', properties: { word: { type: 'string' }, heard_as: { type: 'string' }, issue: { type: 'string' }, tip: { type: 'string' } }, required: ['word', 'heard_as', 'issue', 'tip'], additionalProperties: false } },
    rhythm: { type: 'string' }, fluency: { type: 'string' }, drill: { type: 'string' }
  },
  required: ['score', 'verdict', 'sounds', 'rhythm', 'fluency', 'drill'],
  additionalProperties: false
};
const num = (x, lo, hi) => Number.isFinite(+x) ? Math.max(lo, Math.min(hi, Math.round(+x))) : null;
export function parseShadowCheckReq(b) {
  const st = b?.stats || {};
  return {
    target: clip(b?.target, 400), heard: clip(b?.heard, 500), alts: (Array.isArray(b?.alts) ? b.alts : []).map(x => clip(x, 500)).filter(Boolean).slice(0, 2),
    missed: (Array.isArray(b?.missed) ? b.missed : []).map(x => clip(x, 80)).filter(Boolean).slice(0, 30),
    level: SH_LEVELS[b?.level] ? b.level : 'B1', accent: b?.accent === 'en-GB' ? 'British' : 'American', mode: b?.mode === 'repeat' ? 'repeat' : 'shadow',
    stats: { acc: num(st.acc, 0, 100), wpm: num(st.wpm, 0, 400), modelWpm: num(st.modelWpm, 0, 400), pauses: num(st.pauses, 0, 50), lagMs: num(st.lagMs, 0, 20000), rate: Number.isFinite(+st.rate) ? Math.max(0.3, Math.min(2, +st.rate)) : 1, words: num(st.words, 0, 200) }
  };
}
export function cleanShadowCheck(o) {
  return {
    score: num(o?.score, 0, 10) ?? 0, verdict: clip(o?.verdict, 400),
    sounds: (Array.isArray(o?.sounds) ? o.sounds : []).map(x => ({ word: clip(x?.word, 60), heard_as: clip(x?.heard_as, 80), issue: clip(x?.issue, 400), tip: clip(x?.tip, 400) })).filter(x => x.word && x.issue).slice(0, 5),
    rhythm: clip(o?.rhythm, 900), fluency: clip(o?.fluency, 600), drill: clip(o?.drill, 600)
  };
}
export async function aiShadowCheck({ d1, email, cfg, body, baseURL }) {
  if (denyReason(cfg)) return denied(denyReason(cfg));
  const R = parseShadowCheckReq(body);
  if (!/[a-z]{2}/i.test(R.target) || !/[a-z]/i.test(R.heard)) return { status: 400, body: { error: 'empty', message: 'Chưa có lời nói để nhận xét. Hãy nói lại rõ hơn.' } };
  const day = today();
  if (await usage(d1, email, day) >= cfg.limit) return { status: 429, body: { error: 'limit', message: `Bạn đã dùng hết ${cfg.limit} lượt AI hôm nay. Hãy quay lại vào ngày mai.` } };
  const S = R.stats;
  const prompt = `Learner level: ${R.level}. Model voice: ${R.accent} English text-to-speech at ${S.rate}× speed.
Practice mode: ${R.mode === 'shadow' ? 'simultaneous shadowing (speaking along with the model)' : 'listen first, then repeat'}.
Target sentence: <<<${R.target}>>>
Recognizer heard: <<<${R.heard}>>>${R.alts.length ? `\nAlternatives: ${R.alts.map(a => `<<<${a}>>>`).join(' ')}` : ''}
Words not matched (target → heard): ${R.missed.length ? R.missed.join('; ') : 'none'}
Measurements: word accuracy ${S.acc ?? '?'}%, learner ${S.wpm ?? '?'} words/min vs model ${S.modelWpm ?? '?'} words/min, long pauses (≥0.7 s): ${S.pauses ?? '?'}${S.lagMs != null ? `, started ${S.lagMs} ms after the model` : ''}, sentence has ${S.words ?? '?'} words.`;
  const out = await askClaude({ cfg, kind: 'shadow_check', baseURL, system: SC_SYSTEM, schema: SC_SCHEMA, prompt, effort: 'low', cut: 'Nhận xét bị cắt ngang. Hãy thử lại.', refusal: 'AI từ chối nhận xét nội dung này.' });
  if (out.error) return out.error;
  const c = cleanShadowCheck(out.data);
  await bump(d1, email, day);
  const left = Math.max(0, cfg.limit - await usage(d1, email, day));
  return { status: 200, body: { ...c, model: out.msg.model, left, limit: cfg.limit } };
}
