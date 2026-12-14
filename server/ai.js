// VocabNote – AI viết đoạn văn / câu chuyện luyện đọc từ danh sách từ đang học (Ứng dụng đọc hiểu).
// Gọi Claude API (Anthropic) từ server, khoá API nằm trong secret ANTHROPIC_API_KEY của Worker – trình duyệt không bao giờ thấy khoá.
//   GET  /api/ai/status → { enabled, left, limit }
//   POST /api/ai/story  → { title, title_vi, sentences:[{en,vi}], used:[{word,form}], questions:[{q,options,answer,explain}] }
// Mỗi tài khoản được tạo tối đa AI_DAILY_LIMIT đoạn/ngày (mặc định 20; quản trị viên gấp 5 lần) – đếm trong bảng ai_usage của D1.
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

  const client = new Anthropic({ apiKey: cfg.key, ...(baseURL ? { baseURL } : {}), maxRetries: 1, timeout: 90e3 });
  let msg;
  try {
    msg = await client.beta.messages.create({
      model: cfg.model,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content: prompt }]
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return { status: 503, body: { error: 'busy', message: 'Dịch vụ AI đang bận, hãy thử lại sau ít phút.' } };
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return { status: 503, body: { error: 'bad_key', message: 'Khoá AI của ứng dụng không hợp lệ – hãy báo quản trị viên.' } };
    if (e instanceof Anthropic.APIStatusError) return { status: 502, body: { error: 'api', message: `Dịch vụ AI báo lỗi (${e.status}). Hãy thử lại.` } };
    return { status: 502, body: { error: 'network', message: 'Không kết nối được dịch vụ AI. Hãy thử lại.' } };
  }
  if (msg.stop_reason === 'refusal') return { status: 422, body: { error: 'refusal', message: 'AI từ chối viết nội dung này. Hãy đổi chủ đề hoặc danh sách từ.' } };
  if (msg.stop_reason === 'max_tokens') return { status: 502, body: { error: 'cut', message: 'Đoạn văn bị cắt ngang. Hãy chọn độ dài ngắn hơn rồi thử lại.' } };
  const text = msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
  let story;
  try { story = cleanStory(JSON.parse(text), R.words); } catch { return { status: 502, body: { error: 'parse', message: 'AI trả về dữ liệu không đọc được. Hãy thử lại.' } }; }
  if (story.sentences.length < 2) return { status: 502, body: { error: 'empty', message: 'AI chưa viết được đoạn văn. Hãy thử lại.' } };
  await bump(d1, email, day);
  const left = Math.max(0, cfg.limit - await usage(d1, email, day));
  return { status: 200, body: { ...story, level: R.level, genre: R.genre, model: msg.model, left, limit: cfg.limit } };
}
