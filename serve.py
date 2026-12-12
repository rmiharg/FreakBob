#!/usr/bin/env python3
"""
PhantomHEN — PS4 11.00-14.04 self-host server.

Usage:
    python3 serve.py [port]

Default port: 9090
Serves the jailbreak site on all interfaces (0.0.0.0) so the PS4
browser can reach it over LAN. Point the PS4 browser to:

    http://<your-pc-ip>:9090/

The PS4 browser's User-Agent contains the firmware version; the site
auto-detects it and shows the right chain options.

MIME types are set for .bin (application/octet-stream), .appcache
(text/cache-manifest), and .js (application/javascript) so the
offline cache and payloads load correctly.
"""
import http.server
import sys
import os
import socket

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 9090

# Serve from the script's own directory
os.chdir(os.path.dirname(os.path.abspath(__file__)))

class PS4Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        '': 'application/octet-stream',
        '.html': 'text/html; charset=utf-8',
        '.js': 'application/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.json': 'application/json',
        '.bin': 'application/octet-stream',
        '.png': 'image/png',
        '.appcache': 'text/cache-manifest',
        '.txt': 'text/plain; charset=utf-8',
    }

    def end_headers(self):
        # PS4 browser needs permissive CORS and no caching during dev
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, fmt, *args):
        ua = self.headers.get('User-Agent', '')
        fw = ''
        if 'PlayStation 4' in ua:
            import re
            m = re.search(r'PlayStation\s+4[/ ](\d+\.\d+)', ua)
            fw = f' [FW {m.group(1)}]' if m else ' [PS4]'
        print(f"{self.client_address[0]}{fw}  {fmt % args}")


def get_lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('8.8.8.8', 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return '127.0.0.1'

ip = get_lan_ip()
server = http.server.HTTPServer(('0.0.0.0', PORT), PS4Handler)
print(f"""
  ╔══════════════════════════════════════════════╗
  ║           PhantomHEN Self-Host               ║
  ║        PS4 11.00 – 14.04  •  RMiHARG        ║
  ╠══════════════════════════════════════════════╣
  ║                                              ║
  ║   On your PS4 browser, go to:                ║
  ║                                              ║
  ║     http://{ip}:{PORT}/                 ║
  ║                                              ║
  ║   Press Ctrl+C to stop the server.           ║
  ║                                              ║
  ╚══════════════════════════════════════════════╝
""")
server.serve_forever()
