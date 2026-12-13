"""Local Epoch 2 comparison viewer. Serves only archived media, never candidate markup."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import argparse
import json
from pathlib import Path
import re
import tarfile

ROOT = Path(__file__).resolve().parents[1]
ARCHIVES = ROOT / 'epoch2/archives'
runs = {p.name[:-7]: p for p in ARCHIVES.glob('*.tar.gz')} if ARCHIVES.exists() else {}
template = (ROOT / 'viewer_e2.html').read_text()


class Viewer(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/':
            mime = 'text/html; charset=utf-8'
            data = template.replace('/*RUNS*/[]', json.dumps(sorted(runs))).encode()
        else:
            match = re.fullmatch(
                r'/([A-Z0-9]+-[a-zA-Z0-9]+)/(320|390|768|1024|1440)/(full\.jpg|viewport\.jpg|state\.jpg|enlarged\.jpg|interaction\.webm)',
                self.path,
            )
            if not match or match[1] not in runs:
                return self.send_error(404)
            mime = 'video/webm' if match[3].endswith('webm') else 'image/jpeg'
            with tarfile.open(runs[match[1]]) as source:
                try:
                    data = source.extractfile(self.path[1:]).read()
                except KeyError:
                    return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(data)


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('--port', type=int, default=7302)
    port = args.parse_args().port
    server = ThreadingHTTPServer(('127.0.0.1', port), Viewer)
    print(f'View Epoch 2 evidence at http://127.0.0.1:{server.server_port}/', flush=True)
    server.serve_forever()
