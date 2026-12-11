"""
preview_server.py

A small localhost HTTP server that streams audio files to the webview so
samples can be auditioned straight from disk.

The alternative -- shipping file bytes through the JS bridge as base64 --
would stall the UI thread on every preview and forbid seeking. A real HTTP
endpoint gives the frontend byte ranges, so the Web Audio engine can decode
and scrub like a normal media source.

pywebview serves the UI from its own port, so requests to this one are
cross-origin and the handler has to answer with Access-Control-Allow-Origin.
That would otherwise turn the window into a read-anything-on-disk hole for
any page in the webview, so every request must carry the per-session token
AND resolve to an audio file underneath a folder the user actually picked.
Both checks, not either.

The same server hands the frontend the saved library at startup (/library).
A library of ten thousand samples with waveform overviews is megabytes of
JSON, which the JS bridge would carry as one string through evaluate_js;
over HTTP the webview streams and parses it natively.
"""

import json
import os
import secrets
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from northstar.file_processor import AUDIO_EXTENSIONS

CONTENT_TYPES = {
    '.wav': 'audio/wav',
    '.flac': 'audio/flac',
    '.mp3': 'audio/mpeg',
    '.aiff': 'audio/aiff',
    '.aif': 'audio/aiff',
}

# Streaming a preview in 64 KB slices keeps a huge file from being read
# into memory in one go when the frontend asks for an open-ended range.
CHUNK = 64 * 1024


class _Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *args):
        """Silence the default stderr access log; the app has its own."""

    def _reject(self, code):
        self.send_response(code)
        self.send_header('Content-Length', '0')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path not in ('/audio', '/library'):
            self._reject(404)
            return

        query = urllib.parse.parse_qs(parsed.query)
        token = (query.get('token') or [''])[0]
        requested = (query.get('path') or [''])[0]

        if not secrets.compare_digest(token, self.server.token):
            self._reject(403)
            return

        if parsed.path == '/library':
            self._send_library()
            return

        path = self.server.resolve(requested)
        if not path:
            self._reject(403)
            return

        try:
            size = os.path.getsize(path)
        except OSError:
            self._reject(404)
            return

        start, end = 0, size - 1
        status = 200
        header = self.headers.get('Range', '')
        if header.startswith('bytes='):
            first, _, last = header[6:].partition('-')
            try:
                if first:
                    start = int(first)
                    end = int(last) if last else size - 1
                elif last:  # suffix range: the final N bytes
                    start = max(0, size - int(last))
                if start >= size or start > end:
                    raise ValueError
            except ValueError:
                self.send_response(416)
                self.send_header('Content-Range', f'bytes */{size}')
                self.send_header('Content-Length', '0')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                return
            end = min(end, size - 1)
            status = 206

        length = end - start + 1
        ext = os.path.splitext(path)[1].lower()

        self.send_response(status)
        self.send_header('Content-Type', CONTENT_TYPES.get(ext, 'application/octet-stream'))
        self.send_header('Content-Length', str(length))
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Cache-Control', 'no-store')
        if status == 206:
            self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        self.end_headers()

        try:
            with open(path, 'rb') as handle:
                handle.seek(start)
                remaining = length
                while remaining > 0:
                    block = handle.read(min(CHUNK, remaining))
                    if not block:
                        break
                    self.wfile.write(block)
                    remaining -= len(block)
        except (BrokenPipeError, ConnectionResetError):
            # The user selected the next sample mid-stream. Normal.
            pass


    def _send_library(self):
        provider = self.server.library_provider
        body = json.dumps(provider() if provider else {}, ensure_ascii=False,
                          separators=(',', ':')).encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass


class _Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, token):
        super().__init__(('127.0.0.1', 0), _Handler)
        self.token = token
        self.library_provider = None
        self._roots = []
        self._lock = threading.Lock()

    def add_root(self, folder):
        if not folder:
            return
        root = os.path.realpath(folder)
        with self._lock:
            if root not in self._roots:
                self._roots.append(root)

    def resolve(self, requested):
        """
        Map a requested path to a real file, or None when it isn't one the
        user opened. Guards against both traversal (`../../etc/passwd`) and
        symlinks pointing out of the chosen folders, since realpath is what
        gets compared.
        """
        if not requested:
            return None
        path = os.path.realpath(requested)
        if not path.lower().endswith(AUDIO_EXTENSIONS):
            return None
        if not os.path.isfile(path):
            return None
        with self._lock:
            roots = list(self._roots)
        return path if any(
            path == root or path.startswith(root + os.sep) for root in roots
        ) else None


class PreviewServer:
    """
    Owns the audio endpoint's lifetime. Started once with the window and
    torn down with it.
    """

    def __init__(self):
        self.token = secrets.token_urlsafe(24)
        self._server = None
        # Folders allowed before the server exists (the saved library's,
        # restored at launch) are kept here and applied when it starts.
        self._pending = []
        self.library_provider = None

    def start(self):
        if self._server:
            return
        self._server = _Server(self.token)
        self._server.library_provider = self.library_provider
        for folder in self._pending:
            self._server.add_root(folder)
        threading.Thread(
            target=self._server.serve_forever,
            name='preview-server',
            daemon=True,
        ).start()

    def stop(self):
        if self._server:
            self._server.shutdown()
            self._server.server_close()
            self._server = None

    def allow(self, folder):
        if self._server:
            self._server.add_root(folder)
        else:
            self._pending.append(folder)

    @property
    def base_url(self):
        if not self._server:
            return None
        return f'http://127.0.0.1:{self._server.server_address[1]}/audio'

    @property
    def library_url(self):
        if not self._server:
            return None
        return f'http://127.0.0.1:{self._server.server_address[1]}/library'
