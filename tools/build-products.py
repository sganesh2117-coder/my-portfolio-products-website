#!/usr/bin/env python3
"""
Build the downloadable product archives for upload to the R2 bucket.

The source products are RAR archives, which Mac, iOS and Android cannot open
without installing extra software — a guaranteed support-email generator for a
paid download. These are rebuilt as plain .zip from the original loose files.

Outputs go to a build directory OUTSIDE the repo: they are 3-15 MB binaries
destined for R2, not for git. Object names here must match the FILES table in
Payment System/shop-worker.js exactly, or a buyer's receipt link 404s.

Usage:  python tools/build-products.py
"""

import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SECRETS = REPO.parent / "My portfolio & Products website - secrets"
CHECKLIST_SRC = SECRETS / "4. The master investment checklist"
TTL_SRC = Path(r"F:\Substack\15. Triveni Turbine\Synthesized Study material\TTL Final")
HOW_TO = REPO / "tools" / "HOW-TO-USE-THE-AI-SKILL.md"

OUT = Path(tempfile.gettempdir()) / "iamgani-products"

START_HERE = """The Master Investment Checklist - 2026 Edition
==============================================

What's in this folder:

  The Master Investment Checklist - 2026 Edition.pdf
      The checklist itself. 594 items across 13 parts, plus three
      appendices. Start with Appendix A (the rapid kill sequence) if
      you are triaging an idea; start at Part 0 if you are committing
      to one.

  The Master Investment Checklist - 2026 Edition.docx
      The same document, editable, if you would rather work in Word.

  The Master Investment Checklist - Tracker - 2026 Edition.xlsx
      An 18-sheet workbook for working through the checklist company
      by company and keeping your answers in one place.

How to use it:

  This is a final gate, not a research plan. Do the work first, then
  run the checklist immediately before you decide - when you have
  something real to test.

  Sort every idea YES, NO or TOO HARD, and expect TOO HARD to be the
  biggest pile. That is the checklist working, not failing.

  A failure at any gate ends the analysis. Do not average a bad answer
  against ten good ones.

Questions: iamgani.com
Educational content, not investment advice.
"""


def ascii_name(name: str) -> str:
    """The source filenames use em-dashes and other typographic characters.
    Some Windows extractors and older mobile unzip apps render those as mojibake
    or refuse the entry outright, which reads to a buyer as a corrupt download.
    Not worth the risk on a paid file — normalise to plain ASCII."""
    for bad, good in (("—", "-"), ("–", "-"), ("’", "'"), (" ", " ")):
        name = name.replace(bad, good)
    return " ".join(name.split())


def add(zf: zipfile.ZipFile, src: Path, arcname: str) -> None:
    if not src.exists():
        raise FileNotFoundError(src)
    zf.write(src, ascii_name(arcname))


def build_checklist(with_skill: bool) -> Path:
    """The two Checklist tiers. Sole difference is the bundled AI skill."""
    name = "Master-Investment-Checklist-AI.zip" if with_skill else "Master-Investment-Checklist.zip"
    dest = OUT / name

    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        zf.writestr("START-HERE.txt", START_HERE)
        for pattern in ("*.pdf", "*.docx", "*.xlsx"):
            for f in sorted(CHECKLIST_SRC.glob(pattern)):
                add(zf, f, f.name)

        if with_skill:
            # Unpack the skill so buyers get a folder they can drop straight
            # into ~/.claude/skills/ rather than a zip inside a zip.
            skill_zip = CHECKLIST_SRC / "study-material-collectorV4.zip"
            with zipfile.ZipFile(skill_zip) as src:
                for info in src.infolist():
                    if info.is_dir():
                        continue
                    zf.writestr(
                        "AI-Skill/study-material-collector/" + info.filename,
                        src.read(info.filename),
                    )
            add(zf, HOW_TO, "AI-Skill/HOW-TO-USE.md")

    return dest


# Which TTL source file belongs in which numbered folder. Everything ships in
# all four formats, so buyers can read it wherever they actually read.
TTL_LAYOUT = {
    "TTL-Complete-Dossier": "01-Main-Report",
    "TTL-Management-Report-Card": "02-Management-Report-Card",
    "TTL-Investment-Checklist-Answered": "04-Answered-Checklist",
    "TTL-One-Page": "05-Extras",
}
TTL_FORMATS = (".pdf", ".docx", ".html", ".md")


def build_ttl() -> Path:
    dest = OUT / "TTL-Full-Report-Kit.zip"

    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for stem, folder in TTL_LAYOUT.items():
            for ext in TTL_FORMATS:
                add(zf, TTL_SRC / (stem + ext), folder + "/" + stem + ext)

        # The model is the one component with no document formats.
        add(zf, TTL_SRC / "TTL-Model.xlsx", "03-Financial-Model/TTL-Model.xlsx")
        add(zf, TTL_SRC / "TTL-Model-Interactive.xlsm",
            "03-Financial-Model/TTL-Model-Interactive.xlsm")
        add(zf, TTL_SRC / "TTL-Chart-Pack.zip", "05-Extras/TTL-Chart-Pack.zip")

    return dest


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    built = [
        build_checklist(with_skill=False),
        build_checklist(with_skill=True),
        build_ttl(),
    ]

    # The free preview ships as-is; it is already a single clean PDF. Renamed
    # to match FILES["ttl-preview"] in the worker.
    preview = OUT / "TTL-Dossier-Preview.pdf"
    shutil.copy(SECRETS / "3. TTL" / "TTL-Dossier-Preview - Free.pdf", preview)
    built.append(preview)

    print("\nUpload these to the R2 bucket 'iamgani-files', names exactly as shown:\n")
    for f in built:
        print(f"  {f.name:38}  {f.stat().st_size / 1024 / 1024:6.2f} MB")
    print(f"\nBuild directory: {OUT}")
    print("\nStill needed in the bucket (not built here):")
    print("  IES_Power_Pitch_Deck.pdf                already uploaded")
    print("  IES-Power-Field-Guide.pdf               the Field Guide PDF")
    print("  (the paid blog post stays on worker.js this phase - no upload needed)")


if __name__ == "__main__":
    sys.exit(main())
