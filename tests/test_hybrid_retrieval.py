from types import SimpleNamespace

import pytest

from app.hybrid_retrieval_service import fuse_child_rankings


def test_rrf_promotes_child_found_by_both_retrievers() -> None:
    parent_a = SimpleNamespace(id=1)
    parent_b = SimpleNamespace(id=2)
    child_a = SimpleNamespace(id=11)
    child_b = SimpleNamespace(id=12)

    results = fuse_child_rankings(
        dense_results=[
            (child_a, parent_a, 0.1),
            (child_b, parent_b, 0.2),
        ],
        lexical_results=[
            (child_b, parent_b, 0.9),
        ],
    )

    assert [result.child.id for result in results] == [12, 11]
    assert results[0].dense_rank == 2
    assert results[0].lexical_rank == 1
    assert results[0].rrf_score == pytest.approx(
        1 / 62 + 1 / 61
    )


def test_rrf_keeps_candidates_found_by_only_one_retriever() -> None:
    dense_child = SimpleNamespace(id=11)
    lexical_child = SimpleNamespace(id=12)

    results = fuse_child_rankings(
        dense_results=[
            (dense_child, SimpleNamespace(id=1), 0.1),
        ],
        lexical_results=[
            (lexical_child, SimpleNamespace(id=2), 0.8),
        ],
    )

    assert {result.child.id for result in results} == {11, 12}
    assert results[0].dense_rank == 1
    assert results[0].lexical_rank is None
    assert results[1].dense_rank is None
    assert results[1].lexical_rank == 1


def test_rrf_rejects_negative_k() -> None:
    with pytest.raises(ValueError, match="rrf_k"):
        fuse_child_rankings([], [], rrf_k=-1)
