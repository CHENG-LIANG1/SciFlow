"""PDF 文档后台处理服务。

负责：
1. 解析 PDF 页面
2. 生成 Parent Chunk 和向量
3. 生成 Child Chunk 和向量
4. 更新文档处理状态
"""

import logging

from sqlalchemy import update

from app.child_chunk_index_service import rebuild_child_chunk_index
from app.database import SessionLocal
from app.embedding_service import generate_embedding
from app.enums import DocumentStatus
from app.models import Document, DocumentChunk, DocumentPage
from app.pdf_parser import extract_pages_from_pdf
from app.text_chunker import split_text
from app.document_ingestion import is_image_document


logger = logging.getLogger(__name__)


def recover_interrupted_documents() -> int:
    """Mark in-process documents as failed after an application restart."""
    db = SessionLocal()

    try:
        result = db.execute(
            update(Document)
            .where(Document.status == DocumentStatus.processing.value)
            .values(
                status=DocumentStatus.failed.value,
                processing_progress=0,
                processing_message="上次处理因应用关闭而中断",
                processing_error="请删除该文档后重新上传。",
            )
        )
        db.commit()
        return int(result.rowcount or 0)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def build_document_summary(pages: list[dict], limit: int = 360) -> str | None:
    """从文档开头提取简洁、稳定的悬浮简介，不额外阻塞 PDF 入库。"""
    text = " ".join(str(page.get("text", "")) for page in pages[:2])
    normalized = " ".join(text.split())
    if not normalized:
        return None
    return normalized[:limit].rstrip()


def build_first_page_preview(pages: list[dict], limit: int = 700) -> str | None:
    if not pages:
        return None
    normalized = " ".join(str(pages[0].get("text", "")).split())
    return normalized[:limit].rstrip() or None


def process_document(
    document_id: str,
    file_path: str,
) -> None:
    """
    处理指定 PDF 文档。

    该函数会创建自己的数据库 Session，
    不依赖上传接口中的请求 Session。
    """
    db = SessionLocal()

    try:
        document = db.get(
            Document,
            document_id,
        )

        if document is None:
            logger.error(
                "Document not found: %s",
                document_id,
            )
            return

        pages = extract_pages_from_pdf(file_path)
        if is_image_document(document.title) and pages and not any(page["text"].strip() for page in pages):
            pages[0]["text"] = (
                f"图像文档：{document.title}。原始图像将在回答阶段提供给支持视觉理解的模型。"
            )

        document.page_count = len(pages)
        document.summary = build_document_summary(pages)
        document.first_page_preview = build_first_page_preview(pages)
        document.processing_progress = 25
        document.processing_message = f"已解析 {len(pages)} 页，正在生成向量"
        document.processing_error = None
        db.commit()

        document_pages: list[DocumentPage] = []
        document_chunks: list[DocumentChunk] = []

        for page in pages:
            page_number = page["page_number"]
            page_text = page["text"]

            document_pages.append(
                DocumentPage(
                    document_id=document_id,
                    page_number=page_number,
                    text=page_text,
                )
            )

            parent_chunks = split_text(page_text)

            for chunk_index, chunk_text in enumerate(
                parent_chunks
            ):
                document_chunks.append(
                    DocumentChunk(
                        document_id=document_id,
                        page_number=page_number,
                        chunk_index=chunk_index,
                        text=chunk_text,
                        embedding=generate_embedding(
                            chunk_text
                        ),
                    )
                )

        document.chunk_count = len(document_chunks)
        document.processing_progress = 70
        document.processing_message = f"已生成 {len(document_chunks)} 个文本片段"

        db.add_all(document_pages)
        db.add_all(document_chunks)
        db.commit()

        document.processing_progress = 85
        document.processing_message = "正在构建细粒度检索索引"
        db.commit()

        rebuild_child_chunk_index(
            db=db,
            document_id=document_id,
        )

        document.status = DocumentStatus.completed.value
        document.processing_progress = 100
        document.processing_message = (
            f"处理完成 · {document.page_count} 页 · "
            f"{document.chunk_count} 个片段"
        )
        document.processing_error = None
        db.commit()

        logger.info(
            "Document processing completed: %s",
            document_id,
        )

    except Exception as exc:
        db.rollback()

        failed_document = db.get(
            Document,
            document_id,
        )

        if failed_document is not None:
            failed_document.status = (
                DocumentStatus.failed.value
            )
            failed_document.processing_message = "处理失败"
            failed_document.processing_error = (
                str(exc) or exc.__class__.__name__
            )[:2000]
            db.commit()

        logger.exception(
            "Document processing failed: %s",
            document_id,
        )

    finally:
        db.close()
