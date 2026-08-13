from types import SimpleNamespace

import pytest

from app.agent import tools as agent_tools
from app.agent.schemas import AgentToolErrorCode, PassageEvidence, RetrievePassagesResult


class ScalarResult:
    def __init__(self, values: list[object]) -> None:
        self.values = values

    def all(self) -> list[object]:
        return self.values


class FakeSession:
    def __init__(
        self,
        *,
        documents: list[object] | None = None,
        paper: object | None = None,
    ) -> None:
        self.documents = documents or []
        self.paper = paper

    def scalars(self, _statement: object) -> ScalarResult:
        return ScalarResult(self.documents)

    def get(self, _model: object, _paper_id: str) -> object | None:
        return self.paper


def completed_paper(**overrides: object) -> SimpleNamespace:
    values = {
        "id": "paper-1",
        "title": "GraphRAG Study",
        "summary": "A comparison of graph and vector retrieval.",
        "first_page_preview": "Fallback preview",
        "status": "completed",
    }
    values.update(overrides)
    return SimpleNamespace(**values)


def passage(**overrides: object) -> PassageEvidence:
    values = {
        "paper_id": "paper-1",
        "document_title": "GraphRAG Study",
        "chunk_id": 8,
        "child_chunk_id": 21,
        "page_number": 3,
        "text": "GraphRAG improves multi-hop retrieval over baseline RAG.",
        "matched_text": "improves multi-hop retrieval",
        "similarity_score": 0.88,
    }
    values.update(overrides)
    return PassageEvidence(**values)


def test_search_papers_returns_structured_local_results() -> None:
    db = FakeSession(documents=[completed_paper()])

    result = agent_tools.search_papers(db, "GraphRAG", limit=3)

    assert result.query == "GraphRAG"
    assert result.papers[0].paper_id == "paper-1"
    assert result.papers[0].title == "GraphRAG Study"


def test_invalid_tool_arguments_use_a_serializable_error() -> None:
    with pytest.raises(agent_tools.AgentToolError) as error:
        agent_tools.search_papers(FakeSession(), "x", limit=50)

    assert error.value.detail.code == AgentToolErrorCode.invalid_arguments
    assert error.value.detail.retryable is False


def test_retrieve_passages_requires_an_indexed_paper() -> None:
    with pytest.raises(agent_tools.AgentToolError) as missing:
        agent_tools.retrieve_passages(FakeSession(), "missing", "question")
    assert missing.value.detail.code == AgentToolErrorCode.paper_not_found

    processing = completed_paper(status="processing")
    with pytest.raises(agent_tools.AgentToolError) as not_ready:
        agent_tools.retrieve_passages(
            FakeSession(paper=processing),
            "paper-1",
            "question",
        )
    assert not_ready.value.detail.code == AgentToolErrorCode.paper_not_ready


def test_retrieve_passages_maps_parent_and_child_evidence(monkeypatch) -> None:
    parent = SimpleNamespace(
        id=8,
        page_number=3,
        text="Full parent passage",
    )
    child = SimpleNamespace(id=21, text="Precise child match")

    monkeypatch.setattr(
        agent_tools,
        "retrieve_parent_chunks_via_children",
        lambda **_kwargs: [(parent, child, 0.12)],
    )

    result = agent_tools.retrieve_passages(
        FakeSession(paper=completed_paper()),
        "paper-1",
        "What improves retrieval?",
    )

    assert result.passages[0].chunk_id == 8
    assert result.passages[0].child_chunk_id == 21
    assert result.passages[0].page_number == 3
    assert result.passages[0].similarity_score == pytest.approx(0.88)


def test_verify_citation_only_marks_explicit_text_as_supported(monkeypatch) -> None:
    monkeypatch.setattr(
        agent_tools,
        "retrieve_passages",
        lambda **kwargs: RetrievePassagesResult(
            paper_id=kwargs["paper_id"],
            question=kwargs["question"],
            passages=[passage()],
        ),
    )

    supported = agent_tools.verify_citation(
        FakeSession(),
        "paper-1",
        "GraphRAG improves multi-hop retrieval over baseline RAG",
    )
    uncertain = agent_tools.verify_citation(
        FakeSession(),
        "paper-1",
        "GraphRAG always eliminates hallucinations",
    )

    assert supported.status == "supported"
    assert len(supported.evidence) == 1
    assert uncertain.status == "uncertain"


def test_verify_citation_reports_no_candidate_evidence(monkeypatch) -> None:
    monkeypatch.setattr(
        agent_tools,
        "retrieve_passages",
        lambda **kwargs: RetrievePassagesResult(
            paper_id=kwargs["paper_id"],
            question=kwargs["question"],
            passages=[],
        ),
    )

    result = agent_tools.verify_citation(
        FakeSession(),
        "paper-1",
        "An unsupported claim",
    )

    assert result.status == "not_supported"
    assert result.evidence == []
