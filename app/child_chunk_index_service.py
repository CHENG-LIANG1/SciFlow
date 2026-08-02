"""Child Chunk 向量索引构建服务。

作用：为指定文档重新拆分全部 Parent Chunk，生成子块 Embedding，并以事务方式写入数据库。
解决的问题：把细粒度召回结构变成可重复构建的离线索引；先删除旧子块可避免重复数据污染检索与排序。
"""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.child_chunk_service import split_into_child_chunks
from app.embedding_service import generate_embedding
from app.models import DocumentChunk, DocumentChunkChild


def rebuild_child_chunk_index(
    db: Session,
    document_id: str,
) -> dict[str, int]:
    """
    重新生成指定文档的全部 Child Chunk。

    执行过程：
    1. 查询文档下的所有 Parent Chunk
    2. 删除这些 Parent 原有的 Child
    3. 将 Parent 拆成更小的 Child
    4. 为 Child 生成 Embedding
    5. 写入数据库
    """
    parents = list(
        db.scalars(
            select(DocumentChunk)
            .where(
                DocumentChunk.document_id
                == document_id
            )
            .order_by(
                DocumentChunk.page_number,
                DocumentChunk.chunk_index,
            )
        ).all()
    )

    if not parents:
        raise ValueError(
            f"No parent chunks found for document: {document_id}"
        )

    parent_ids = [
        parent.id
        for parent in parents
    ]

    db.execute(
        delete(DocumentChunkChild).where(
            DocumentChunkChild.parent_chunk_id.in_(
                parent_ids
            )
        )
    )

    child_count = 0

    for parent in parents:
        child_texts = split_into_child_chunks(
            parent.text,
            max_chars=350,
            long_sentence_overlap=60,
        )

        for child_index, child_text in enumerate(
            child_texts
        ):
            child = DocumentChunkChild(
                parent_chunk_id=parent.id,
                child_index=child_index,
                text=child_text,
                embedding=generate_embedding(
                    child_text
                ),
            )

            db.add(child)
            child_count += 1

    db.commit()

    return {
        "parent_count": len(parents),
        "child_count": child_count,
    }
