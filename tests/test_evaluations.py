import asyncio
import json
from types import SimpleNamespace

import pytest

from app import evaluation_service


def test_builtin_cases_are_loaded_from_configured_path(
    tmp_path,
    monkeypatch,
) -> None:
    cases_path = tmp_path / "rag_cases.json"
    cases_path.write_text(
        json.dumps([{"id": "case-1", "question": "Question?"}]),
        encoding="utf-8",
    )
    monkeypatch.setattr(evaluation_service, "CASES_PATH", cases_path)

    assert evaluation_service.load_builtin_cases() == [
        {"id": "case-1", "question": "Question?"}
    ]


def test_report_paths_cannot_escape_reports_directory() -> None:
    with pytest.raises(ValueError, match="Invalid"):
        evaluation_service.load_report("../rag_eval_secret.json")


def test_evaluation_run_calculates_summary_and_saves_report(
    tmp_path,
    monkeypatch,
) -> None:
    async def fake_pipeline(**_kwargs):
        return {
            "answer": "证据见第 2 页。",
            "source_count": 1,
            "context_chunk_count": 1,
            "retrieved_sources": [{"page_number": 2}],
            "context_sources": [{"page_number": 2}],
        }

    monkeypatch.setattr(
        evaluation_service,
        "_execute_pipeline",
        fake_pipeline,
    )
    monkeypatch.setattr(
        evaluation_service,
        "REPORTS_DIR",
        tmp_path,
    )

    report = asyncio.run(
        evaluation_service.run_evaluation(
            db=SimpleNamespace(),
            document_id="doc-a",
            cases=[
                {
                    "id": "case-1",
                    "question": "Where is the evidence?",
                    "expected_source_pages": [2],
                    "allowed_pages": [2],
                    "min_citation_count": 1,
                }
            ],
            pipeline="advanced",
            retrieval_limit=5,
            api_key="test-key",
            provider_protocol="openai",
            provider_base_url="https://example.com/v1",
            model_name="test-model",
        )
    )

    assert report["summary"]["pass_rate"] == 1.0
    assert report["summary"]["hit_at_5"] == 1.0
    assert report["summary"]["mrr"] == 1.0
    assert report["cases"][0]["status"] == "PASS"
    assert (tmp_path / report["filename"]).is_file()
