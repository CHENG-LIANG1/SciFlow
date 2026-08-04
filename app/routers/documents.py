"""Document lifecycle, retrieval, and single-document RAG routes."""

from hashlib import sha256
import os
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.document_ingestion import is_supported_upload, normalize_upload_to_pdf
from app.document_processing_service import process_document
from app.enums import DocumentStatus
from app.models import Document, DocumentPage
from app.schemas.documents import DocumentCreate, DocumentUpdate

router = APIRouter(tags=["documents"])


def configured_max_upload_mb() -> int:
    raw_value = os.getenv("SCIFLOW_MAX_UPLOAD_MB", "100")
    try:
        value = int(raw_value)
    except ValueError:
        return 100
    return max(1, value)


MAX_UPLOAD_MB = configured_max_upload_mb()
MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024


async def read_upload_with_limit(
    file: UploadFile,
    max_bytes: int = MAX_UPLOAD_BYTES,
) -> bytes:
    if file.size is not None and file.size > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"文件不能超过 {MAX_UPLOAD_MB} MB",
        )

    content = await file.read(max_bytes + 1)
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"文件不能超过 {MAX_UPLOAD_MB} MB",
        )
    return content

def next_duplicate_title(filename: str, existing_titles: set[str]) -> str:
    path = Path(filename)
    suffix = path.suffix or ".pdf"
    stem = path.stem or "document"
    copy_number = 1

    while True:
        candidate = f"{stem} ({copy_number}){suffix}"
        if candidate not in existing_titles:
            return candidate
        copy_number += 1


@router.post("/documents", status_code=status.HTTP_201_CREATED)
async def create_document(document: DocumentCreate, db: Session = Depends(get_db)):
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
@router.get("/documents")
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
        .order_by(Document.pinned.desc(), Document.created_at.desc(), Document.id)
        .limit(page_size)
        .offset(offset)
    )

    documents = db.scalars(statement).all()

    return documents


@router.delete(
    "/documents",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_all_documents(db: Session = Depends(get_db)):
    documents = db.scalars(select(Document)).all()
    upload_dir = (
        Path(__file__).resolve().parent.parent
        / "storage"
        / "uploads"
    ).resolve()
    stored_files: set[Path] = set()

    for document in documents:
        if document.file_path:
            stored_file = Path(document.file_path).resolve()
            if stored_file.is_relative_to(upload_dir):
                stored_files.add(stored_file)
        db.delete(document)

    db.commit()

    for stored_file in stored_files:
        stored_file.unlink(missing_ok=True)

    return Response(status_code=status.HTTP_204_NO_CONTENT)

@router.get("/documents/{document_id}/pages")
async def get_document_pages(
    document_id: str,
    page_number: int | None = Query(default=None, ge=1),
    db: Session = Depends(get_db),
):
    statement = (
        select(DocumentPage)
        .where(DocumentPage.document_id == document_id)
        .order_by(DocumentPage.page_number)
    )
    if page_number is not None:
        statement = statement.where(DocumentPage.page_number == page_number)

    pages = db.scalars(statement).all()

    return pages

@router.get("/documents/{document_id}")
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


@router.get("/documents/{document_id}/file", response_class=FileResponse)
async def preview_document_file(
    document_id: str,
    db: Session = Depends(get_db),
):
    document = db.get(Document, document_id)

    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )

    if not document.file_path:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Original PDF is not available",
        )

    upload_dir = (
        Path(__file__).resolve().parent.parent
        / "storage"
        / "uploads"
    ).resolve()
    stored_file = Path(document.file_path).resolve()

    if (
        not stored_file.is_relative_to(upload_dir)
        or not stored_file.is_file()
        or stored_file.suffix.lower() != ".pdf"
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Original PDF is not available",
        )

    return FileResponse(
        path=stored_file,
        media_type="application/pdf",
        filename=f"{Path(document.title).stem}.pdf",
        content_disposition_type="inline",
        headers={"Cache-Control": "private, max-age=300"},
    )

# 改
@router.patch("/documents/{document_id}")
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

    if update_data.pinned is not None:
        document.pinned = update_data.pinned

    db.commit()
    db.refresh(document)

    return document


# 删
@router.delete(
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

    file_path = document.file_path

    db.delete(document)
    db.commit()

    if file_path:
        upload_dir = (
            Path(__file__).resolve().parent.parent
            / "storage"
            / "uploads"
        ).resolve()
        stored_file = Path(file_path).resolve()

        if stored_file.is_relative_to(upload_dir):
            stored_file.unlink(missing_ok=True)

    return Response(
        status_code=status.HTTP_204_NO_CONTENT
    )


# 上传
@router.post(
    "/documents/upload",
    status_code=status.HTTP_202_ACCEPTED,
)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    allow_duplicate: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    original_title = file.filename or "document.pdf"
    if not is_supported_upload(original_title, file.content_type):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="支持 PDF、PNG/JPG/WebP、TXT/Markdown、CSV 和 JSON 文件",
        )

    content = await read_upload_with_limit(file)
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="文件内容为空")
    try:
        normalized_pdf = normalize_upload_to_pdf(content, original_title, file.content_type)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    content_hash = sha256(content).hexdigest()
    existing_titles = set(db.scalars(select(Document.title)).all())
    duplicate_documents = db.scalars(
        select(Document)
        .where(Document.content_hash == content_hash)
        .order_by(Document.id)
    ).all()
    duplicate_title = next_duplicate_title(
        original_title,
        existing_titles,
    )

    if duplicate_documents and not allow_duplicate:
        duplicate = duplicate_documents[0]
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "duplicate_document",
                "message": "This file has already been uploaded",
                "existing_document": {
                    "id": duplicate.id,
                    "title": duplicate.title,
                    "status": duplicate.status,
                },
                "suggested_title": duplicate_title,
            },
        )

    upload_dir = (
        Path(__file__).resolve().parent.parent
        / "storage"
        / "uploads"
    )
    upload_dir.mkdir(
        parents=True,
        exist_ok=True,
    )

    document_id = str(uuid4())
    stored_filename = f"{document_id}.pdf"
    file_path = upload_dir / stored_filename

    file_path.write_bytes(normalized_pdf)

    document = Document(
        id=document_id,
        title=duplicate_title if duplicate_documents else original_title,
        status=DocumentStatus.processing.value,
        file_path=str(file_path),
        content_hash=content_hash,
        processing_progress=5,
        processing_message="文件已上传，等待解析",
    )

    db.add(document)
    db.commit()
    db.refresh(document)

    background_tasks.add_task(
        process_document,
        document_id,
        str(file_path),
    )

    return {
        "message": "Document uploaded and processing started",
        "document": {
            "id": document.id,
            "title": document.title,
            "status": document.status,
            "file_path": document.file_path,
            "content_hash": document.content_hash,
            "pinned": document.pinned,
            "processing_progress": document.processing_progress,
            "processing_message": document.processing_message,
            "processing_error": document.processing_error,
            "page_count": document.page_count,
            "chunk_count": document.chunk_count,
        },
    }
