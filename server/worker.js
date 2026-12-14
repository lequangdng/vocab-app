// Điểm vào của Cloudflare Worker: mọi yêu cầu tới trang đi qua cổng kiểm tra (server/gate.js) trước,
// rồi mới tới các file của ứng dụng (thư mục dist/, gắn vào Worker dưới tên ASSETS – xem wrangler.jsonc).
import { handle } from './gate.js';
import { createDB } from './db-d1.js';

export default {
  async fetch(req, env, ctx) {
    return handle(req, {
      env: name => String(env[name] ?? '').trim(),
      db: createDB(env.DB),
      d1: env.DB,
      next: () => env.ASSETS.fetch(req),
      ctx
    });
  }
};
