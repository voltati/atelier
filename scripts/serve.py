#!/usr/bin/env python3
# python3 serve.py <dir> [port]  -> no-cache static server on 127.0.0.1 (port 0 picks a free ephemeral port)
import functools as f, http.server as h, sys


class H(h.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


# Quick study sheets may omit <meta charset>. Limit this override to the
# board renderer so real-site QA still sees missing encoding declarations.
if '--study-utf8' in sys.argv[3:]:
    H.extensions_map = {**H.extensions_map, '.html': 'text/html; charset=utf-8'}


port = int(sys.argv[2]) if len(sys.argv) > 2 else 4411
srv = h.ThreadingHTTPServer(('127.0.0.1', port), f.partial(H, directory=sys.argv[1]))
actual_port = srv.server_address[1]
print(f"READY {actual_port}", flush=True)
srv.serve_forever()
