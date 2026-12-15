// Chép các file của ứng dụng (phần chạy trong trình duyệt) sang thư mục dist/ để Cloudflare phát hành.
// Mã server (server/), package.json… không nằm trong dist/ nên không bị phát công khai.
import { cpSync, mkdirSync, existsSync } from 'node:fs';

const FILES = ['index.html', 'styles.css', 'app.js', 'learn.js', 'visual.js', 'shadow.js', 'config.js', 'sw.js', 'manifest.webmanifest', 'icons', 'vendor'];
mkdirSync('dist', { recursive: true });
for (const f of FILES) {
  if (!existsSync(f)) throw new Error('Thiếu file: ' + f);
  cpSync(f, 'dist/' + f, { recursive: true, force: true });
}
console.log('VocabNote: đã chép ' + FILES.length + ' mục vào dist/');
