"""SciFlow 的 FastAPI 应用入口与 HTTP 接口层。

作用：暴露文档 CRUD、PDF 摄取、关键词检索、语义召回、RAG 预览和问答接口，并协调各领域服务。
解决的问题：把知识入库和 Agent 问答能力封装成可调用 API；预览接口便于观察召回上下文，回答接口负责完整生成链路。
"""

from fastapi import FastAPI, HTTPException, Response, status, Query, Depends, UploadFile, File
from enum import Enum
from app.database import get_connection, get_db
from pydantic import BaseModel
from psycopg.rows import dict_row
from sqlalchemy.orm import Session
from app.models import Document, DocumentPage, DocumentChunk
from sqlalchemy import select
from pathlib import Path
from uuid import uuid4
from app.pdf_parser import extract_text_from_pdf, extract_pages_from_pdf
from app.text_chunker import split_text
from app.embedding_service import generate_embedding
from app.retrieval_service import retrieve_similar_chunks, expand_with_neighbors
from app.rag_service import build_context, build_rag_prompt
from app.llm_service import generate_answer
from app.rag_pipeline import run_rag_pipeline


app = FastAPI()

class DocumentStatus(str, Enum):
    pending = "pending"
    processing = "processing"
    completed = "completed"
    failed = "failed"

class DocumentType(BaseModel):
    id: str
    title: str
    status: DocumentStatus

class DocumentUpdate(BaseModel):
    title: str | None = None
    status: DocumentStatus | None = None

@app.get("/db-test")
def db_test():
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT 1")
            result = cursor.fetchone()
    return {"result": result[0]}
    
# 增
@app.post("/documents", status_code=status.HTTP_201_CREATED)
async def create_document(document: DocumentType, db: Session = Depends(get_db)):
    new_document = Document(
        id=document.id,
        title=document.title,
        status=document.status.value,
    )
    db.add(new_document)
    db.commit()
    db.refresh(new_document)
    return {
        "id": new_document.id,
        "title": new_document.title,
        "status": new_document.status,
    }
# 查
@app.get("/documents")
async def get_documents(document_status: DocumentStatus | None = None,
                        page: int = Query(default=1, ge=1),
                        page_size: int = Query(default=10, ge=1, le=100),
                        db: Session = Depends(get_db)
    ):
    offset = (page - 1) * page_size
    statement = select(Document)

    if document_status is not None:
        statement = statement.where(
            Document.status == document_status.value
        )
    statement = (
        statement
        .order_by(Document.id)
        .limit(page_size)
        .offset(offset)
    )

    documents = db.scalars(statement).all()

    return documents

@app.get("/documents/{document_id}/pages")
async def get_document_pages(
    document_id: str,
    db: Session = Depends(get_db),
):
    statement = (
        select(DocumentPage)
        .where(DocumentPage.document_id == document_id)
        .order_by(DocumentPage.page_number)
    )

    pages = db.scalars(statement).all()

    return pages

@app.get("/documents/{document_id}")
async def get_document(
    document_id: str,
    db: Session = Depends(get_db),
):
    document = db.get(Document, document_id)

    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )

    return document

# 改
@app.patch("/documents/{document_id}")
async def update_document(
    document_id: str,
    update_data: DocumentUpdate,
    db: Session = Depends(get_db),
):
    document = db.get(Document, document_id)

    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )

    if update_data.title is not None:
        document.title = update_data.title

    if update_data.status is not None:
        document.status = update_data.status.value

    db.commit()
    db.refresh(document)

    return document


# 删
@app.delete(
    "/documents/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_document(
    document_id: str,
    db: Session = Depends(get_db),
):
    document = db.get(Document, document_id)

    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )

    db.delete(document)
    db.commit()

    return Response(
        status_code=status.HTTP_204_NO_CONTENT
    )


# 上传
@app.post(
    "/documents/upload",
    status_code=status.HTTP_201_CREATED,
)
async def upload_document(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    if file.content_type != "application/pdf":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files are allowed",
        )

    upload_dir = (
        Path(__file__).resolve().parent.parent
        / "storage"
        / "uploads"
    )
    upload_dir.mkdir(parents=True, exist_ok=True)

    document_id = str(uuid4())
    stored_filename = f"{document_id}.pdf"
    file_path = upload_dir / stored_filename

    content = await file.read()
    file_path.write_bytes(content)

    extracted_text = extract_text_from_pdf(str(file_path))
    pages = extract_pages_from_pdf(str(file_path))
    document = Document(
        id=document_id,
        title=file.filename or stored_filename,
        status=DocumentStatus.pending.value,
        file_path=str(file_path),
    )

    document_pages = []
    document_chunks = []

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

        chunks = split_text(page_text)

        for chunk_index, chunk_text in enumerate(chunks):
            document_chunks.append(
                DocumentChunk(
                    document_id=document_id,
                    page_number=page_number,
                    chunk_index=chunk_index,
                    text=chunk_text,
                    embedding=generate_embedding(chunk_text),
                )
            )

    db.add(document)
    db.add_all(document_pages)
    db.add_all(document_chunks)
    db.commit()
    db.refresh(document)

    return {
        "document": document,
        "page_count": len(document_pages),
        "chunk_count": len(document_chunks),
        "text_length": len(extracted_text),
        "text_preview": extracted_text[:200]
    }


@app.get("/documents/{document_id}/chunks")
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


@app.get("/documents/{document_id}/search")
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


@app.get("/documents/{document_id}/semantic-search")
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


@app.get("/documents/{document_id}/rag-preview")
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


@app.get("/documents/{document_id}/rag-answer")
async def get_rag_answer(
    document_id: str,
    question: str,
    limit: int = Query(default=5, ge=1, le=20),
    db: Session = Depends(get_db),
):
    result = await run_rag_pipeline(document_id=document_id, question=question, limit=limit, db=db)
    return result
