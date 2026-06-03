"""Ingest the knowledge base into the vector store.

Reads data/kb/*.md, splits each article into section-level chunks (one per `##` heading),
prepends the article title to every chunk so a retrieved fragment is self-describing, and
upserts everything into Chroma. Re-running is idempotent (stable chunk IDs + upsert).

To swap corpora (e.g. CUAD contracts): point KB_DIR at the new docs and adjust `parse_article`
to match their structure. The store/search/api layers don't change.
"""
from __future__ import annotations

import re
from pathlib import Path

from store import add_chunks, get_collection

KB_DIR = Path(__file__).resolve().parent.parent / "data" / "kb"
MAX_CHUNK_CHARS = 900  # split oversized sections so no single chunk dominates a result


def parse_article(path: Path) -> dict:
    text = path.read_text(encoding="utf-8")
    title = next((l[2:].strip() for l in text.splitlines() if l.startswith("# ")), path.stem)
    article_id = (re.search(r"\*\*Article ID:\*\*\s*(\S+)", text) or [None, path.stem])[1]
    category = (re.search(r"\*\*Category:\*\*\s*(.+)", text) or [None, "General"])[1].strip()
    return {"title": title, "article_id": article_id, "category": category, "raw": text}


def split_sections(raw: str) -> list[tuple[str, str]]:
    """Return [(section_heading, section_body)] split on `##` headings."""
    parts = re.split(r"^##\s+(.+)$", raw, flags=re.MULTILINE)
    # parts[0] is the preamble (title + metadata); skip it. Then alternating head, body.
    sections = []
    for i in range(1, len(parts), 2):
        heading = parts[i].strip()
        body = parts[i + 1].strip() if i + 1 < len(parts) else ""
        if body:
            sections.append((heading, body))
    return sections


def chunk_article(art: dict) -> list[dict]:
    chunks = []
    for s_idx, (heading, body) in enumerate(split_sections(art["raw"])):
        # Hard-split very long sections on paragraph boundaries.
        pieces = [body]
        if len(body) > MAX_CHUNK_CHARS:
            pieces, cur = [], ""
            for para in body.split("\n\n"):
                if len(cur) + len(para) > MAX_CHUNK_CHARS and cur:
                    pieces.append(cur.strip())
                    cur = ""
                cur += para + "\n\n"
            if cur.strip():
                pieces.append(cur.strip())
        for p_idx, piece in enumerate(pieces):
            cid = f"{art['article_id']}::{s_idx}::{p_idx}"
            text = f"{art['title']} — {heading}\n\n{piece}"
            chunks.append(
                {
                    "id": cid,
                    "text": text,
                    "metadata": {
                        "article_id": art["article_id"],
                        "title": art["title"],
                        "category": art["category"],
                        "section": heading,
                        "source": f"data/kb/{Path(art['title']).name}",
                    },
                }
            )
    return chunks


def main() -> None:
    files = sorted(KB_DIR.glob("*.md"))
    if not files:
        raise SystemExit(f"No KB markdown found in {KB_DIR}")
    collection = get_collection(reset=True)
    total = 0
    for path in files:
        art = parse_article(path)
        # source should point at the real file, not the title
        chunks = chunk_article(art)
        for c in chunks:
            c["metadata"]["source"] = f"data/kb/{path.name}"
        add_chunks(collection, chunks)
        total += len(chunks)
        print(f"  {path.name}: {len(chunks)} chunks  [{art['article_id']} · {art['category']}]")
    print(f"\nIngested {total} chunks from {len(files)} articles into '{collection.name}'.")


if __name__ == "__main__":
    main()
