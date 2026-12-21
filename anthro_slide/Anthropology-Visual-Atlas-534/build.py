#!/usr/bin/env python3
"""Build Anthropology-Visual-Atlas-534.html from the editable sources in src/.

Agents work in src/ (one file per sheet), then run:  python3 build.py
  src/data/sheets/001.json .. 534.json   sheet text (parts/lines of sheet n)
  src/data/gallery/001.json .. 534.json  image metadata for sheet n
  src/data/assets.json                   the 24 sheet-image paths
  src/style.css, src/app.js, src/template.html   shared shell (one owner)
Output is the single-file HTML next to this script; assets/ is used as-is.
Build fails if sheet/gallery numbering breaks, a referenced image is
missing, a gallery SHA-256 mismatches, or a sheet references an unknown
asset id -- so a bad edit cannot silently ship.
"""
import hashlib
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "Anthropology-Visual-Atlas-534.html"
TOKENS = {
    "__BUILD_STYLE_CSS__": SRC / "style.css",
    "__BUILD_DATA_JSON__": None,      # assembled below
    "__BUILD_ASSETS_JSON__": None,    # loaded below
    "__BUILD_GALLERY_JSON__": None,   # assembled below
    "__BUILD_APP_JS__": SRC / "app.js",
}


def load(p):
    return json.loads(p.read_text(encoding="utf-8"))


def dump_compact(obj):
    # Mirrors the original embedding: compact JSON, '<' escaped so the
    # text is safe inside a <script> block.
    s = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    return s.replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def gather(subdir):
    files = sorted((SRC / "data" / subdir).glob("*.json"))
    objs = []
    for i, f in enumerate(files, start=1):
        if int(f.stem) != i:
            sys.exit(f"build: {f} breaks the 1..N sequence in data/{subdir}")
        obj = load(f)
        if obj.get("n") != i:
            sys.exit(f"build: {f} has n={obj.get('n')!r}, expected {i}")
        objs.append(obj)
    return objs


def collect_asset_refs(x, out):
    if isinstance(x, dict):
        if "asset" in x:
            out.add(str(x["asset"]))
        for v in x.values():
            collect_asset_refs(v, out)
    elif isinstance(x, list):
        for v in x:
            collect_asset_refs(v, out)


def main():
    sheets = gather("sheets")
    gallery = gather("gallery")
    if len(sheets) != len(gallery):
        sys.exit(f"build: {len(sheets)} sheets vs {len(gallery)} gallery files")
    assets = load(SRC / "data" / "assets.json")

    # referenced sheet images must exist in the bank, bank files must exist
    refs = set()
    for s in sheets:
        collect_asset_refs(s, refs)
    unknown = refs - set(assets)
    if unknown:
        sys.exit(f"build: sheets reference unknown asset ids: {sorted(unknown)}")
    for rel in assets.values():
        if not (ROOT / rel).is_file():
            sys.exit(f"build: missing sheet image {rel}")

    # gallery images must exist and match their recorded SHA-256
    n_images = 0
    for g in gallery:
        for im in g["images"]:
            n_images += 1
            p = ROOT / im["file"]
            if not p.is_file():
                sys.exit(f"build: missing gallery image {im['file']} ({im.get('image_id')})")
            want = im.get("sha256")
            if want and hashlib.sha256(p.read_bytes()).hexdigest() != want:
                sys.exit(f"build: sha256 mismatch for {im['file']} ({im.get('image_id')})")

    replacements = {
        "__BUILD_STYLE_CSS__": (SRC / "style.css").read_text(encoding="utf-8"),
        "__BUILD_DATA_JSON__": dump_compact(sheets),
        "__BUILD_ASSETS_JSON__": dump_compact(assets),
        "__BUILD_GALLERY_JSON__": dump_compact(gallery),
        "__BUILD_APP_JS__": (SRC / "app.js").read_text(encoding="utf-8"),
    }
    html = (SRC / "template.html").read_text(encoding="utf-8")
    for token in replacements:
        if f"<script{token}" in html or f"<style{token}" in html:
            sys.exit(f"build: token {token} sits inside a tag in template.html (corrupt template)")
    for token, text in replacements.items():
        if html.count(token) != 1:
            sys.exit(f"build: token {token} occurs {html.count(token)}x in template.html")
        html = html.replace(token, text)
    if ";base64," in html:
        sys.exit("build: base64 data found in output (an image was pasted back in?)")

    OUT.write_text(html, encoding="utf-8")
    print(f"built {OUT.name}: {len(sheets)} sheets, {n_images} gallery images, "
          f"{len(assets)} sheet images, {len(html.encode())/1e6:.2f} MB")


if __name__ == "__main__":
    main()
