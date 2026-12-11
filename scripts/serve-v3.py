"""Zero-dependency Python 3 fallback static server for Pokopia V3 (macOS & Windows)."""
import http.server
import mimetypes
import os
import socket
import socketserver
import sys

def get_lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return None

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
HOST = os.environ.get("HOST", "0.0.0.0")

# Guarantee correct MIME types on Windows (where Registry often maps .js -> text/plain)
mimetypes.add_type("application/javascript; charset=utf-8", ".js")
mimetypes.add_type("application/javascript; charset=utf-8", ".mjs")
mimetypes.add_type("text/css; charset=utf-8", ".css")
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("model/gltf-binary", ".glb")


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    try:
        with ReusableTCPServer((HOST, PORT), NoCacheHandler) as httpd:
            print(f"[电脑本机访问] http://127.0.0.1:{PORT}/web/v3/index.html", flush=True)
            lan_ip = get_lan_ip()
            if lan_ip:
                print(f"[同 Wi-Fi 平板/手机访问] http://{lan_ip}:{PORT}/web/v3/index.html", flush=True)
            httpd.serve_forever()
    except OSError as exc:
        print(f"[提示] 端口 {PORT} 已被占用或启动受限：{exc}")
        sys.exit(0)
