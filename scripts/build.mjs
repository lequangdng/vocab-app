// Chép các file của ứng dụng (phần chạy trong trình duyệt) sang thư mục dist/ để Netlify phát hành.
// Mã server (netlify/), package.json… không nằm trong dist/ nên không bị phát công khai.
import { cpSync, mkdirSync, existsSync } from 'node:fs';

const FILES = ['index.html', 'styles.css', 'app.js', 'learn.js', 'visual.js', 'config.js', 'sw.js', 'manifest.webmanifest', '_redirects', 'icons', 'vendor'];
mkdirSync('dist', { recursive: true });
for (const f of FILES) {
  if (!existsSync(f)) throw new Error('Thiếu file: ' + f);
  cpSync(f, 'dist/' + f, { recursive: true, force: true });
}
console.log('VocabNote: đã chép ' + FILES.length + ' mục vào dist/');
