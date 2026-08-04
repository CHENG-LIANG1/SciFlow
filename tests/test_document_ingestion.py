import base64

import pymupdf

from app.document_ingestion import (
    is_image_document,
    is_supported_upload,
    normalize_upload_to_pdf,
)
from app.llm_service import render_pdf_pages_as_data_urls


TINY_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
)


def test_supported_research_upload_types() -> None:
    assert is_supported_upload("paper.pdf", "application/pdf")
    assert is_supported_upload("figure.PNG", "image/png")
    assert is_supported_upload("notes.md", "text/markdown")
    assert is_supported_upload("evidence.csv", "text/csv")
    assert not is_supported_upload("archive.zip", "application/zip")
    assert is_image_document("figure.webp")


def test_text_upload_is_normalized_to_searchable_pdf() -> None:
    result = normalize_upload_to_pdf("研究结论：证据支持该假设。".encode(), "notes.md", "text/markdown")
    with pymupdf.open(stream=result, filetype="pdf") as document:
        assert document.page_count == 1
        assert "研究结论" in document[0].get_text()


def test_image_upload_is_normalized_to_previewable_pdf(tmp_path) -> None:
    result = normalize_upload_to_pdf(TINY_PNG, "figure.png", "image/png")
    with pymupdf.open(stream=result, filetype="pdf") as document:
        assert document.page_count == 1
        assert document[0].get_images()
    normalized_path = tmp_path / "figure.pdf"
    normalized_path.write_bytes(result)
    images = render_pdf_pages_as_data_urls([str(normalized_path)])
    assert len(images) == 1
    assert images[0].startswith("data:image/jpeg;base64,")
