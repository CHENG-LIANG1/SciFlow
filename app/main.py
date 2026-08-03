"""SciFlow FastAPI application entrypoint.

The entrypoint intentionally contains no domain logic. HTTP behavior lives in
routers, request models in schemas, and processing/retrieval logic in services.
"""

from fastapi import FastAPI

from app.routers.documents import next_duplicate_title, router as documents_router
from app.routers.rag import router as rag_router
from app.routers.retrieval import router as retrieval_router
from app.routers.research import router as research_router
from app.routers.system import router as system_router


def create_app() -> FastAPI:
    application = FastAPI(title="SciFlow API")
    application.include_router(system_router)
    application.include_router(documents_router)
    application.include_router(retrieval_router)
    application.include_router(rag_router)
    application.include_router(research_router)
    return application


app = create_app()

# Backward-compatible public import for callers that previously imported this
# helper from the application entrypoint. New code should use
# ``app.routers.documents.next_duplicate_title`` directly.
__all__ = ["app", "create_app", "next_duplicate_title"]
