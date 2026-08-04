import asyncio
from io import BytesIO
from unittest.mock import Mock

import pytest
from fastapi import HTTPException, UploadFile

import app.document_processing_service as processing_service
from app.database import engine
from app.routers.documents import read_upload_with_limit


def test_database_connections_are_checked_before_use() -> None:
    assert engine.pool._pre_ping is True


def test_upload_larger_than_limit_is_rejected() -> None:
    upload = UploadFile(
        file=BytesIO(b"1234"),
        filename="large.pdf",
        size=4,
    )

    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(read_upload_with_limit(upload, max_bytes=3))

    assert exc_info.value.status_code == 413


def test_upload_without_reported_size_is_still_bounded() -> None:
    upload = UploadFile(
        file=BytesIO(b"1234"),
        filename="large.pdf",
        size=None,
    )

    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(read_upload_with_limit(upload, max_bytes=3))

    assert exc_info.value.status_code == 413


def test_interrupted_processing_tasks_are_marked_failed(monkeypatch) -> None:
    session = Mock()
    session.execute.return_value.rowcount = 2
    monkeypatch.setattr(processing_service, "SessionLocal", lambda: session)

    recovered_count = processing_service.recover_interrupted_documents()

    assert recovered_count == 2
    session.execute.assert_called_once()
    session.commit.assert_called_once_with()
    session.rollback.assert_not_called()
    session.close.assert_called_once_with()
