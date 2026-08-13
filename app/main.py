"""SciFlow FastAPI application entrypoint.

The API remains available at its historical root paths for development and
tests.  The same routes are also exposed under ``/api`` so the production
container can serve the compiled React application from the same origin.
"""

from contextlib import asynccontextmanager
import logging
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.document_processing_service import recover_interrupted_documents
from app.routers.documents import next_duplicate_title, router as documents_router
from app.routers.evaluations import router as evaluations_router
from app.routers.rag import router as rag_router
from app.routers.retrieval import router as retrieval_router
from app.routers.research import router as research_router
from app.routers.system import router as system_router


DIST_DIR = Path(__file__).resolve().parent.parent / "dist"
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    recovered_count = recover_interrupted_documents()
    if recovered_count:
        logger.warning(
            "Marked %s interrupted document task(s) as failed",
            recovered_count,
        )
    yield


def include_api_routes(application: FastAPI, prefix: str = "") -> None:
    application.include_router(system_router, prefix=prefix)
    application.include_router(documents_router, prefix=prefix)
    application.include_router(retrieval_router, prefix=prefix)
    application.include_router(rag_router, prefix=prefix)
    application.include_router(research_router, prefix=prefix)
    application.include_router(evaluations_router, prefix=prefix)


def create_app() -> FastAPI:
    application = FastAPI(title="SciFlow API", lifespan=lifespan)
    include_api_routes(application)
    include_api_routes(application, prefix="/api")

    if DIST_DIR.is_dir():
        application.mount(
            "/",
            StaticFiles(directory=DIST_DIR, html=True),
            name="frontend",
        )

    return application


app = create_app()

# Backward-compatible public import for callers that previously imported this
# helper from the application entrypoint. New code should use
# ``app.routers.documents.next_duplicate_title`` directly.
__all__ = ["app", "create_app", "next_duplicate_title"]
