from pathlib import Path
from unittest.mock import Mock

from fastapi.testclient import TestClient

import app.main as main_module


def test_api_routes_are_available_under_api_prefix() -> None:
    application = main_module.create_app()
    paths = application.openapi()["paths"]

    assert "/api/db-test" in paths
    assert "/api/documents" in paths
    assert "/api/documents/ask-multiple/stream" in paths
    assert "/api/evaluations/cases/default" in paths
    assert "/api/evaluations/run" in paths


def test_compiled_frontend_is_served_when_dist_exists(
    tmp_path: Path,
    monkeypatch,
) -> None:
    index_html = "<!doctype html><title>SciFlow packaged app</title>"
    (tmp_path / "index.html").write_text(index_html)
    monkeypatch.setattr(main_module, "DIST_DIR", tmp_path)

    client = TestClient(main_module.create_app())
    response = client.get("/")

    assert response.status_code == 200
    assert response.text == index_html


def test_startup_recovers_interrupted_document_tasks(monkeypatch) -> None:
    recover = Mock(return_value=2)
    monkeypatch.setattr(main_module, "recover_interrupted_documents", recover)

    with TestClient(main_module.create_app()):
        pass

    recover.assert_called_once_with()
