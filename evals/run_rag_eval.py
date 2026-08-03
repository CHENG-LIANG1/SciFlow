"""SciFlow RAG 的离线评测入口。

作用：批量运行问题集，检查答案关键词、拒答、语言和页码引用，并计算检索 Hit@K 与 MRR 后保存报告。
解决的问题：把 Agent/RAG 的效果从主观体验变成可回归指标；Hit@K 衡量是否召回证据，MRR 同时衡量相关证据的排序位置。
"""

import argparse
import asyncio
import json
import re
import unicodedata
import sys
from pathlib import Path
from typing import Any

from datetime import datetime, timezone
from time import perf_counter
from sqlalchemy.orm import Session


PROJECT_ROOT = Path(__file__).resolve().parent.parent

REPORTS_DIR = PROJECT_ROOT / "evals" / "reports"


sys.path.insert(0, str(PROJECT_ROOT))

from app.database import SessionLocal
from app.rag_pipeline import run_rag_pipeline, run_advanced_rag_pipeline


CASES_PATH = PROJECT_ROOT / "evals" / "rag_cases.json"
DEFAULT_REFUSAL_TEXT = "根据当前资料无法回答"

def save_report(report: dict[str, Any]) -> Path:
    REPORTS_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    timestamp = datetime.now(
        timezone.utc
    ).strftime("%Y%m%dT%H%M%SZ")

    report_path = (
        REPORTS_DIR
        / f"rag_eval_{timestamp}.json"
    )

    with report_path.open(
        "w",
        encoding="utf-8",
    ) as file:
        json.dump(
            report,
            file,
            ensure_ascii=False,
            indent=2,
        )

    return report_path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run SciFlow RAG evaluation cases."
    )

    parser.add_argument(
        "--document-id",
        required=True,
        help="Document ID used for the RAG evaluation.",
    )

    parser.add_argument(
        "--limit",
        type=int,
        default=5,
        help="Number of chunks retrieved by vector search.",
    )

    parser.add_argument(
        "--pipeline",
        choices=["baseline", "advanced"],
        default="baseline",
        help="RAG pipeline used for evaluation.",
    )

    return parser.parse_args()


def load_cases() -> list[dict[str, Any]]:
    if not CASES_PATH.exists():
        raise FileNotFoundError(
            f"Evaluation cases file not found: {CASES_PATH}"
        )

    with CASES_PATH.open("r", encoding="utf-8") as file:
        cases = json.load(file)

    if not isinstance(cases, list):
        raise ValueError("rag_cases.json must contain a JSON array")

    return cases


def contains_any(
    text: str,
    keywords: list[str],
) -> bool:
    """
    判断文本中是否包含关键词列表中的任意一个。

    casefold() 类似更强的 lower()，
    用于忽略英文字母大小写差异。
    """
    normalized_text = text.casefold()

    return any(
        keyword.casefold() in normalized_text
        for keyword in keywords
    )


def extract_cited_pages(answer: str) -> set[int]:
    """
    支持识别：

    Page 12
    [Page 12, Chunk 4]
    第 12 页
    """
    pages: set[int] = set()

    english_matches = re.findall(
        r"\bPage\s+(\d+)\b",
        answer,
        flags=re.IGNORECASE,
    )

    chinese_matches = re.findall(
        r"第\s*(\d+)\s*页",
        answer,
    )

    for page in [
        *english_matches,
        *chinese_matches,
    ]:
        pages.add(int(page))

    return pages


def contains_chinese(text: str) -> bool:
    return bool(
        re.search(r"[\u4e00-\u9fff]", text)
    )


def normalize_match_text(text: str) -> str:
    """
    将答案和别名统一成更适合字符串匹配的形式。

    可以兼容：
    - 大小写差异
    - 全角/半角差异
    - Markdown 符号
    - 空格差异
    - 3,000 和 3000
    - 第 10 页和第10页
    """
    normalized = unicodedata.normalize("NFKC", text)
    normalized = normalized.casefold()

    # 统一数字中的千分位：3,000 -> 3000
    normalized = re.sub(
        r"(?<=\d),(?=\d{3}\b)",
        "",
        normalized,
    )

    # 去掉 Markdown 常见格式符号
    normalized = re.sub(r"[*_`#>~]", "", normalized)

    # 去掉空白和大部分标点，只保留中英文与数字
    normalized = re.sub(
        r"[^0-9a-z\u4e00-\u9fff]+",
        "",
        normalized,
    )

    return normalized


