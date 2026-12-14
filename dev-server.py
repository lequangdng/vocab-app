#!/usr/bin/env python3
"""Chạy thử VocabNote trên máy tính: python3 dev-server.py  → mở http://localhost:8000

Giống `python3 -m http.server 8000`. Các chức năng cần máy chủ của ứng dụng (đăng nhập, AI, tra từ điển Anh–Việt
/api/dict) chỉ chạy với `npx wrangler dev` hoặc trên Cloudflare; ở đây "Tra từ điển" dùng từ điển Anh–Anh dự phòng.
"""
import http.server, os, sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
os.chdir(os.path.dirname(os.path.abspath(__file__)))

print(f'VocabNote: http://localhost:{PORT}  (Ctrl+C để dừng)')
http.server.ThreadingHTTPServer(('', PORT), http.server.SimpleHTTPRequestHandler).serve_forever()
