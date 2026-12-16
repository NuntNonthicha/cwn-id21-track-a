from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json, os, re, time

KEY = os.environ.get('AI_API_KEY', 'hw-mock-api-key')
INSTANCE = os.environ.get('MOCK_INSTANCE', 'mock-ai')
DELAY = int(os.environ.get('MOCK_DELAY_MS', '200')) / 1000

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path != '/v1/detect':
            self.send_error(404); return
        if self.headers.get('Authorization') != 'Bearer ' + KEY and self.headers.get('X-API-Key') != KEY:
            self.send_error(401); return
        data = self.rfile.read(int(self.headers.get('Content-Length', '0')))
        match = re.search(rb'filename="([^"]+)"', data)
        name = os.path.basename(match.group(1).decode('utf-8', 'replace')) if match else ''
        stem = os.path.splitext(name)[0]

        # These fixtures exercise retry handling. Poison always fails, while
        # fail2 fails on the first two attempts reported by the dispatcher.
        if 'poison' in stem.lower():
            self.send_error(500); return
        if 'fail2' in stem.lower() and self.headers.get('X-Attempt', '1') in ('1', '2'):
            self.send_error(500); return

        fields = re.fullmatch(r'p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)(?:_.*)?', stem, re.I)
        values = tuple(map(int, fields.groups())) if fields else ()
        answer = (dict(zip(('P','NH','NM','NV'), values))
                  if values and all(value <= 999 for value in values)
                  else {'P':3, 'NH':0, 'NM':0, 'NV':0})
        time.sleep(DELAY)
        body = json.dumps({'answer': answer, 'raw': {'boxes': []}}).encode()
        self.send_response(200); self.send_header('Content-Type','application/json'); self.send_header('Content-Length',str(len(body))); self.send_header('X-Mock-Instance', INSTANCE); self.end_headers(); self.wfile.write(body)
    def log_message(self, *_): pass

ThreadingHTTPServer(('0.0.0.0', int(os.environ.get('PORT', '8101'))), Handler).serve_forever()
