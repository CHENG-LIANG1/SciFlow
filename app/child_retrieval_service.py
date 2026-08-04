"""Parent-child retrieval and multi-query rank fusion.

Child chunks provide precise embedding matches, while their parent chunks retain
enough surrounding text for answer generation. Multi-query results are fused
with Reciprocal Rank Fusion (RRF) before the optional LLM reranking stage.
"""

import re
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.embedding_service import generate_embedding
from app.models import DocumentChunk, DocumentChunkChild
from app.query_rewrite_service import rewrite_search_queries


def retrieve_similar_child_chunks(
    db: Session,
    document_id: str | None,
    question: str,
    limit: int = 10,
    document_ids: list[str] | None = None,
) -> list[
    tuple[
        DocumentChunkChild,
        DocumentChunk,
        float,
    ]
]:
    """
    使用 Child Chunk 的小粒度向量进行检索，
    同时返回其所属的 Parent Chunk。

    Results are ordered by ascending cosine distance (smaller is better).
    """
    selected_document_ids = document_ids

    if selected_document_ids is None:
        if document_id is None:
            raise ValueError("document_id or document_ids is required")
        selected_document_ids = [document_id]

    if not selected_document_ids:
        return []

    question_embedding = generate_embedding(question)

    distance = (
        DocumentChunkChild.embedding
        .cosine_distance(question_embedding)
        .label("distance")
    )

    statement = (
        select(
            DocumentChunkChild,
            DocumentChunk,
            distance,
        )
        .join(
            DocumentChunk,
            DocumentChunk.id
            == DocumentChunkChild.parent_chunk_id,
        )
        .where(
            DocumentChunk.document_id.in_(selected_document_ids),
            DocumentChunkChild.embedding.is_not(None),
        )
        .order_by(distance)
        .limit(limit)
    )

    rows = db.execute(statement).all()

    return [
        (
            child,
            parent,
            float(distance_value),
        )
        for child, parent, distance_value in rows
    ]


def normalize_content_key(text: str) -> str:
    """
    用于识别因 Parent overlap 产生的重复 Child。

    Whitespace and case differences are ignored so overlapping parent windows
    do not introduce the same child evidence more than once.
    """
    return re.sub(
        r"\s+",
        " ",
        text,
    ).strip().casefold()


def retrieve_parent_chunks_via_children(
    db: Session,
    document_id: str,
    question: str,
    child_candidate_limit: int = 30,
    parent_limit: int = 5,
) -> list[
    tuple[
        DocumentChunk,
        DocumentChunkChild,
        float,
    ]
]:
    """
    先检索小粒度 Child，再返回所属 Parent 作为上下文。

    同时去除：
    1. 内容完全相同的 Child
    2. 重复的 Parent
    """
    child_rows = retrieve_similar_child_chunks(
        db=db,
        document_id=document_id,
        question=question,
        limit=child_candidate_limit,
    )

    results: list[
        tuple[
            DocumentChunk,
            DocumentChunkChild,
            float,
        ]
    ] = []

    seen_child_texts: set[str] = set()
    seen_parent_ids: set[int] = set()

    for child, parent, distance in child_rows:
        content_key = normalize_content_key(
            child.text
        )

        if content_key in seen_child_texts:
            continue

        seen_child_texts.add(content_key)

        if parent.id in seen_parent_ids:
            continue

        seen_parent_ids.add(parent.id)

        results.append(
            (
                parent,
                child,
                distance,
            )
        )

        if len(results) >= parent_limit:
            break

    return results


@dataclass
class FusedChildResult:
    """A child candidate enriched with its parent and fusion metadata."""

    parent: DocumentChunk
    child: DocumentChunkChild
    rrf_score: float
    best_distance: float
    matched_query_count: int

