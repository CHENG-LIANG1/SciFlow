# Backend

The FastAPI backend is organized by responsibility:

- `main.py`: application composition only
- `routers/`: HTTP endpoints grouped by domain
- `schemas/`: Pydantic request and response contracts
- `*_service.py`: reusable domain services
- `rag_pipeline.py`: retrieval and generation orchestration
- `models.py`: SQLAlchemy persistence models

Run it from the repository root with `uvicorn app.main:app --reload --port 8000`.
The routers are available both at their historical root paths and under
`/api`. When a compiled frontend exists in `dist/`, FastAPI also serves it at
`/`, which is how the local Docker package ships the complete application.
