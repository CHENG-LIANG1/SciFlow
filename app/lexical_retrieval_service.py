"""PostgreSQL full-text retrieval for child chunks."""

from sqlalchemy import cast, func, select
from sqlalchemy.dialects.postgresql import REGCONFIG
from sqlalchemy.orm import Session

from app.models import DocumentChunk, DocumentChunkChild


def retrieve_keyword_child_chunks(
    db: Session,
    question: str,
    limit: int = 10,
    document_id: str | None = None,
    document_ids: list[str] | None = None,
) -> list[tuple[DocumentChunkChild, DocumentChunk, float]]:
    """Return child chunks ranked by PostgreSQL full-text relevance."""
    selected_document_ids = document_ids

    if selected_document_ids is None:
        if document_id is None:
            raise ValueError("document_id or document_ids is required")
        selected_document_ids = [document_id]

    if not selected_document_ids:
        return []

    search_query = func.websearch_to_tsquery(
        cast("english", REGCONFIG),
        question,
    )
    lexical_score = func.ts_rank_cd(
        DocumentChunkChild.search_vector,
        search_query,
        32,
    ).label("lexical_score")

    statement = (
        select(
            DocumentChunkChild,
            DocumentChunk,
            lexical_score,
        )
        .join(
            DocumentChunk,
            DocumentChunk.id
            == DocumentChunkChild.parent_chunk_id,
        )
        .where(
            DocumentChunk.document_id.in_(
                selected_document_ids
            ),
            DocumentChunkChild.search_vector.op("@@")(
                search_query
            ),
        )
        .order_by(lexical_score.desc())
        .limit(limit)
    )

    return [
        (child, parent, float(score))
        for child, parent, score
        in db.execute(statement).all()
    ]
