// Chép các file của ứng dụng (phần chạy trong trình duyệt) sang thư mục dist/ để Cloudflare (hoặc Netlify) phát hành.
// Mã server (server/, netlify/), package.json… không nằm trong dist/ nên không bị phát công khai.
import { cpSync, mkdirSync, existsSync, rmSync } from 'node:fs';

const FILES = ['index.html', 'styles.css', 'app.js', 'learn.js', 'visual.js', 'config.js', 'sw.js', 'manifest.webmanifest', 'icons', 'vendor'];
// _redirects là cấu hình riêng của Netlify (chuyển tiếp /vdict/ → vdict.com). Trên Cloudflare việc này do server/gate.js làm.
if (process.env.NETLIFY) FILES.push('_redirects'); else rmSync('dist/_redirects', { force: true });
mkdirSync('dist', { recursive: true });
for (const f of FILES) {
  if (!existsSync(f)) throw new Error('Thiếu file: ' + f);
  cpSync(f, 'dist/' + f, { recursive: true, force: true });
}
console.log('VocabNote: đã chép ' + FILES.length + ' mục vào dist/');
