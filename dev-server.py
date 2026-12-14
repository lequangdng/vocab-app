#!/usr/bin/env python3
"""Chạy thử VocabNote trên máy tính: python3 dev-server.py  → mở http://localhost:8000

Giống `python3 -m http.server 8000`, thêm đường dẫn /vdict/… chuyển tiếp tới https://vdict.com/…
(giống server/gate.js trên Cloudflare) để nút "Tra từ điển" đọc được vdict.com.
"""
import http.server, os, sys, urllib.request, urllib.error

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
os.chdir(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith('/vdict/'):
            return self.proxy('https://vdict.com/' + self.path[len('/vdict/'):])
        return super().do_GET()

    def proxy(self, url):
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (VocabNote dev)', 'Accept': 'text/html'})
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                body, code, ctype = r.read(), r.status, r.headers.get('Content-Type', 'text/html')
        except urllib.error.HTTPError as e:
            body, code, ctype = e.read(), e.code, e.headers.get('Content-Type', 'text/html')
        except Exception as e:  # mất mạng, hết thời gian chờ…
            body, code, ctype = str(e).encode(), 502, 'text/plain'
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)


print(f'VocabNote: http://localhost:{PORT}  (Ctrl+C để dừng)')
http.server.ThreadingHTTPServer(('', PORT), Handler).serve_forever()
