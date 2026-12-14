#!/usr/bin/env python3
"""
Parses MIFA7_Owner_Knowledge_Base.md (SG Maxus Owners Telegram Group export)
into a structured JSON index (data/telegram-index.json) for fast BM25 retrieval
and clickable section previews in the Next.js app.
"""

import json
import os
import re
import sys
from pathlib import Path

MD_PATH = sys.argv[1] if len(sys.argv) > 1 else "/tmp/MIFA7_Owner_Knowledge_Base.md"
OUT_PATH = Path(__file__).resolve().parent.parent / "data" / "telegram-index.json"


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return s[:60] or "section"


def parse_frontmatter(raw: str) -> tuple[dict[str, str], str]:
    meta: dict[str, str] = {}
    if raw.startswith("---\n"):
        end = raw.find("\n---\n", 4)
        if end != -1:
            fm = raw[4:end]
            for line in fm.splitlines():
                if ":" in line:
                    k, v = line.split(":", 1)
                    meta[k.strip()] = v.strip().strip('"').strip("'")
            return meta, raw[end + 5 :]
    return meta, raw


def build_index():
    raw = Path(MD_PATH).read_text(encoding="utf-8")
    meta, body = parse_frontmatter(raw)

    lines = body.splitlines()
    chunks = []

    current_h1 = ""
    current_h2 = ""
    buf: list[str] = []

    def flush():
        text = "\n".join(buf).strip()
        if not text or len(text) < 30:
            return
        # Skip the meta AI-reader instructions and contributor index from Q&A chunks
        h1_lower = current_h1.lower()
        if "how to use this file" in h1_lower or "contributor index" in h1_lower:
            return

        chapter = current_h1 or "General"
        section = f"{current_h1} — {current_h2}" if current_h2 else chapter
        chunk_id = slugify(current_h2 or current_h1)
        # Ensure unique IDs
        existing_ids = {c["id"] for c in chunks}
        base_id = chunk_id
        idx = 2
        while chunk_id in existing_ids:
            chunk_id = f"{base_id}-{idx}"
            idx += 1

        chunks.append({
            "id": chunk_id,
            "chapter": chapter,
            "section": section,
            "text": text,
        })

    for line in lines:
        if line.startswith("# ") and not line.startswith("## "):
            flush()
            buf = []
            current_h1 = line[2:].strip()
            current_h2 = ""
        elif line.startswith("## "):
            flush()
            buf = []
            current_h2 = line[3:].strip()
        elif line.strip() == "---":
            continue
        else:
            buf.append(line)

    flush()

    total_words = sum(len(c["text"].split()) for c in chunks)
    output = {
        "title": meta.get(
            "title",
            "Maxus MIFA 7 Owner Knowledge Base — SG Maxus Owners Telegram Group",
        ),
        "source": meta.get("source", "SG Maxus Owners Telegram Group"),
        "market": meta.get("market", "Singapore (RHD)"),
        "compiled": meta.get("compiled", "2026-12-14"),
        "totalSections": len(chunks),
        "chunks": chunks,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, separators=(",", ":"))

    size_kb = os.path.getsize(OUT_PATH) / 1024
    print(f"Indexed {len(chunks)} Telegram sections ({total_words} words, {size_kb:.1f} KB)")
    for c in chunks[:8]:
        print(f"  - [{c['id']}] {c['section']} ({len(c['text'].split())} words)")


if __name__ == "__main__":
    build_index()
