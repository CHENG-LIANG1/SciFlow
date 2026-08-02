"""基础语义召回与邻居扩展服务。

作用：使用 pgvector 余弦距离检索最相关 Chunk，并按页码与块序号补充命中块的相邻内容。
解决的问题：向量 Top-K 负责召回与初步排序（距离越小越相关）；邻居扩展补回被切块边界丢失的上下文，降低 Agent 断章取义的风险。
"""

from sqlalchemy import select, or_
from sqlalchemy.orm import Session
from app.embedding_service import generate_embedding
from app.models import DocumentChunk



def retrieve_similar_chunks(
    db: Session,
    document_id: str,
    question: str,
    limit: int = 5,
) -> list[tuple[DocumentChunk, float]]:
    question_embedding = generate_embedding(question)

    distance = DocumentChunk.embedding.cosine_distance(
        question_embedding
    ).label("distance")

    statement = (
        select(DocumentChunk, distance)
        .where(
            DocumentChunk.document_id == document_id,
            DocumentChunk.embedding.is_not(None),
        )
        .order_by(distance)
        .limit(limit)
    )

    rows = db.execute(statement).all()

    return [
        (chunk, float(distance_value))
        for chunk, distance_value in rows
    ]


def expand_with_neighbors(
    db: Session,
    rows: list[tuple[DocumentChunk, float]],
    window: int = 1,
) -> list[DocumentChunk]:
    chunk_keys: set[tuple[str, int, int]] = set()

    for chunk, _ in rows:
        start_index = max(0, chunk.chunk_index - window)
        end_index = chunk.chunk_index + window

        for chunk_index in range(start_index, end_index + 1):
            chunk_keys.add(
                (
                    chunk.document_id,
                    chunk.page_number,
                    chunk_index,
                )
            )

    if not chunk_keys:
        return []

    conditions = [
        (
            (DocumentChunk.document_id == document_id)
            & (DocumentChunk.page_number == page_number)
            & (DocumentChunk.chunk_index == chunk_index)
        )
        for document_id, page_number, chunk_index in chunk_keys
    ]

    statement = (
        select(DocumentChunk)
        .where(or_(*conditions))
        .order_by(
            DocumentChunk.page_number,
            DocumentChunk.chunk_index,
        )
    )

    return list(db.scalars(statement).all())
