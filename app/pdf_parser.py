import pymupdf

def extract_text_from_pdf(file_path: str) -> str:
    document = pymupdf.open(file_path)
    pages_text = []
    for page in document:
        pages_text.append(page.get_text())

    document.close()
    return "\n".join(pages_text)


def extract_pages_from_pdf(file_path: str) -> list[dict]:
    document = pymupdf.open(file_path)
    pages = []
    for page_index, page in enumerate(document):
        pages.append({
            "page_number": page_index + 1,
            "text": page.get_text(),
        })
    document.close()
    return pages