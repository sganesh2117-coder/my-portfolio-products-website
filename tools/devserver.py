"""Serve Website/ the way Netlify does, for local previews.

python -m http.server cannot do what the live site relies on:

  * clean URLs      /about        -> about.html
  * _redirects 200  /ttl          -> /ttl.html, /unlock/x -> /posts/x.html
  * a real 404      anything else -> 404.html with status 404

Every internal link on the site is a clean, root-absolute URL (/about,
/work/indian-buybacks), so without this the preview would 404 on every click.

    python tools/devserver.py [port]        (default 8123)

Only 200 rewrites are honoured; 301/302 rules are answered as redirects.
Splats ("/work/*  /work/:splat.html  200") are supported, which is the only
placeholder form the site uses.
"""
import http.server
import os
import socketserver
import sys
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "Website"
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8123


def load_rules():
    rules = []
    f = ROOT / "_redirects"
    if not f.exists():
        return rules
    for line in f.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split()
        if len(parts) < 2:
            continue
        src, dst = parts[0], parts[1]
        status = parts[2] if len(parts) > 2 else "301"
        rules.append((src, dst, status.rstrip("!")))
    return rules


def match(rule_src, path):
    """Return the splat (possibly "") on a match, else None."""
    if rule_src.endswith("/*"):
        base = rule_src[:-1]
        if path.startswith(base):
            return path[len(base):]
        return None
    return "" if rule_src.rstrip("/") == path.rstrip("/") else None


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def log_message(self, fmt, *args):  # quieter console
        sys.stderr.write("%s\n" % (fmt % args))

    def _file_for(self, path):
        """Map a URL path to a file under ROOT, Netlify-style, or None."""
        rel = path.lstrip("/")
        p = ROOT / rel
        if p.is_file():
            return path
        if p.is_dir() and (p / "index.html").is_file():
            return "/" + (rel.rstrip("/") + "/index.html").lstrip("/")
        if not os.path.splitext(rel)[1] and (ROOT / (rel.rstrip("/") + ".html")).is_file():
            return "/" + rel.rstrip("/") + ".html"
        return None

    def _route(self):
        parsed = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(parsed.path)
        query = ("?" + parsed.query) if parsed.query else ""

        # A real file wins over a rule, as on Netlify (rules are not forced).
        hit = self._file_for(path)
        if hit and not (path != "/" and path.endswith("/")):
            return ("serve", hit, query)

        for src, dst, status in load_rules():
            splat = match(src, path)
            if splat is None:
                continue
            target = dst.replace(":splat", splat)
            if status == "200":
                f = self._file_for(target.split("?")[0])
                if f:
                    return ("serve", f, query)
                continue
            return ("redirect", target, status)

        if hit:
            return ("serve", hit, query)
        return ("404", "/404.html", "")

    def _dispatch(self, head_only=False):
        kind, target, extra = self._route()
        if kind == "redirect":
            self.send_response(int(extra))
            self.send_header("Location", target)
            self.end_headers()
            return
        if kind == "404":
            body = (ROOT / "404.html").read_bytes() if (ROOT / "404.html").exists() else b"Not found"
            self.send_response(404)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if not head_only:
                self.wfile.write(body)
            return
        self.path = target + extra
        if head_only:
            super().do_HEAD()
        else:
            super().do_GET()

    def do_GET(self):
        self._dispatch()

    def do_HEAD(self):
        self._dispatch(head_only=True)

    def end_headers(self):
        # Never cache in the preview; stale CSS/JS is the classic false alarm.
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    with Server(("127.0.0.1", PORT), Handler) as httpd:
        print("Serving %s at http://localhost:%d" % (ROOT, PORT))
        httpd.serve_forever()
