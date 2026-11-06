#!/usr/bin/env python3
"""
Print the site's PDF documents from their HTML sources with headless Edge.

  cv       Website/cv.html                 -> Website/assets/Ganesh-S-CV.pdf
  samples  tools/samples/<name>.html       -> Website/assets/samples/<name>.pdf
           (the 2-page research summaries on /hire and /contact)

Usage:  python tools/build-pdfs.py [cv|samples|all]

Edge needs the Bash tool's sandbox disabled, and msedge.exe can return before
the file exists, so the output is polled for until its size settles (same as
tools/build-images.py).
"""

import subprocess
import sys
import tempfile
import time
from pathlib import Path

import fitz  # PyMuPDF, only to report page counts

REPO = Path(__file__).resolve().parent.parent
WEB = REPO / "Website"
EDGE = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")
WORK = Path(tempfile.gettempdir()) / "iamgani-pdfs"
WORK.mkdir(parents=True, exist_ok=True)


def print_pdf(src: Path, out: Path) -> bool:
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = WORK / out.name
    tmp.unlink(missing_ok=True)
    subprocess.run(
        [
            str(EDGE),
            "--headless=new",
            "--disable-gpu",
            "--no-pdf-header-footer",
            f"--user-data-dir={WORK / 'edge-profile'}",
            f"--print-to-pdf={tmp}",
            src.as_uri(),
        ],
        capture_output=True,
        check=False,
    )
    last = -1
    for _ in range(120):
        if tmp.exists() and tmp.stat().st_size == last > 0:
            break
        last = tmp.stat().st_size if tmp.exists() else -1
        time.sleep(0.5)
    if not tmp.exists():
        raise RuntimeError(f"Edge produced no PDF for {src.name}")
    out.write_bytes(tmp.read_bytes())
    with fitz.open(out) as doc:
        pages = doc.page_count
        text = "".join(page.get_text() for page in doc)
    print(f"  {out.relative_to(REPO)}  {out.stat().st_size / 1024:6.1f} KB  {pages} page(s)")
    # tools/samples/check.js stamps this on a page whose content was clipped.
    flags = [line for line in text.splitlines() if "LAYOUT OVERFLOW" in line]
    for line in flags:
        print(f"    ! {line}")
    return not flags


def build_cv() -> None:
    print_pdf(WEB / "cv.html", WEB / "assets" / "Ganesh-S-CV.pdf")


def build_samples() -> None:
    ok = True
    for src in sorted((REPO / "tools" / "samples").glob("*.html")):
        ok = print_pdf(src, WEB / "assets" / "samples" / (src.stem + ".pdf")) and ok
    if not ok:
        raise SystemExit("Some sample pages are clipped (LAYOUT OVERFLOW above). Shorten them and rebuild.")


if __name__ == "__main__":
    target = sys.argv[1] if len(sys.argv) > 1 else "all"
    if target in ("cv", "all"):
        build_cv()
    if target in ("samples", "all"):
        build_samples()
