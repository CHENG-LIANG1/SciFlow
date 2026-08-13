from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from sqlalchemy.dialects import postgresql

from app.lexical_retrieval_service import (
    retrieve_keyword_child_chunks,
)


def test_keyword_retrieval_builds_postgres_full_text_query() -> None:
    child = SimpleNamespace(id=11)
    parent = SimpleNamespace(id=1)
    db = Mock()
    db.execute.return_value.all.return_value = [
        (child, parent, 0.75),
    ]

    results = retrieve_keyword_child_chunks(
        db=db,
        document_id="doc-a",
        question="reciprocal rank fusion",
        limit=5,
    )

    statement = db.execute.call_args.args[0]
    sql = str(statement.compile(dialect=postgresql.dialect()))

    assert "websearch_to_tsquery" in sql
    assert "@@" in sql
    assert "ts_rank_cd" in sql
    assert "ORDER BY lexical_score DESC" in sql
    assert results == [(child, parent, 0.75)]


def test_keyword_retrieval_requires_document_scope() -> None:
    with pytest.raises(
        ValueError,
        match="document_id or document_ids is required",
    ):
        retrieve_keyword_child_chunks(
            db=Mock(),
            question="agent",
        )


def test_keyword_retrieval_skips_empty_document_scope() -> None:
    db = Mock()

    assert retrieve_keyword_child_chunks(
        db=db,
        document_ids=[],
        question="agent",
    ) == []
    db.execute.assert_not_called()
