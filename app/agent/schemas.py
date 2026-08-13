"""Structured contracts shared by SciFlow's first Agent tools."""

from enum import Enum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class StrictModel(BaseModel):
    """Reject unknown fields so tool calls fail predictably."""

    model_config = ConfigDict(extra="forbid")


class AgentToolErrorCode(str, Enum):
    invalid_arguments = "invalid_arguments"
    paper_not_found = "paper_not_found"
    paper_not_ready = "paper_not_ready"
    retrieval_failed = "retrieval_failed"


class AgentToolErrorDetail(StrictModel):
    code: AgentToolErrorCode
    message: str
    retryable: bool = False


class SearchPapersInput(StrictModel):
    query: str = Field(..., min_length=2, max_length=500)
    limit: int = Field(default=5, ge=1, le=10)


class PaperSummary(StrictModel):
    paper_id: str
    title: str
    summary: str | None = None


class SearchPapersResult(StrictModel):
    query: str
    papers: list[PaperSummary]


class RetrievePassagesInput(StrictModel):
    paper_id: str = Field(..., min_length=1, max_length=36)
    question: str = Field(..., min_length=2, max_length=2000)
    limit: int = Field(default=5, ge=1, le=10)


class PassageEvidence(StrictModel):
    paper_id: str
    document_title: str
    chunk_id: int
    child_chunk_id: int
    page_number: int = Field(..., ge=1)
    text: str
    matched_text: str
    similarity_score: float = Field(..., ge=-1, le=1)


class RetrievePassagesResult(StrictModel):
    paper_id: str
    question: str
    passages: list[PassageEvidence]


class VerifyCitationInput(StrictModel):
    paper_id: str = Field(..., min_length=1, max_length=36)
    claim: str = Field(..., min_length=2, max_length=2000)
    limit: int = Field(default=5, ge=1, le=10)


class CitationVerificationResult(StrictModel):
    paper_id: str
    claim: str
    status: Literal["supported", "uncertain", "not_supported"]
    reason: str
    evidence: list[PassageEvidence]