def evaluate_expected_facts(
    answer: str,
    expected_facts: list[dict[str, Any]],
    match_mode: str = "all",
) -> dict[str, Any]:
    """
    每个 expected fact 内部：
    - aliases 之间是 OR，只要命中一个即可

    不同 expected fact 之间：
    - match_mode == "all"：必须全部命中
    - match_mode == "any"：命中任意一个即可
    """
    normalized_answer = normalize_match_text(answer)

    fact_results: list[dict[str, Any]] = []

    for fact in expected_facts:
        aliases = fact.get("aliases", [])

        matched_alias = next(
            (
                alias
                for alias in aliases
                if normalize_match_text(alias)
                in normalized_answer
            ),
            None,
        )

        fact_results.append(
            {
                "id": fact.get("id"),
                "description": fact.get("description", ""),
                "matched": matched_alias is not None,
                "matched_alias": matched_alias,
                "aliases": aliases,
            }
        )

    if not fact_results:
        passed = True
    elif match_mode == "any":
        passed = any(
            result["matched"]
            for result in fact_results
        )
    else:
        passed = all(
            result["matched"]
            for result in fact_results
        )

    return {
        "passed": passed,
        "match_mode": match_mode,
        "fact_results": fact_results,
        "matched_count": sum(
            1
            for result in fact_results
            if result["matched"]
        ),
        "total_count": len(fact_results),
    }

def evaluate_answer(
    case: dict[str, Any],
    answer: str,
) -> tuple[bool, list[str], dict[str, Any]]:
    """
    返回：

    (
        是否通过,
        失败原因列表,
        事实匹配详情,
    )
    """
    failures: list[str] = []

    should_refuse = case.get(
        "should_refuse",
        False,
    )

    refusal_keywords = case.get(
        "expected_refusal_keywords",
        [DEFAULT_REFUSAL_TEXT],
    )

    # 1. 检查是否应该拒答
    if should_refuse:
        if not contains_any(
            answer,
            refusal_keywords,
        ):
            failures.append(
                "应该拒答，但没有出现预期拒答语"
            )
    else:
        if DEFAULT_REFUSAL_TEXT in answer:
            failures.append(
                "该问题可以回答，但模型错误拒答"
            )

    # 2. 检查预期事实（每个事实的 aliases 之间是 OR）
    expected_facts = case.get(
        "expected_facts",
        [],
    )

    fact_match_mode = case.get(
        "fact_match_mode",
        "all",
    )

    fact_evaluation = evaluate_expected_facts(
        answer=answer,
        expected_facts=expected_facts,
        match_mode=fact_match_mode,
    )

    if (
        not case.get("should_refuse", False)
        and not fact_evaluation["passed"]
    ):
        for fact_result in fact_evaluation[
            "fact_results"
        ]:
            if fact_result["matched"]:
                continue

            failures.append(
                (
                    f"事实未命中："
                    f"{fact_result['description']}；"
                    f"可接受表达："
                    f"{fact_result['aliases']}"
                )
            )

    # 3. 检查回答语言
    expected_language = case.get(
        "expected_answer_language"
    )

    if (
        expected_language == "zh"
        and not contains_chinese(answer)
    ):
        failures.append(
            "预期中文回答，但回答中没有中文"
        )

    # 4. 检查引用页码
    allowed_pages = set(
        case.get("allowed_pages", [])
    )

    min_citation_count = case.get(
        "min_citation_count",
        0,
    )

    cited_pages = extract_cited_pages(answer)

    if min_citation_count > 0:
        if len(cited_pages) < min_citation_count:
            failures.append(
                "引用页码数量不足："
                f"需要至少 {min_citation_count} 个，"
                f"实际为 {len(cited_pages)} 个"
            )

    # 只要求至少引用一个允许页码，
    # 不要求回答只能引用这些页。
    if allowed_pages:
        matched_pages = (
            cited_pages & allowed_pages
        )

        if not matched_pages:
            failures.append(
                "没有引用预期页面："
                f"{sorted(allowed_pages)}；"
                f"实际引用：{sorted(cited_pages)}"
            )

    return len(failures) == 0, failures, fact_evaluation

def evaluate_retrieval(
    case: dict[str, Any],
    retrieved_sources: list[dict[str, Any]],
) -> dict[str, Any]:
    expected_pages = set(
        case.get("expected_source_pages", [])
    )

    # 拒答题没有正确证据，不参与检索指标计算
    if not expected_pages:
        return {
            "evaluated": False,
            "hit_at_k": None,
            "first_relevant_rank": None,
            "reciprocal_rank": None,
        }

    first_relevant_rank: int | None = None

    for rank, source in enumerate(
        retrieved_sources,
        start=1,
    ):
        if source["page_number"] in expected_pages:
            first_relevant_rank = rank
            break

    hit_at_k = first_relevant_rank is not None

    reciprocal_rank = (
        1 / first_relevant_rank
        if first_relevant_rank is not None
        else 0.0
    )

    return {
        "evaluated": True,
        "hit_at_k": hit_at_k,
        "first_relevant_rank": first_relevant_rank,
        "reciprocal_rank": reciprocal_rank,
    }


async def execute_pipeline(
    pipeline: str,
    db: Session,
    document_id: str,
    question: str,
    limit: int,
) -> dict[str, Any]:
    if pipeline == "advanced":
        return await run_advanced_rag_pipeline(
            db=db,
            document_id=document_id,
            question=question,
            per_query_limit=30,
            rerank_candidate_limit=30,
            parent_limit=limit,
        )

    return await run_rag_pipeline(
        db=db,
        document_id=document_id,
        question=question,
        limit=limit,
    )



