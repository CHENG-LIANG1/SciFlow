"""Document search, retrieval inspection, and legacy single-document RAG routes."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import DocumentChunk
from app.rag_pipeline import run_rag_pipeline
from app.rag_service import build_context, build_rag_prompt
from app.retrieval_service import expand_with_neighbors, retrieve_similar_chunks

router = APIRouter(tags=["retrieval"])

@router.get("/documents/{document_id}/chunks")
async def get_document_chunks(
    document_id: str,
    db: Session = Depends(get_db),
):
    statement = (
        select(DocumentChunk)
        .where(DocumentChunk.document_id == document_id)
        .order_by(
            DocumentChunk.page_number,
            DocumentChunk.chunk_index,
        )
    )

    chunks = db.scalars(statement).all()

    return chunks


@router.get("/documents/{document_id}/search")
async def search_document_chunks(
    document_id: str,
    keyword: str,
    db: Session = Depends(get_db),
):
    statement = (
        select(DocumentChunk)
        .where(
            DocumentChunk.document_id == document_id,
            DocumentChunk.text.ilike(f"%{keyword}%"),
        )
        .order_by(
            DocumentChunk.page_number,
            DocumentChunk.chunk_index,
        )
    )

    chunks = db.scalars(statement).all()

    return chunks


@router.get("/documents/{document_id}/semantic-search")
async def semantic_search_document_chunks(
    document_id: str,
    question: str,
    limit: int = Query(default=5, ge=1, le=30),
    db: Session = Depends(get_db),
):
    rows = retrieve_similar_chunks(
        db=db,
        document_id=document_id,
        question=question,
        limit=limit
    )

    return [
        {
            "id": chunk.id,
            "page_number": chunk.page_number,
            "chunk_index": chunk.chunk_index,
            "text": chunk.text,
            "distance": float(distance_value),
        }
        for chunk, distance_value in rows
    ]


@router.get("/documents/{document_id}/rag-preview")
async def preview_rag(
    document_id: str,
    question: str,
    limit: int = Query(default=5, ge=1, le=20),
    db: Session = Depends(get_db),
):
    rows = retrieve_similar_chunks(
        db=db,
        document_id=document_id,
        question=question,
        limit=limit,
    )

    chunks = expand_with_neighbors(db=db, rows=rows, window=1)

    context = build_context(chunks)

    prompt = build_rag_prompt(
        question=question,
        context=context,
    )

    return {
        "question": question,
        "source_count": len(rows),
        "context_chunk_count": len(chunks),
        "context": context,
        "prompt": prompt,
    }


@router.get("/documents/{document_id}/rag-answer")
async def get_rag_answer(
    document_id: str,
    question: str,
    limit: int = Query(default=5, ge=1, le=20),
    db: Session = Depends(get_db),
):
    result = await run_rag_pipeline(document_id=document_id, question=question, limit=limit, db=db)
    return result
