"""Normalize supported research uploads into the PDF-based storage pipeline."""

from __future__ import annotations

from html import escape
from pathlib import Path

import pymupdf


IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
TEXT_EXTENSIONS = {".txt", ".md", ".markdown", ".csv", ".json"}
SUPPORTED_EXTENSIONS = {".pdf", *IMAGE_EXTENSIONS, *TEXT_EXTENSIONS}


def upload_extension(filename: str) -> str:
    return Path(filename).suffix.lower()


def is_supported_upload(filename: str, content_type: str | None = None) -> bool:
    extension = upload_extension(filename)
    if extension in SUPPORTED_EXTENSIONS:
        return True
    return (content_type or "").split(";", 1)[0].strip().lower() in {
        "application/pdf", "image/png", "image/jpeg", "image/webp",
        "text/plain", "text/markdown", "text/csv", "application/json",
    }


def is_image_document(filename: str) -> bool:
    return upload_extension(filename) in IMAGE_EXTENSIONS


def _decode_text(content: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-16", "gb18030"):
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise ValueError("文本文件编码无法识别，请使用 UTF-8、UTF-16 或 GB18030")


def _text_to_pdf(content: bytes, title: str) -> bytes:
    text = _decode_text(content).replace("\x00", "").strip()
    if not text:
        raise ValueError("文本文件没有可读取的内容")

    document = pymupdf.open()
    chunks = [text[index:index + 1800] for index in range(0, len(text), 1800)]
    for page_index, chunk in enumerate(chunks):
        page = document.new_page(width=595, height=842)
        heading = escape(title) if page_index == 0 else f"{escape(title)} · {page_index + 1}"
        body = escape(chunk).replace("\n", "<br>")
        page.insert_htmlbox(
            pymupdf.Rect(48, 42, 547, 800),
            f"<style>body{{font-family:sans-serif;font-size:10pt;line-height:1.55;color:#2f2b28}}h1{{font-size:15pt;margin:0 0 16px}}</style><h1>{heading}</h1><div>{body}</div>",
        )
    return document.tobytes(garbage=4, deflate=True)


def normalize_upload_to_pdf(content: bytes, filename: str, content_type: str | None = None) -> bytes:
    """Return a valid PDF while keeping the user's original filename as metadata."""
    extension = upload_extension(filename)
    if extension == ".pdf" or content_type == "application/pdf":
        try:
            with pymupdf.open(stream=content, filetype="pdf") as document:
                if document.page_count < 1:
                    raise ValueError("PDF 没有可读取的页面")
        except Exception as exc:
            raise ValueError("PDF 文件无效或已损坏") from exc
        return content

    if extension in IMAGE_EXTENSIONS or (content_type or "").startswith("image/"):
        image_type = "jpeg" if extension in {".jpg", ".jpeg"} else extension.lstrip(".")
        try:
            with pymupdf.open(stream=content, filetype=image_type) as image_document:
                return image_document.convert_to_pdf()
        except Exception as exc:
            raise ValueError("图片文件无效或无法读取") from exc

    if extension in TEXT_EXTENSIONS or (content_type or "").startswith("text/") or content_type == "application/json":
        return _text_to_pdf(content, filename)

    raise ValueError("暂不支持这种文件格式")
