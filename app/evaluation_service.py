"""Reusable RAG evaluation runner and report storage helpers."""

from datetime import datetime, timezone
import json
from pathlib import Path
from time import perf_counter
from typing import Any

from sqlalchemy.orm import Session

from app.llm_service import generate_answer
from app.rag_pipeline import run_advanced_rag_pipeline, run_rag_pipeline
from evals.run_rag_eval import evaluate_answer, evaluate_retrieval


PROJECT_ROOT = Path(__file__).resolve().parent.parent
EVALS_DIR = PROJECT_ROOT / "evals"
CASES_PATH = EVALS_DIR / "rag_cases.json"
REPORTS_DIR = EVALS_DIR / "reports"


def load_builtin_cases() -> list[dict[str, Any]]:
    with CASES_PATH.open("r", encoding="utf-8") as file:
        cases = json.load(file)
    if not isinstance(cases, list):
        raise ValueError("rag_cases.json must contain a JSON array")
    return cases


def _safe_report_path(filename: str) -> Path:
    if (
        Path(filename).name != filename
        or not filename.startswith("rag_eval_")
        or not filename.endswith(".json")
    ):
        raise ValueError("Invalid evaluation report filename")
    return REPORTS_DIR / filename


def load_report(filename: str) -> dict[str, Any]:
    path = _safe_report_path(filename)
    if not path.is_file():
        raise FileNotFoundError(filename)
    with path.open("r", encoding="utf-8") as file:
        report = json.load(file)
    if not isinstance(report, dict):
        raise ValueError("Evaluation report must be a JSON object")
    return report


def list_reports() -> list[dict[str, Any]]:
    if not REPORTS_DIR.is_dir():
        return []

    reports: list[dict[str, Any]] = []
    for path in sorted(REPORTS_DIR.glob("rag_eval_*.json"), reverse=True):
        try:
            report = load_report(path.name)
        except (OSError, ValueError, json.JSONDecodeError):
            continue
        reports.append(
            {
                "filename": path.name,
                "finished_at": report.get("finished_at"),
                "document_id": report.get("document_id"),
                "config": report.get("config", {}),
                "summary": report.get("summary", {}),
            }
        )
    return reports


def save_report(report: dict[str, Any]) -> str:
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    filename = f"rag_eval_{timestamp}.json"
    path = _safe_report_path(filename)
    report["filename"] = filename
    with path.open("w", encoding="utf-8") as file:
        json.dump(report, file, ensure_ascii=False, indent=2)
    return filename


async def _execute_pipeline(
    *,
    db: Session,
    document_id: str,
    question: str,
    pipeline: str,
    retrieval_limit: int,
    api_key: str,
    provider_protocol: str,
    provider_base_url: str,
    model_name: str,
) -> dict[str, Any]:
    common = {
        "db": db,
        "document_id": document_id,
        "question": question,
        "api_key": api_key,
        "provider_protocol": provider_protocol,
        "provider_base_url": provider_base_url,
        "model_name": model_name,
    }
    if pipeline == "advanced":
        return await run_advanced_rag_pipeline(
            **common,
            per_query_limit=30,
            rerank_candidate_limit=30,
            parent_limit=retrieval_limit,
        )
    return await run_rag_pipeline(
        **common,
        limit=retrieval_limit,
    )


