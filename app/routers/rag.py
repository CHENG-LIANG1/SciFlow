import asyncio
from collections.abc import AsyncGenerator, Generator
from contextlib import suppress
import json
import logging

from fastapi import APIRouter, Depends, Header, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import Document
from app.rag_pipeline import (
    run_advanced_rag_pipeline,
    run_multi_document_rag_pipeline,
)
from app.schemas.rag import AskRequest, AskResponse, CitationParaphraseRequest, CitationParaphraseResponse, MultiAskRequest, RagSource
from app.document_ingestion import is_image_document
from app.llm_service import generate_answer


router = APIRouter(
    prefix="/documents",
    tags=["RAG"],
)

logger = logging.getLogger(__name__)


def get_request_api_key(
    x_model_api_key: str | None = Header(default=None, alias="X-Model-API-Key"),
    x_moonshot_api_key: str | None = Header(default=None, alias="X-Moonshot-API-Key"),
) -> str:
    api_key = (x_model_api_key or x_moonshot_api_key or "").strip()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="请先配置模型 API Key。",
        )
    return api_key


@router.post("/citations/paraphrase", response_model=CitationParaphraseResponse)
async def paraphrase_citation(
    request: CitationParaphraseRequest,
    api_key: str = Depends(get_request_api_key),
) -> CitationParaphraseResponse:
    prompt = f"""Paraphrase the quoted research passage below while preserving its exact meaning, scope, uncertainty, and factual claims.
Do not add facts, authors, dates, page numbers, or interpretation. Return only one polished paraphrase in the original language.

Source: {request.document_title or 'Untitled source'}, page {request.page_number}
Passage:
{request.text}
"""
    paraphrase = await generate_answer(
        prompt,
        api_key=api_key,
        provider_protocol=request.provider_protocol,
        provider_base_url=request.provider_base_url,
        model_name=request.model_name,
    )
    return CitationParaphraseResponse(paraphrase=paraphrase)


def get_db() -> Generator[Session, None, None]:
    """
    为每次请求创建一个数据库 Session。

    请求处理结束后，无论成功还是报错，
    finally 都会关闭数据库连接。
    """
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()


def get_ready_documents(
    db: Session,
    document_ids: list[str],
) -> list[Document]:
    unique_ids = list(dict.fromkeys(document_ids))
    documents = db.scalars(
        select(Document).where(Document.id.in_(unique_ids))
    ).all()
    documents_by_id = {document.id: document for document in documents}

    missing_ids = [document_id for document_id in unique_ids if document_id not in documents_by_id]
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Documents not found: {', '.join(missing_ids)}",
        )

    not_ready = [
        document.title
        for document in documents
        if document.status != "completed"
    ]
    if not_ready:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Documents are not ready: {', '.join(not_ready)}",
        )

    return [documents_by_id[document_id] for document_id in unique_ids]


def build_multi_answer_response(result: dict) -> AskResponse:
    return AskResponse(
        question=result["question"],
        answer=result["answer"],
        sources=[RagSource(**source) for source in result["sources"]],
    )


@router.post(
    "/ask-multiple",
    response_model=AskResponse,
    status_code=status.HTTP_200_OK,
)
async def ask_multiple_documents(
    request: MultiAskRequest,
    db: Session = Depends(get_db),
    api_key: str = Depends(get_request_api_key),
) -> AskResponse:
    documents = get_ready_documents(db, request.document_ids)
    result = await run_multi_document_rag_pipeline(
        db=db,
        document_titles={document.id: document.title for document in documents},
        image_pdf_paths=[document.file_path for document in documents if document.file_path and is_image_document(document.title)],
        question=request.question,
        api_key=api_key,
        persona=request.persona,
        provider_protocol=request.provider_protocol,
        provider_base_url=request.provider_base_url,
        model_name=request.model_name,
    )
    return build_multi_answer_response(result)


@router.post("/ask-multiple/stream")
async def stream_multiple_document_answer(
    request: MultiAskRequest,
    db: Session = Depends(get_db),
    api_key: str = Depends(get_request_api_key),
) -> StreamingResponse:
    documents = get_ready_documents(db, request.document_ids)
    document_titles = {document.id: document.title for document in documents}
    image_pdf_paths = [document.file_path for document in documents if document.file_path and is_image_document(document.title)]

    async def event_stream() -> AsyncGenerator[str, None]:
        queue: asyncio.Queue[dict | None] = asyncio.Queue()

        async def report_progress(stage: str, progress: int, message: str) -> None:
            await queue.put(
                {
                    "type": "progress",
                    "stage": stage,
                    "progress": progress,
                    "message": message,
                }
            )

        async def run_pipeline() -> None:
            try:
                result = await run_multi_document_rag_pipeline(
                    db=db,
                    document_titles=document_titles,
                    image_pdf_paths=image_pdf_paths,
                    question=request.question,
                    progress_callback=report_progress,
                    api_key=api_key,
                    persona=request.persona,
                    provider_protocol=request.provider_protocol,
                    provider_base_url=request.provider_base_url,
                    model_name=request.model_name,
                )
                response = build_multi_answer_response(result)
                await queue.put(
                    {
                        "type": "result",
                        "data": response.model_dump(),
                    }
                )
            except Exception as exc:
                logger.exception("Multi-document RAG streaming failed")
                response = getattr(exc, "response", None)
                error_status = getattr(exc, "status_code", None) or getattr(response, "status_code", None)
                error_message = (
                    "API Key 无效或已失效，请在设置中更新。"
                    if error_status in {401, 403}
                    else f"模型请求失败：{str(exc)[:180]}"
                )
                await queue.put(
                    {
                        "type": "error",
                        "message": error_message,
                    }
                )
            finally:
                await queue.put(None)

        task = asyncio.create_task(run_pipeline())

        try:
            yield json.dumps(
                {
                    "type": "progress",
                    "stage": "queued",
                    "progress": 4,
                    "message": "已收到问题，正在准备文档范围",
                },
                ensure_ascii=False,
            ) + "\n"

            while True:
                event = await queue.get()
                if event is None:
                    break
                yield json.dumps(event, ensure_ascii=False) + "\n"
        finally:
            if not task.done():
                task.cancel()
                with suppress(asyncio.CancelledError):
                    await task

    return StreamingResponse(
        event_stream(),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-cache"},
    )


@router.post(
    "/{document_id}/ask",
    response_model=AskResponse,
    status_code=status.HTTP_200_OK,
)
async def ask_document(
    document_id: str,
    request: AskRequest,
    db: Session = Depends(get_db),
    api_key: str = Depends(get_request_api_key),
) -> AskResponse:
    """
    针对指定文档执行高级 RAG 问答。
    """
    document = db.get(
        Document,
        document_id,
    )

    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )

    if document.status != "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Document is not ready for question answering. "
                f"Current status: {document.status}"
            ),
        )

    result = await run_advanced_rag_pipeline(
        db=db,
        document_id=document_id,
        question=request.question,
        per_query_limit=30,
        rerank_candidate_limit=30,
        parent_limit=5,
        api_key=api_key,
        persona=request.persona,
        provider_protocol=request.provider_protocol,
        provider_base_url=request.provider_base_url,
        model_name=request.model_name,
    )

    sources = [
        RagSource(
            page_number=source["page_number"],
            chunk_index=source["chunk_index"],
            child_index=source.get("child_index"),
        )
        for source in result["retrieved_sources"]
    ]

    return AskResponse(
        question=result["question"],
        answer=result["answer"],
        sources=sources,
    )
