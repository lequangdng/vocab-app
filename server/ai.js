// VocabNote – AI viết đoạn văn / câu chuyện luyện đọc từ danh sách từ đang học (Ứng dụng đọc hiểu).
// Gọi Claude API (Anthropic) từ server, khoá API nằm trong secret ANTHROPIC_API_KEY của Worker – trình duyệt không bao giờ thấy khoá.
//   GET  /api/ai/status → { enabled, left, limit }
//   POST /api/ai/story  → { title, title_vi, sentences:[{en,vi}], used:[{word,form}], questions:[{q,options,answer,explain}] }
//   POST /api/ai/grammar → phân tích sâu một câu người học đặt (Đặt câu với từ vựng, Học qua hình ảnh): lỗi, câu sửa, cách dùng từ, cấu trúc, câu hay hơn
// Mỗi tài khoản có tối đa AI_DAILY_LIMIT lượt AI/ngày (viết truyện + kiểm tra ngữ pháp dùng chung) (mặc định 20; quản trị viên gấp 5 lần) – đếm trong bảng ai_usage của D1.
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

const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const today = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);   // ngày theo giờ Việt Nam

export function aiConfig(env, isAdmin) {
  const base = Math.max(0, parseInt(env('AI_DAILY_LIMIT') || '20', 10) || 0);
  return { key: env('ANTHROPIC_API_KEY'), model: env('AI_MODEL') || AI_DEFAULT_MODEL, limit: isAdmin ? base * 5 : base };
}

async function usage(d1, email, day) {
  await d1.prepare(`CREATE TABLE IF NOT EXISTS ai_usage (email TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (email, day))`).run();
  const r = await d1.prepare(`SELECT count FROM ai_usage WHERE email = ? AND day = ?`).bind(email, day).first();
  return r ? +r.count || 0 : 0;
}
async function bump(d1, email, day) {
  await d1.prepare(`INSERT INTO ai_usage (email, day, count) VALUES (?, ?, 1) ON CONFLICT(email, day) DO UPDATE SET count = count + 1`).bind(email, day).run();
  await d1.prepare(`DELETE FROM ai_usage WHERE day < ?`).bind(new Date(Date.now() - 7 * 86400e3).toISOString().slice(0, 10)).run();
}

export async function aiStatus({ d1, email, cfg }) {
  if (!cfg.key) return { enabled: false, reason: 'no_key' };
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
  if (!cfg.key) return { status: 503, body: { error: 'no_key', message: 'Quản trị viên chưa bật tính năng AI (chưa khai báo khoá ANTHROPIC_API_KEY).' } };
  const R = parseStoryReq(body);
  if (R.words.length < 2) return { status: 400, body: { error: 'few_words', message: 'Cần ít nhất 2 từ vựng.' } };
  const day = today();
  if (await usage(d1, email, day) >= cfg.limit) return { status: 429, body: { error: 'limit', message: `Bạn đã dùng hết ${cfg.limit} lượt AI hôm nay. Hãy quay lại vào ngày mai hoặc dùng cách “Ghép câu ví dụ”.` } };

  const [lo, hi] = LENGTHS[R.length];
  const list = R.words.map(w => `- ${w.word}${w.pos ? ` (${w.pos})` : ''}${w.meaning ? ` — nghĩa: ${w.meaning}` : ''}`).join('\n');
  const prompt = `Target words (use every one, in the given meaning):\n${list}\n\nLevel: ${LEVELS[R.level]}\nText type: ${GENRES[R.genre]}\nLength: ${lo}–${hi} words\n${R.topic ? `Topic or setting requested by the learner: ${R.topic}\n` : ''}\nIn "used", list each target word with the exact form it appears in the text.`;

  const out = await askClaude({ cfg, baseURL, system: SYSTEM, schema: SCHEMA, prompt, effort: 'low', cut: 'Đoạn văn bị cắt ngang. Hãy chọn độ dài ngắn hơn rồi thử lại.', refusal: 'AI từ chối viết nội dung này. Hãy đổi chủ đề hoặc danh sách từ.' });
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
async function askClaude({ cfg, baseURL, system, schema, prompt, effort, cut, refusal }) {
  const client = new Anthropic({ apiKey: cfg.key, ...(baseURL ? { baseURL } : {}), maxRetries: 1, timeout: 90e3 });
  let msg;
  try {
    msg = await client.beta.messages.create({
      model: cfg.model,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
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
  if (msg.stop_reason === 'refusal') return { error: { status: 422, body: { error: 'refusal', message: refusal } } };
  if (msg.stop_reason === 'max_tokens') return { error: { status: 502, body: { error: 'cut', message: cut } } };
  const text = msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
  try { return { msg, data: JSON.parse(text) }; } catch { return { error: { status: 502, body: { error: 'parse', message: 'AI trả về dữ liệu không đọc được. Hãy thử lại.' } } }; }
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
  if (!cfg.key) return { status: 503, body: { error: 'no_key', message: 'Quản trị viên chưa bật tính năng AI (chưa khai báo khoá ANTHROPIC_API_KEY).' } };
  const R = parseGrammarReq(body);
  if (!/[a-z]{2}/i.test(R.text)) return { status: 400, body: { error: 'empty', message: 'Hãy đặt câu tiếng Anh trước đã.' } };
  const day = today();
  if (await usage(d1, email, day) >= cfg.limit) return { status: 429, body: { error: 'limit', message: `Bạn đã dùng hết ${cfg.limit} lượt AI hôm nay. Hãy dùng “Kiểm tra ngữ pháp” thông thường hoặc quay lại vào ngày mai.` } };
  const prompt = `Target word: ${R.word || '(none)'}${R.pos ? ` (${R.pos})` : ''}${R.meaning ? `\nMeaning the learner should use: ${R.meaning}` : ''}${R.task ? `\nTask: ${R.task}` : ''}\n\nLearner's text:\n<<<\n${R.text}\n>>>`;
  const out = await askClaude({ cfg, baseURL, system: G_SYSTEM, schema: G_SCHEMA, prompt, effort: 'medium', cut: 'Phân tích bị cắt ngang. Hãy thử lại với câu ngắn hơn.', refusal: 'AI từ chối phân tích nội dung này.' });
  if (out.error) return out.error;
  const g = cleanGrammar(out.data);
  await bump(d1, email, day);
  const left = Math.max(0, cfg.limit - await usage(d1, email, day));
  return { status: 200, body: { ...g, text: R.text, model: out.msg.model, left, limit: cfg.limit } };
}
