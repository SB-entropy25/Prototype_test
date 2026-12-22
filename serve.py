"""Local server for the portal: python serve.py [port]   (default 8765, this laptop only)

Python's own http.server can only send a file from its start, so a video cannot be skipped.
This one also sends any part of a file ("Range" requests), and tells the browser to check
for newer files on every load, so a normal refresh always shows the latest version."""
import os, re, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))


class Handler(SimpleHTTPRequestHandler):
    left = None      # bytes still to send when only a part was asked for

    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('Accept-Ranges', 'bytes')
        super().end_headers()

    def send_head(self):
        self.left = None
        m = re.fullmatch(r'bytes=(\d*)-(\d*)', self.headers.get('Range', '').strip())
        path = self.translate_path(self.path)
        if not m or not (m[1] or m[2]) or not os.path.isfile(path):
            return super().send_head()
        size = os.path.getsize(path)
        if m[1]:
            a, b = int(m[1]), min(int(m[2]) if m[2] else size - 1, size - 1)
        else:
            a, b = max(0, size - int(m[2])), size - 1
        if a >= size or a > b:
            self.send_response(416)
            self.send_header('Content-Range', f'bytes */{size}')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return None
        f = open(path, 'rb')
        f.seek(a)
        self.left = b - a + 1
        self.send_response(206)
        self.send_header('Content-Type', self.guess_type(path))
        self.send_header('Content-Range', f'bytes {a}-{b}/{size}')
        self.send_header('Content-Length', str(self.left))
        self.end_headers()
        return f

    def copyfile(self, src, out):
        try:
            if self.left is None:
                return super().copyfile(src, out)
            while self.left > 0:
                chunk = src.read(min(65536, self.left))
                if not chunk:
                    break
                out.write(chunk)
                self.left -= len(chunk)
        except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError):
            pass      # the browser closed the video or jumped somewhere else: normal


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    print(f'http://localhost:{port}/portal/index.html', flush=True)
    ThreadingHTTPServer(('127.0.0.1', port), Handler).serve_forever()
