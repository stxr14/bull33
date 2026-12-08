# Static server for e2e: like `python -m http.server` but with a deep listen backlog.
# The default backlog of 5 drops connections on Windows when a page loads many ES modules at once.
import functools, http.server, sys

class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8715
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=".")
Server(("127.0.0.1", port), handler).serve_forever()