async def retrieve_parent_chunks_via_multi_query_children(
    db: Session,
    document_id: str | None,
    question: str,
    per_query_limit: int = 30,
    parent_limit: int = 30,
    rrf_k: int = 60,
    rrf_candidate_limit: int = 10,
    evidence_query_limit: int = 20,
    document_ids: list[str] | None = None,
    api_key: str | None = None,
    provider_protocol: str = "openai",
    provider_base_url: str | None = None,
    model_name: str | None = None,
) -> tuple[list[str], list[FusedChildResult]]:
    """
    检索并构建供 Reranker 使用的候选池。

    候选池由两部分组成：

    1. RRF 全局排名靠前的候选
       保留被多条查询共同认可的证据。

    2. Evidence-oriented Query 的靠前候选
       保留只被证据导向查询召回的精确证据。

    rewrite_search_queries() 的返回顺序是：

    0. 原始问题
    1. 忠实英文翻译
    2. 学术术语查询
    3. 证据导向查询

    因此 queries[-1] 是证据导向查询。

    The returned candidates are unique by both normalized child text and parent
    ID, preventing repeated context from consuming the final prompt budget.
    """
    queries = await rewrite_search_queries(
        question,
        api_key=api_key,
        provider_protocol=provider_protocol,
        provider_base_url=provider_base_url,
        model_name=model_name,
    )

    accumulator: dict[str, dict] = {}

    # 保存每条查询召回的内容 key，顺序就是局部排名
    per_query_content_keys: list[list[str]] = []

    for query in queries:
        rows = retrieve_similar_child_chunks(
            db=db,
            document_id=document_id,
            question=query,
            limit=per_query_limit,
            document_ids=document_ids,
        )

        seen_content_keys: set[str] = set()
        current_query_keys: list[str] = []

        for rank, (child, parent, distance) in enumerate(
            rows,
            start=1,
        ):
            content_key = normalize_content_key(
                child.text
            )

            # 同一条查询内部去除 overlap 产生的重复文本
            if content_key in seen_content_keys:
                continue

            seen_content_keys.add(content_key)
            current_query_keys.append(content_key)

            # RRF combines ranks without requiring distances from different
            # rewritten queries to share the same numeric scale.
            score = 1 / (rrf_k + rank)

            if content_key not in accumulator:
                accumulator[content_key] = {
                    "parent": parent,
                    "child": child,
                    "rrf_score": score,
                    "best_distance": float(distance),
                    "matched_query_count": 1,
                }
                continue

            item = accumulator[content_key]

            item["rrf_score"] += score
            item["matched_query_count"] += 1

            if float(distance) < item["best_distance"]:
                item["best_distance"] = float(
                    distance
                )
                item["parent"] = parent
                item["child"] = child

        per_query_content_keys.append(
            current_query_keys
        )

    fused_results_by_key = {
        content_key: FusedChildResult(
            parent=item["parent"],
            child=item["child"],
            rrf_score=item["rrf_score"],
            best_distance=item["best_distance"],
            matched_query_count=(
                item["matched_query_count"]
            ),
        )
        for content_key, item in accumulator.items()
    }

    fused_results = list(
        fused_results_by_key.values()
    )

    fused_results.sort(
        key=lambda item: (
            -item.rrf_score,
            item.best_distance,
        )
    )

    candidate_content_keys: list[str] = []

    # 第一部分：保留全局 RRF Top-N
    for result in fused_results[
        :rrf_candidate_limit
    ]:
        candidate_content_keys.append(
            normalize_content_key(
                result.child.text
            )
        )

    # 第二部分：保留证据导向查询的 Top-N
    if per_query_content_keys:
        evidence_query_keys = (
            per_query_content_keys[-1]
        )

        candidate_content_keys.extend(
            evidence_query_keys[
                :evidence_query_limit
            ]
        )

    final_results: list[FusedChildResult] = []

    seen_content_keys: set[str] = set()
    seen_parent_ids: set[int] = set()

    for content_key in candidate_content_keys:
        if content_key in seen_content_keys:
            continue

        seen_content_keys.add(content_key)

        result = fused_results_by_key.get(
            content_key
        )

        if result is None:
            continue

        # 最终上下文以 Parent 为单位去重
        if result.parent.id in seen_parent_ids:
            continue

        seen_parent_ids.add(result.parent.id)
        final_results.append(result)

        if len(final_results) >= parent_limit:
            break

    return queries, final_results
