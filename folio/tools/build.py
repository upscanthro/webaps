#!/usr/bin/env python3
"""Build Folio's public subject data from the standalone Folio-Final.html.

Usage (from the repository root):
    python3 folio/tools/build.py [--source PATH]

Default source: private-input/Folio-Final.html (git-ignored; never publish it
or any workspace export). Default output: folio/data/. The shell assets
(index.html, assets/) are maintained by hand; this script only (re)builds the
data files and writes a private report to private-input/BUILD-REPORT.md.
"""
from pathlib import Path
import argparse, json, re, sys

ROOT = Path(__file__).resolve().parents[2]
TARGET, LIMIT = 512 * 1024, 1024 * 1024


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def write(path, value):
    body = encode(value)
    if len(body) > LIMIT:
        raise ValueError(f"{path} exceeds 1 MiB ({len(body)} bytes)")
    path.write_bytes(body)
    return len(body)


def build_subject(out, slug, doc):
    folder = out / slug
    folder.mkdir(parents=True, exist_ok=True)
    for stale in folder.glob("part-*.json"):
        stale.unlink()
    records, paths, sizes = [], [], []

    def flush():
        if not records:
            return
        path = folder / f"part-{len(paths) + 1:04d}.json"
        sizes.append(write(path, records))
        paths.append(path.relative_to(out).as_posix())
        records.clear()

    # Each record carries its section index; section metadata lives once in
    # the descriptor. Repeated titles stay separate sections, in order.
    size, record_no = 2, 0
    for i, section in enumerate(doc["sections"]):
        for topic in section["topics"]:
            record_no += 1
            record = [i, topic]
            raw = encode(record)
            if len(raw) + 1 > LIMIT:
                raise ValueError(
                    f"Single record exceeds 1 MiB: subject={slug} "
                    f"section={i + 1} record={record_no} ({len(raw)} bytes). "
                    "Split this record's bytes into numbered parts before building."
                )
            n = len(raw) + 1
            if records and size + n > TARGET:
                flush()
                size = 2
            records.append(record)
            size += n
    flush()
    meta = {k: v for k, v in doc.items() if k != "sections"}
    meta["sections"] = [
        {k: v for k, v in sec.items() if k != "topics"} for sec in doc["sections"]
    ]
    sizes.append(write(folder / "subject.json", {"meta": meta, "parts": paths}))
    rebuilt = json.loads(encode(meta))
    for section in rebuilt["sections"]:
        section["topics"] = []
    for path in paths:
        for i, topic in json.loads((out / path).read_bytes()):
            rebuilt["sections"][i]["topics"].append(topic)
    assert rebuilt == doc, f"Round trip failed for {slug}"
    return {
        "id": slug,
        "title": doc["subjectTitle"],
        "label": doc["subjectTitle"],
        "descriptor": f"{slug}/subject.json",
        "sections": len(doc["sections"]),
        "topics": sum(len(s["topics"]) for s in doc["sections"]),
        "_sizes": sizes,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", default=str(ROOT / "private-input" / "Folio-Final.html"))
    ap.add_argument("--out", default=str(ROOT / "folio" / "data"))
    args = ap.parse_args()
    src_path, out = Path(args.source), Path(args.out)
    if not src_path.is_file():
        sys.exit(f"Source not found: {src_path} (see docstring; keep it in private-input/)")
    src = src_path.read_text(encoding="utf-8")
    out.mkdir(parents=True, exist_ok=True)

    manifest = {"version": 1, "subjects": []}
    for tag, slug in [("seed", "anthropology"), ("gs", "gs3")]:
        match = re.search(
            r'<script type="application/json" id=' + tag + r'>(.*?)</script>', src, re.S
        )
        if not match:
            raise ValueError(f"Missing embedded subject {tag}")
        manifest["subjects"].append(build_subject(out, slug, json.loads(match.group(1))))

    # Insert approved additional subjects here: build_subject(out, "slug", doc).

    assert len({s["title"] for s in manifest["subjects"]}) == len(
        manifest["subjects"]
    ), "Duplicate subject titles"
    sizes = [s.pop("_sizes") for s in manifest["subjects"]]
    write(out / "manifest.json", manifest)

    files = [p for p in (ROOT / "folio").rglob("*") if p.is_file()]
    biggest = max(files, key=lambda p: p.stat().st_size)
    lines = [
        "# Folio build report (private — not published)",
        "",
        f"- Source: {src_path.name} ({src_path.stat().st_size} bytes)",
        f"- Subjects: " + ", ".join(
            f"{s['title']} ({s['sections']} sections, {s['topics']} topics)"
            for s in manifest["subjects"]
        ),
        f"- Chunks per subject: " + ", ".join(str(len(x) - 1) for x in sizes),
        f"- Largest deployed file: {biggest.relative_to(ROOT)} "
        f"({biggest.stat().st_size} bytes; limit {LIMIT})",
        "- Round-trip reconstruction: PASS for every subject",
        "- Validation failures: none",
        "",
        "Migration checklist: export progress/workspace in the old standalone",
        "copy, open the hosted folio/, restore the backup there, and test in a",
        "fresh browser profile. Browser storage does not move between file://",
        "and the Pages origin on its own.",
        "",
    ]
    report = ROOT / "private-input" / "BUILD-REPORT.md"
    report.parent.mkdir(parents=True, exist_ok=True)
    report.write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps(manifest, ensure_ascii=False, indent=1))
    print(f"Largest file in folio/: {biggest.stat().st_size} bytes ({biggest})")
    print(f"Report: {report}")


if __name__ == "__main__":
    main()
