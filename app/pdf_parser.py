"""PDF 文本解析模块。

作用：读取 PDF 的全文及逐页文本，并保留从 1 开始的页码。
解决的问题：把非结构化论文转换成可切分、可索引且可引用的语料，是 RAG 知识摄取链路的起点。
"""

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