async def main() -> None:
    args = parse_args()
    cases = load_cases()

    passed_count = 0
    failed_count = 0
    retrieval_evaluated_count = 0
    retrieval_hit_count = 0
    reciprocal_rank_sum = 0.0

    started_at = datetime.now(timezone.utc)
    case_results: list[dict[str, Any]] = []
    print(f"Pipeline: {args.pipeline}")
    print(f"Document ID: {args.document_id}")
    print(f"Case count: {len(cases)}")
    print("=" * 80)

    with SessionLocal() as db:
        for index, case in enumerate(
            cases,
            start=1,
        ):
            case_id = case["id"]
            question = case["question"]

            case_started_at = perf_counter()
            print(
                f"\n[{index}/{len(cases)}] "
                f"{case_id}"
            )
            print(f"Question: {question}")
            print("-" * 80)

            try:
                result = await execute_pipeline(
                    pipeline=args.pipeline,
                    db=db,
                    document_id=args.document_id,
                    question=question,
                    limit=args.limit,
                )
            except Exception as error:

                case_results.append(
                    {
                        "id": case_id,
                        "question": question,
                        "status": "FAIL",
                        "failures": [
                            (
                                f"{type(error).__name__}: "
                                f"{error}"
                            )
                        ],
                        "duration_ms": round(
                            (
                                perf_counter()
                                - case_started_at
                            )
                            * 1000,
                            2,
                        ),
                        "retrieved_sources": [],
                        "context_sources": [],
                    }
                )
                failed_count += 1

                print(
                    f"[FAIL] {case_id}"
                )
                print(
                    f"Pipeline error: "
                    f"{type(error).__name__}: "
                    f"{error}"
                )
                print("=" * 80)
                continue

            answer = result["answer"]

            retrieval_metrics = evaluate_retrieval(
                case=case,
                retrieved_sources=result["retrieved_sources"],
            )

            if retrieval_metrics["evaluated"]:
                retrieval_evaluated_count += 1

                if retrieval_metrics["hit_at_k"]:
                    retrieval_hit_count += 1

                reciprocal_rank_sum += (
                    retrieval_metrics["reciprocal_rank"]
                )

            passed, failures, fact_evaluation = evaluate_answer(
                case=case,
                answer=answer,
            )

            if passed:
                passed_count += 1
                status = "PASS"
            else:
                failed_count += 1
                status = "FAIL"

            case_results.append(
                {
                    "id": case_id,
                    "question": question,
                    "answer": answer,
                    "status": status,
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
            print(f"Answer:\n{answer}")

            print(
                f"\nSource count: "
                f"{result['source_count']}, "
                f"Context chunk count: "
                f"{result['context_chunk_count']}"
            )

            print(f"\n[{status}] {case_id}")

            for failure in failures:
                print(f"  - {failure}")

            print("=" * 80)

    print("\nEvaluation summary")
    print("-" * 80)
    print(f"Passed: {passed_count}/{len(cases)}")
    print(f"Failed: {failed_count}/{len(cases)}")
    if retrieval_metrics["evaluated"]:
        print(
            "\nRetrieval: "
            f"Hit@{args.limit}="
            f"{retrieval_metrics['hit_at_k']}, "
            f"First relevant rank="
            f"{retrieval_metrics['first_relevant_rank']}, "
            f"RR="
            f"{retrieval_metrics['reciprocal_rank']:.4f}"
        )

    hit_at_k_score = (
        retrieval_hit_count
        / retrieval_evaluated_count
        if retrieval_evaluated_count
        else 0.0
    )

    mrr_score = (
        reciprocal_rank_sum
        / retrieval_evaluated_count
        if retrieval_evaluated_count
        else 0.0
    )

    print(
        f"Hit@{args.limit}: "
        f"{hit_at_k_score:.4f}"
    )
    print(f"MRR: {mrr_score:.4f}")
    finished_at = datetime.now(timezone.utc)

    report = {
        "document_id": args.document_id,
        "started_at": started_at.isoformat(),
        "finished_at": finished_at.isoformat(),
        "config": {
            "pipeline": args.pipeline,
            "retrieval_limit": args.limit,
            "neighbor_window": 1,
            "neighbor_seed_count": 2,
        },
        "summary": {
            "total": len(cases),
            "passed": passed_count,
            "failed": failed_count,
            "pass_rate": (
                passed_count / len(cases)
                if cases
                else 0
            ),
            "retrieval_evaluated": retrieval_evaluated_count,
            f"hit_at_{args.limit}": hit_at_k_score,
            "mrr": mrr_score,
        },
        "cases": case_results,
    }

    report_path = save_report(report)

    print(f"Report saved to: {report_path}")
    # 方便以后接入 CI：
    # 只要存在失败用例，进程退出码就是 1。
    if failed_count > 0:
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
