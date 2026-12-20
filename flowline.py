"""Run the offline Flowline editor on a loopback-only HTTP server."""
import argparse
import json
import secrets
import sys
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from engine import analyze, MAX_BYTES, read_python

UI = Path(__file__).resolve().parent / "ui"
ASSETS = {"": ("index.html", "text/html"), "style.css": ("style.css", "text/css"),
          "app.js": ("app.js", "text/javascript"), "chart.js": ("chart.js", "text/javascript")}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # Keep the per-launch link and source out of the logs.

    def reply(self, data, kind="application/json", status=200):
        if isinstance(data, dict):
            data = json.dumps(data).encode()
        try:
            self.send_response(status)
            self.send_header("Content-Type", kind + "; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
            self.end_headers()
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def route(self):
        path = urlsplit(self.path).path
        if self.headers.get("Host") == self.server.host and path.startswith(self.server.prefix):
            return path[len(self.server.prefix):]
        return None

    def do_GET(self):
        route = self.route()
        if route == "initial":
            self.reply(self.server.initial)
        elif route in ASSETS:
            name, kind = ASSETS[route]
            self.reply((UI / name).read_bytes(), kind)
        else:
            self.reply({"error": "Unknown path"}, status=404)

    def do_POST(self):
        if (self.route() != "analyze" or self.headers.get("Origin") != "http://" + self.server.host
                or self.headers.get_content_type() != "application/json"):
            return self.reply({"error": "Invalid request"}, status=403)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= MAX_BYTES * 6 + 4096:
                raise ValueError("Use a smaller Python file.")
            payload = json.loads(self.rfile.read(size))
            if not isinstance(payload, dict) or not isinstance(payload.get("source"), str):
                raise ValueError("Missing Python source.")
            result = analyze(payload["source"], str(payload.get("scope", "Module")))
        except SyntaxError as exc:
            result = {"error": exc.msg, "line": exc.lineno, "column": exc.offset}
        except (ValueError, TypeError, OverflowError) as exc:
            result = {"error": str(exc)}
        except (RecursionError, MemoryError):
            result = {"error": "This code is too complex to display. Try a smaller section."}
        self.reply(result)


def make_server(initial=None):
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.host = f"127.0.0.1:{server.server_port}"
    server.prefix = "/" + secrets.token_urlsafe(24) + "/"
    server.url = "http://" + server.host + server.prefix
    server.initial = initial or {}
    return server


def main():
    parser = argparse.ArgumentParser(description="Flowline • Python flowchart editor")
    parser.add_argument("file", type=Path, nargs="?", help="optional Python file")
    parser.add_argument("--no-browser", action="store_true", help="only print the local link")
    args = parser.parse_args()
    initial = {}
    if args.file:
        try:
            if args.file.stat().st_size > MAX_BYTES:
                parser.error("File exceeds 256 KiB.")
            initial = {"name": args.file.name, "source": read_python(args.file.read_bytes())}
        except (OSError, SyntaxError, UnicodeError, LookupError) as exc:
            parser.error(str(exc))
    with make_server(initial) as server:
        print(f"\nFlowline is running. Open this link on this computer:\n\n  {server.url}\n"
              "\nKeep this window open while editing. Press Ctrl+C here to stop.\n", flush=True)
        if not args.no_browser:
            threading.Timer(0.3, webbrowser.open, args=(server.url,)).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nFlowline stopped.")


if __name__ == "__main__":
    main()
