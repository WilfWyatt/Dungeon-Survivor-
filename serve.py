#!/usr/bin/env python3
"""Dev server for Dungeon Survivor. No build step, and no caching.

`Cache-Control: no-store` matters here: python's built-in http.server sends only
Last-Modified, and a browser preview will serve a stale ES module after an edit.
That looks exactly like a bug that was never fixed, so this server refuses to
let anything be cached.

    python3 serve.py          # http://localhost:8000
    python3 serve.py 3000     # custom port
"""

import http.server
import socketserver
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, format, *args):
        pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    with Server(("0.0.0.0", PORT), Handler) as httpd:
        print(f"Serving on http://localhost:{PORT} (no-store, no build step)")
        httpd.serve_forever()