async def run_evaluation(
    *,
    db: Session,
    document_id: str,
    cases: list[dict[str, Any]],
    pipeline: str,
    retrieval_limit: int,
    api_key: str,
    provider_protocol: str,
    provider_base_url: str,
    model_name: str,
) -> dict[str, Any]:
    started_at = datetime.now(timezone.utc)
    passed_count = 0
    retrieval_evaluated_count = 0
    retrieval_hit_count = 0
    reciprocal_rank_sum = 0.0
    case_results: list[dict[str, Any]] = []

    for case in cases:
        case_started_at = perf_counter()
        try:
            result = await _execute_pipeline(
                db=db,
                document_id=document_id,
                question=case["question"],
                pipeline=pipeline,
                retrieval_limit=retrieval_limit,
                api_key=api_key,
                provider_protocol=provider_protocol,
                provider_base_url=provider_base_url,
                model_name=model_name,
            )
            retrieval_metrics = evaluate_retrieval(
                case=case,
                retrieved_sources=result["retrieved_sources"],
            )
            passed, failures, fact_evaluation = evaluate_answer(
                case=case,
                answer=result["answer"],
            )
            if retrieval_metrics["evaluated"]:
                retrieval_evaluated_count += 1
                retrieval_hit_count += int(retrieval_metrics["hit_at_k"])
                reciprocal_rank_sum += retrieval_metrics["reciprocal_rank"]
            passed_count += int(passed)
            case_results.append(
                {
                    "id": case["id"],
                    "question": case["question"],
                    "answer": result["answer"],
                    "status": "PASS" if passed else "FAIL",
                    "failures": failures,
                    "fact_evaluation": fact_evaluation,
                    "source_count": result["source_count"],
                    "context_chunk_count": result["context_chunk_count"],
                    "retrieved_sources": result["retrieved_sources"],
                    "context_sources": result["context_sources"],
                    "retrieval_metrics": retrieval_metrics,
                    "duration_ms": round(
                        (perf_counter() - case_started_at) * 1000,
                        2,
                    ),
                }
            )
        except Exception as error:
            case_results.append(
                {
                    "id": case["id"],
                    "question": case["question"],
                    "status": "FAIL",
                    "failures": [f"{type(error).__name__}: {error}"],
                    "retrieved_sources": [],
                    "context_sources": [],
                    "duration_ms": round(
                        (perf_counter() - case_started_at) * 1000,
                        2,
                    ),
                }
            )

    total = len(cases)
    finished_at = datetime.now(timezone.utc)
    report = {
        "document_id": document_id,
        "started_at": started_at.isoformat(),
        "finished_at": finished_at.isoformat(),
        "config": {
            "pipeline": pipeline,
            "retrieval_limit": retrieval_limit,
            "provider_protocol": provider_protocol,
            "provider_base_url": provider_base_url,
            "model_name": model_name,
        },
        "summary": {
            "total": total,
            "passed": passed_count,
            "failed": total - passed_count,
            "pass_rate": passed_count / total if total else 0.0,
            "retrieval_evaluated": retrieval_evaluated_count,
            f"hit_at_{retrieval_limit}": (
                retrieval_hit_count / retrieval_evaluated_count
                if retrieval_evaluated_count
                else 0.0
            ),
            "mrr": (
                reciprocal_rank_sum / retrieval_evaluated_count
                if retrieval_evaluated_count
                else 0.0
            ),
            "duration_ms": round(
                (finished_at - started_at).total_seconds() * 1000,
                2,
            ),
        },
        "cases": case_results,
    }
    save_report(report)
    return report


async def analyze_report(
    *,
    report: dict[str, Any],
    api_key: str,
    provider_protocol: str,
    provider_base_url: str,
    model_name: str,
) -> str:
    compact_cases = [
        {
            "id": case.get("id"),
            "question": case.get("question"),
            "status": case.get("status"),
            "failures": case.get("failures", []),
            "retrieval_metrics": case.get("retrieval_metrics"),
            "duration_ms": case.get("duration_ms"),
        }
        for case in report.get("cases", [])
    ]
    prompt = f"""你是 RAG 系统评测工程师。请分析下面的评测报告。

要求：
1. 区分检索失败、回答生成失败、引用失败和运行异常。
2. 找出最重要的 3 个问题，并引用具体 case id 作为证据。
3. 给出按优先级排序的改进建议，每条说明预期影响和验证指标。
4. 不要虚构报告中不存在的数据。
5. 使用简洁中文 Markdown。

汇总：
{json.dumps(report.get('summary', {}), ensure_ascii=False)}

配置：
{json.dumps(report.get('config', {}), ensure_ascii=False)}

逐题结果：
{json.dumps(compact_cases, ensure_ascii=False)}
"""
    return await generate_answer(
        prompt,
        api_key=api_key,
        provider_protocol=provider_protocol,
        provider_base_url=provider_base_url,
        model_name=model_name,
    )
