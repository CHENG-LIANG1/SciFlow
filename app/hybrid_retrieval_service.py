"""Rank fusion utilities for dense and lexical child retrieval."""

from dataclasses import dataclass

from app.models import DocumentChunk, DocumentChunkChild


@dataclass
class HybridChildResult:
    child: DocumentChunkChild
    parent: DocumentChunk
    rrf_score: float
    dense_rank: int | None
    lexical_rank: int | None
    best_distance: float | None
    lexical_score: float | None


def fuse_child_rankings(
    dense_results: list[
        tuple[DocumentChunkChild, DocumentChunk, float]
    ],
    lexical_results: list[
        tuple[DocumentChunkChild, DocumentChunk, float]
    ],
    rrf_k: int = 60,
) -> list[HybridChildResult]:
    """Fuse dense and lexical rankings with Reciprocal Rank Fusion."""
    if rrf_k < 0:
        raise ValueError("rrf_k must be zero or greater")

    candidates: dict[int, HybridChildResult] = {}

    for rank, (child, parent, distance) in enumerate(
        dense_results,
        start=1,
    ):
        candidates[child.id] = HybridChildResult(
            child=child,
            parent=parent,
            rrf_score=1 / (rrf_k + rank),
            dense_rank=rank,
            lexical_rank=None,
            best_distance=float(distance),
            lexical_score=None,
        )

    for rank, (child, parent, score) in enumerate(
        lexical_results,
        start=1,
    ):
        rrf_score = 1 / (rrf_k + rank)
        candidate = candidates.get(child.id)

        if candidate is None:
            candidates[child.id] = HybridChildResult(
                child=child,
                parent=parent,
                rrf_score=rrf_score,
                dense_rank=None,
                lexical_rank=rank,
                best_distance=None,
                lexical_score=float(score),
            )
            continue

        candidate.rrf_score += rrf_score
        candidate.lexical_rank = rank
        candidate.lexical_score = float(score)

    return sorted(
        candidates.values(),
        key=lambda result: (
            -result.rrf_score,
            result.dense_rank or float("inf"),
            result.lexical_rank or float("inf"),
            result.child.id,
        ),
    )
