#!/usr/bin/env python3
"""
Extracts and indexes the Maxus Mifa 7 Owner's Manual PDF into a compact JSON
index (data/manual-index.json) for fast BM25 retrieval in the Next.js backend.
"""

import json
import os
import re
import sys
from pathlib import Path
import pymupdf

PDF_PATH = sys.argv[1] if len(sys.argv) > 1 else "/tmp/mifa-7-owner-manual.pdf"
OUT_PATH = Path(__file__).resolve().parent.parent / "data" / "manual-index.json"

STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "been", "being", "by", "can",
    "could", "do", "does", "for", "from", "has", "have", "he", "her", "hers",
    "him", "his", "if", "in", "into", "is", "it", "its", "may", "might", "must",
    "no", "not", "of", "on", "or", "our", "shall", "should", "so", "such",
    "than", "that", "the", "their", "them", "then", "there", "these", "they",
    "this", "to", "under", "up", "was", "we", "were", "what", "when", "where",
    "which", "who", "will", "with", "would", "you", "your",
}


def tokenize(text: str) -> list[str]:
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    return [t for t in tokens if len(t) > 1 and t not in STOPWORDS]


def parse_toc(doc: pymupdf.Document) -> dict[int, str]:
    """Parse Table of Contents (PDF pages 3..7, 0-indexed 2..6) into manual_page -> topic."""
    toc_map: dict[int, str] = {}
    for p_idx in range(2, 7):
        if p_idx >= len(doc):
            break
        raw = doc[p_idx].get_text("text")
        lines = [line.strip() for line in raw.splitlines() if line.strip()]
        # Join lines that split dots/page numbers
        joined = "\n".join(lines)
        # Match "Heading .... 123"
        for m in re.finditer(r"([^\n\.]{2,90}?)\s*(?:\.\s*){3,}(\d{1,3})\b", joined):
            title = re.sub(r"\s+", " ", m.group(1)).strip(" .-")
            page_num = int(m.group(2))
            if title and title.lower() != "contents":
                if page_num not in toc_map:
                    toc_map[page_num] = title
                elif len(toc_map[page_num]) < 80 and title not in toc_map[page_num]:
                    toc_map[page_num] += f" / {title}"
    return toc_map


def clean_page_text(raw: str, manual_page: int) -> tuple[str, str]:
    """Return (chapter_header, cleaned_body_text) for a manual page."""
    lines = [re.sub(r"\s+", " ", l).strip() for l in raw.splitlines()]
    lines = [l for l in lines if l]
    if not lines:
        return "", ""

    # First line is typically the chapter running header (e.g. "Preface", "Driving")
    chapter = lines[0] if len(lines[0]) <= 55 else ""

    # Drop trailing standalone page number if it matches manual_page
    if lines and lines[-1] == str(manual_page):
        lines.pop()

    # Reconstruct paragraphs sensibly (join wrapped single-word/short lines)
    body_lines = lines[1:] if chapter else lines
    text = " ".join(body_lines)
    text = re.sub(r"\s+([,.;:!?])", r"\1", text)
    text = re.sub(r"\s+", " ", text).strip()
    return chapter, text


def build_index():
    doc = pymupdf.open(PDF_PATH)
    toc_map = parse_toc(doc)

    pages = []
    current_toc_topic = "Preface"

    # Manual content starts at PDF page 9 (0-indexed 8) -> manual page 1
    for pdf_idx in range(8, len(doc)):
        manual_page = pdf_idx - 7
        raw = doc[pdf_idx].get_text("text")
        chapter, body = clean_page_text(raw, manual_page)
        if manual_page in toc_map:
            current_toc_topic = toc_map[manual_page]

        if not body or len(body) < 25:
            continue

        section = chapter or current_toc_topic
        if chapter and current_toc_topic and chapter.lower() not in current_toc_topic.lower():
            section = f"{chapter} — {current_toc_topic}"

        pages.append({
            "page": manual_page,
            "pdfPage": pdf_idx + 1,
            "chapter": chapter or "General",
            "section": section,
            "text": body,
        })

    # Chunk pages: keep each page as a chunk if <= 450 words, or split long pages
    # with overlap so citations point to exact manual pages.
    chunks = []
    for p in pages:
        words = p["text"].split()
        if len(words) <= 480:
            chunks.append({
                "id": f"p{p['page']}",
                "pageStart": p["page"],
                "pageEnd": p["page"],
                "chapter": p["chapter"],
                "section": p["section"],
                "text": p["text"],
            })
        else:
            step = 360
            size = 440
            part = 1
            for start in range(0, len(words), step):
                slice_words = words[start:start + size]
                if len(slice_words) < 30 and part > 1:
                    break
                chunks.append({
                    "id": f"p{p['page']}-{part}",
                    "pageStart": p["page"],
                    "pageEnd": p["page"],
                    "chapter": p["chapter"],
                    "section": p["section"],
                    "text": " ".join(slice_words),
                })
                part += 1
                if start + size >= len(words):
                    break

    # Precompute basic stats for verification
    total_words = sum(len(c["text"].split()) for c in chunks)
    chapters = sorted({c["chapter"] for c in chunks})

    output = {
        "manualTitle": "SAIC MAXUS MIFA 7 Owner's Manual",
        "totalPdfPages": len(doc),
        "indexedPages": len(pages),
        "totalChunks": len(chunks),
        "chapters": chapters,
        "chunks": chunks,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, separators=(",", ":"))

    size_kb = os.path.getsize(OUT_PATH) / 1024
    print(f"Indexed {len(pages)} pages into {len(chunks)} chunks ({total_words} words, {size_kb:.1f} KB)")
    print(f"Chapters ({len(chapters)}): {chapters[:15]}")


if __name__ == "__main__":
    build_index()
