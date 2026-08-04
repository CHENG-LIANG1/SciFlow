# SciFlow Developer Guide

[Back to English home](../../README.md) | [中文开发者教程](../zh-CN/DEVELOPER_GUIDE.md) | [User guide](USER_GUIDE.md)

This guide is for developers changing the frontend, backend, database migrations, or local packaging workflow.

## 1. Architecture

- Frontend: React, TypeScript, Vite
- Backend: FastAPI, SQLAlchemy, Alembic
- Database: PostgreSQL 17, pgvector
- Document processing: PyMuPDF, SentenceTransformers
- Local delivery: multi-stage Docker build and Docker Compose

The production image builds `dist/` with Node.js and copies it into the Python image. FastAPI serves the web app at `/` and APIs under `/api`. PostgreSQL runs as a separate Compose service.

## 2. Development requirements

- Node.js `20.19+` or `22.12+`
- Python `3.11–3.13`
- Docker Desktop with Docker Compose v2
- Hugging Face access for the first embedding-model download

## 3. Start the development database

The development override publishes PostgreSQL on local port `5432`:

```bash
docker compose -f compose.yaml -f compose.dev.yaml up -d --wait db
```

If that port is occupied:

```bash
SCIFLOW_DB_PORT=5433 docker compose -f compose.yaml -f compose.dev.yaml up -d --wait db
```

Update the database port in `.env` as well.

## 4. Start the backend

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend URLs:

- Swagger: <http://127.0.0.1:8000/docs>
- API health check: <http://127.0.0.1:8000/api/db-test>
- Legacy root path: <http://127.0.0.1:8000/db-test>

## 5. Start the frontend

In a second terminal:

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. Vite proxies `/api/*` unchanged to `http://127.0.0.1:8000`.

## 6. Environment variables

```env
DATABASE_URL=postgresql+psycopg://sciflow:sciflow@localhost:5432/sciflow
SCIFLOW_MAX_UPLOAD_MB=100
MOONSHOT_API_KEY=replace-with-your-api-key
MOONSHOT_BASE_URL=https://api.moonshot.cn/v1
MOONSHOT_MODEL=kimi-k3
```

In the normal browser workflow, model profiles and API keys come from Settings. Model variables in `.env` primarily support compatibility endpoints, scripts, and evaluations.

## 7. API path convention

Register new routers through the shared API composition function in `app/main.py`. The production frontend uses the `/api` prefix; historical root paths remain available for existing scripts and tests.

Keep HTTP routes in `app/routers/`, Pydantic request and response models in `app/schemas/`, and reusable domain logic in `*_service.py` modules.

## 8. Database migrations

After changing `app/models.py`, generate and review a migration:

```bash
alembic revision --autogenerate -m "describe change"
alembic upgrade head
```

Do not change models without committing the corresponding Alembic migration.

## 9. Tests and builds

```bash
source .venv/bin/activate
python -m compileall -q app
PYTHONPATH=. pytest -q

npm run build
npm run lint
```

Full Docker validation:

```bash
docker compose up -d --build --wait
curl http://127.0.0.1:8000/api/db-test
docker compose logs app db
```

## 10. Local package layout

- `Dockerfile`: Node frontend build stage plus Python runtime stage
- `compose.yaml`: complete local app and persistent volumes
- `compose.dev.yaml`: development database port override
- `start-local-*`: bilingual cross-platform startup entry points
- `stop-local-*`: bilingual cross-platform stop entry points

When dependencies change, update `requirements.txt` or `package-lock.json`, then rebuild with `docker compose up -d --build --wait`.

## 11. Backend reliability conventions

- Uploaded files must pass the configured size limit, 100 MB by default.
- Application startup marks interrupted document-processing tasks as failed.
- Database connections use `pool_pre_ping`.
- The local package uses one Uvicorn worker. Multiple application instances require a separate task queue and shared file storage first.

## 12. Pre-commit checklist

```bash
git diff --check
python -m compileall -q app
PYTHONPATH=. pytest -q
npm run build
```

Confirm that `.env`, model API keys, local Docker data, and real user documents are not committed.
