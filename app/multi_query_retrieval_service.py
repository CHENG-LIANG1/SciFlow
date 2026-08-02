"""多查询召回与 RRF 排名融合服务。

作用：分别执行原问题及改写查询的向量检索，再用 Reciprocal Rank Fusion（RRF）合并并重新排序结果。
解决的问题：多种表达扩大召回面，RRF 让多次高排名的 Chunk 获得更高分，降低单次向量距离波动对 Agent 取证的影响。
"""

from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.models import DocumentChunk
from app.query_rewrite_service import rewrite_search_queries
from app.retrieval_service import retrieve_similar_chunks


@dataclass
class FusedRetrievalResult:
    chunk: DocumentChunk
    rrf_score: float
    best_distance: float
    matched_query_count: int


async def retrieve_chunks_with_rrf(
    db: Session,
    document_id: str,
    question: str,
    per_query_limit: int = 10,
    final_limit: int = 10,
    rrf_k: int = 60,
) -> tuple[list[str], list[FusedRetrievalResult]]:
    """
    执行多路召回和排序融合。

    1. 将原问题改写为多条查询，扩大可能命中的语义表达。
    2. 每条查询分别执行向量 Top-K 召回。
    3. 使用 ``1 / (rrf_k + rank)`` 累加排名分，不直接混合不同查询的距离值。
    4. RRF 分数相同时再用最佳余弦距离打破平局。
    """
    queries = await rewrite_search_queries(question)

    accumulator: dict[int, dict] = {}

    for query in queries:
        rows = retrieve_similar_chunks(
            db=db,
            document_id=document_id,
            question=query,
            limit=per_query_limit,
        )

        # 防止同一查询中重复计算同一个 Chunk
        seen_chunk_ids: set[int] = set()

        for rank, (chunk, distance) in enumerate(
            rows,
            start=1,
        ):
            if chunk.id in seen_chunk_ids:
                continue

            seen_chunk_ids.add(chunk.id)

            rrf_score = 1 / (rrf_k + rank)

            if chunk.id not in accumulator:
                accumulator[chunk.id] = {
                    "chunk": chunk,
                    "rrf_score": rrf_score,
                    "best_distance": float(distance),
                    "matched_query_count": 1,
                }
            else:
                item = accumulator[chunk.id]

                item["rrf_score"] += rrf_score
                item["best_distance"] = min(
                    item["best_distance"],
                    float(distance),
                )
                item["matched_query_count"] += 1

    fused_results = [
        FusedRetrievalResult(
            chunk=item["chunk"],
            rrf_score=item["rrf_score"],
            best_distance=item["best_distance"],
            matched_query_count=item[
                "matched_query_count"
            ],
        )
        for item in accumulator.values()
    ]

    fused_results.sort(
        key=lambda item: (
            -item.rrf_score,
            item.best_distance,
        )
    )

    return queries, fused_results[:final_limit]
