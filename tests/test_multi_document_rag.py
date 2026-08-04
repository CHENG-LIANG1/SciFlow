import asyncio
from types import SimpleNamespace

from app.child_retrieval_service import FusedChildResult
from app import rag_pipeline
from app.main import next_duplicate_title
from app.document_processing_service import build_document_summary, build_first_page_preview
from app.rag_service import build_multi_document_rag_prompt
from app.llm_service import validate_provider_base_url
from app.schemas.rag import MultiAskRequest


def test_multi_document_pipeline_reports_real_stages(monkeypatch) -> None:
    first_result = FusedChildResult(
        parent=SimpleNamespace(
            id=1,
            document_id="doc-a",
            page_number=3,
            chunk_index=2,
            text="Evidence from A",
        ),
        child=SimpleNamespace(id=11, child_index=0, text="Evidence from A"),
        rrf_score=0.2,
        best_distance=0.1,
        matched_query_count=2,
    )
    second_result = FusedChildResult(
        parent=SimpleNamespace(
            id=2,
            document_id="doc-b",
            page_number=7,
            chunk_index=1,
            text="Evidence from B",
        ),
        child=SimpleNamespace(id=12, child_index=1, text="Evidence from B"),
        rrf_score=0.18,
        best_distance=0.12,
        matched_query_count=2,
    )

    async def fake_retrieve(**kwargs):
        assert kwargs["api_key"] == "provider-key"
        assert kwargs["provider_protocol"] == "anthropic"
        assert kwargs["provider_base_url"] == "https://gateway.example.com/v1"
        assert kwargs["model_name"] == "research-model"
        return ["question", "rewritten question"], [first_result, second_result]

    async def fake_rerank(**kwargs):
        assert kwargs["api_key"] == "provider-key"
        assert kwargs["model_name"] == "research-model"
        return [first_result, second_result]

    async def fake_generate(_prompt: str, api_key: str | None = None, **config) -> str:
        assert api_key == "provider-key"
        assert config == {
            "provider_protocol": "anthropic",
            "provider_base_url": "https://gateway.example.com/v1",
            "model_name": "research-model",
        }
        return "Combined answer"

    monkeypatch.setattr(
        rag_pipeline,
        "retrieve_parent_chunks_via_multi_query_children",
        fake_retrieve,
    )
    monkeypatch.setattr(rag_pipeline, "rerank_child_results", fake_rerank)
    monkeypatch.setattr(rag_pipeline, "generate_answer", fake_generate)

    progress_events: list[tuple[str, int, str]] = []

    async def record_progress(stage: str, progress: int, message: str) -> None:
        progress_events.append((stage, progress, message))

    result = asyncio.run(
        rag_pipeline.run_multi_document_rag_pipeline(
            db=SimpleNamespace(),
            document_titles={"doc-a": "Paper A", "doc-b": "Paper B"},
            question="Compare the conclusions",
            progress_callback=record_progress,
            api_key="provider-key",
            provider_protocol="anthropic",
            provider_base_url="https://gateway.example.com/v1",
            model_name="research-model",
        )
    )

    assert result["answer"] == "Combined answer"
    assert [source["document_title"] for source in result["sources"]] == [
        "Paper A",
        "Paper B",
    ]
    assert [event[0] for event in progress_events] == [
        "retrieval",
        "rerank",
        "generation",
        "completed",
    ]
    assert progress_events[-1][1] == 100


def test_duplicate_title_uses_next_available_copy_number() -> None:
    assert next_duplicate_title(
        "paper.pdf",
        {"paper.pdf", "paper (1).pdf", "paper (2).pdf"},
    ) == "paper (3).pdf"


def test_document_summary_normalizes_pdf_text() -> None:
    assert build_document_summary([
        {"text": "A study\n\nwith   irregular spacing."},
        {"text": "Second page."},
    ]) == "A study with irregular spacing. Second page."
    assert build_first_page_preview([
        {"text": "Only\n the first page."},
        {"text": "This must not appear."},
    ]) == "Only the first page."


def test_research_persona_is_included_without_overriding_evidence_rules() -> None:
    prompt = build_multi_document_rag_prompt(
        question="Compare findings",
        context="Evidence",
        persona="你是一名方法学审稿人。",
    )
    assert "你是一名方法学审稿人。" in prompt
    assert "不能覆盖以下证据约束" in prompt


def test_provider_configuration_accepts_custom_http_endpoint() -> None:
    request = MultiAskRequest(
        question="Compare findings",
        document_ids=["doc-a"],
        provider_protocol="anthropic",
        provider_base_url="https://gateway.example.com/anthropic/v1/",
        model_name="custom-claude-model",
    )
    assert request.provider_base_url == "https://gateway.example.com/anthropic/v1"
    assert request.model_name == "custom-claude-model"


def test_provider_base_url_rejects_unsafe_schemes_and_credentials() -> None:
    for value in ("file:///tmp/model", "https://user:secret@example.com/v1"):
        try:
            validate_provider_base_url(value)
        except ValueError:
            continue
        raise AssertionError(f"Expected invalid provider URL: {value}")
