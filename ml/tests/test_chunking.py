"""Chunking is the foundation of retrieval quality — if it breaks, RAG silently degrades."""
from pathlib import Path

from ingest import chunk_article, parse_article, split_sections

SAMPLE = """# Sample article

**Article ID:** KB-099
**Category:** Testing

## First section
Body of the first section.

## Second section
Body of the second section.
"""


def test_split_sections_finds_headings():
    secs = split_sections(SAMPLE)
    assert [h for h, _ in secs] == ["First section", "Second section"]


def test_chunk_article_prepends_title_and_sets_metadata():
    art = {"title": "Sample article", "article_id": "KB-099", "category": "Testing", "raw": SAMPLE}
    chunks = chunk_article(art)
    assert len(chunks) == 2
    assert chunks[0]["text"].startswith("Sample article —")  # title prepended for self-describing chunks
    assert chunks[0]["metadata"]["article_id"] == "KB-099"
    assert chunks[0]["metadata"]["section"] == "First section"
    assert chunks[0]["id"].startswith("KB-099")


def test_parse_article_reads_frontmatter(tmp_path: Path):
    p = tmp_path / "sample.md"
    p.write_text(SAMPLE)
    art = parse_article(p)
    assert art["title"] == "Sample article"
    assert art["article_id"] == "KB-099"
    assert art["category"] == "Testing"
