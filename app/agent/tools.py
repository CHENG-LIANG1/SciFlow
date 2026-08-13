"""Structured tools for an Agent operating on SciFlow's local paper library."""

import re
import unicodedata
from typing import TypeVar

from pydantic import BaseModel, ValidationError
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.agent.schemas import (
    AgentToolErrorCode,
    AgentToolErrorDetail,
    CitationVerificationResult,
    PaperSummary,
    PassageEvidence,
    RetrievePassagesInput,
    RetrievePassagesResult,
    SearchPapersInput,
    SearchPapersResult,
    VerifyCitationInput,
)
from app.child_retrieval_service import retrieve_parent_chunks_via_children
from app.enums import DocumentStatus
from app.models import Document

InputModel = TypeVar("InputModel", bound=BaseModel)


class AgentToolError(Exception):
    """A serializable error that a future Agent loop can return to the model."""

    def __init__(self, detail: AgentToolErrorDetail) -> None:
        super().__init__(detail.message)
        self.detail = detail


def _validate_input(
    model_type: type[InputModel],
    **values: object,
) -> InputModel:
    try:
        return model_type.model_validate(values)
    except ValidationError as exc:
        raise AgentToolError(
            AgentToolErrorDetail(
                code=AgentToolErrorCode.invalid_arguments,
                message=str(exc),
            )
        ) from exc


def _get_ready_paper(db: Session, paper_id: str) -> Document:
    document = db.get(Document, paper_id)

    if document is None:
        raise AgentToolError(
            AgentToolErrorDetail(
                code=AgentToolErrorCode.paper_not_found,
                message=f"Paper does not exist: {paper_id}",
            )
        )

    if document.status != DocumentStatus.completed.value:
        raise AgentToolError(
            AgentToolErrorDetail(
                code=AgentToolErrorCode.paper_not_ready,
                message=f"Paper is not indexed yet: {paper_id}",
            )
        )

    return document


def search_papers(
    db: Session,
    query: str,
    limit: int = 5,
) -> SearchPapersResult:
    """Search titles and summaries of locally indexed papers."""
    tool_input = _validate_input(
        SearchPapersInput,
        query=query,
        limit=limit,
    )

    statement = (
        select(Document)
        .where(
            Document.status == DocumentStatus.completed.value,
            or_(
                Document.title.icontains(tool_input.query, autoescape=True),
                Document.summary.icontains(tool_input.query, autoescape=True),
            ),
        )
        .order_by(Document.pinned.desc(), Document.created_at.desc())
        .limit(tool_input.limit)
    )
    documents = db.scalars(statement).all()

    return SearchPapersResult(
        query=tool_input.query,
        papers=[
            PaperSummary(
                paper_id=document.id,
                title=document.title,
                summary=document.summary or document.first_page_preview,
            )
            for document in documents
        ],
    )


def retrieve_passages(
    db: Session,
    paper_id: str,
    question: str,
    limit: int = 5,
) -> RetrievePassagesResult:
    """Retrieve citation-ready parent passages via precise child matches."""
    tool_input = _validate_input(
        RetrievePassagesInput,
        paper_id=paper_id,
        question=question,
        limit=limit,
    )
    document = _get_ready_paper(db, tool_input.paper_id)

    try:
        rows = retrieve_parent_chunks_via_children(
            db=db,
            document_id=tool_input.paper_id,
            question=tool_input.question,
            parent_limit=tool_input.limit,
        )
    except AgentToolError:
        raise
    except Exception as exc:
        raise AgentToolError(
            AgentToolErrorDetail(
                code=AgentToolErrorCode.retrieval_failed,
                message="Failed to retrieve passages from the paper",
                retryable=True,
            )
        ) from exc

    passages = [
        PassageEvidence(
            paper_id=tool_input.paper_id,
            document_title=document.title,
            chunk_id=parent.id,
            child_chunk_id=child.id,
            page_number=parent.page_number,
            text=parent.text,
            matched_text=child.text,
            similarity_score=max(-1.0, min(1.0, 1.0 - float(distance))),
        )
        for parent, child, distance in rows
    ]

    return RetrievePassagesResult(
        paper_id=tool_input.paper_id,
        question=tool_input.question,
        passages=passages,
    )


def _normalize_text(value: str) -> str:
    normalized = unicodedata.normalize("NFKC", value).casefold()
    normalized = re.sub(r"[^\w]+", " ", normalized)
    return re.sub(r"\s+", " ", normalized).strip()


def verify_citation(
    db: Session,
    paper_id: str,
    claim: str,
    limit: int = 5,
) -> CitationVerificationResult:
    """Find evidence for a claim without overstating semantic entailment.

    Literal normalized inclusion is marked as supported. Vector retrieval alone
    only identifies candidate evidence, so it remains uncertain until an Agent
    or human evaluates whether the passage actually entails the claim.
    """
    tool_input = _validate_input(
        VerifyCitationInput,
        paper_id=paper_id,
        claim=claim,
        limit=limit,
    )
    retrieval = retrieve_passages(
        db=db,
        paper_id=tool_input.paper_id,
        question=tool_input.claim,
        limit=tool_input.limit,
    )

    normalized_claim = _normalize_text(tool_input.claim)
    exact_evidence = [
        passage
        for passage in retrieval.passages
        if normalized_claim
        and (
            normalized_claim in _normalize_text(passage.text)
            or normalized_claim in _normalize_text(passage.matched_text)
        )
    ]

    if exact_evidence:
        return CitationVerificationResult(
            paper_id=tool_input.paper_id,
            claim=tool_input.claim,
            status="supported",
            reason="The normalized claim appears explicitly in the paper text.",
            evidence=exact_evidence,
        )

    if retrieval.passages:
        return CitationVerificationResult(
            paper_id=tool_input.paper_id,
            claim=tool_input.claim,
            status="uncertain",
            reason=(
                "Semantically related passages were found, but retrieval "
                "similarity alone does not prove that they support the claim."
            ),
            evidence=retrieval.passages,
        )

    return CitationVerificationResult(
        paper_id=tool_input.paper_id,
        claim=tool_input.claim,
        status="not_supported",
        reason="No candidate evidence was found in the indexed paper.",
        evidence=[],
    )
