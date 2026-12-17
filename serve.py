"""Lumenweave — tiny zero-dependency static server (Python path).

Finds a free port, serves the game folder, opens the browser,
and keeps the terminal clean. Press Ctrl+C to stop.
"""
import http.server
import socket
import socketserver
import threading
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt, *args):  # keep the terminal clean
        pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True


def main() -> None:
    port = free_port()
    url = f"http://localhost:{port}"

    server = Server(("127.0.0.1", port), Handler)

    threading.Timer(0.8, lambda: webbrowser.open(url)).start()

    print()
    print("   L U M E N W E A V E")
    print("   ------------------------------------------")
    print(f"   [OK] Python detected - serving on {url}")
    print()
    print("   The game should open in your browser automatically.")
    print("   Press Ctrl+C here to stop the server when you are done.")
    print()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()
        print("   Server stopped. The sky can wait for you tomorrow.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()