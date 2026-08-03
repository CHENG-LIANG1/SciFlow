# SciFlow

[English](README.md) | [中文](README.zh-CN.md)

SciFlow is a full-stack research document workspace. The React/TypeScript frontend provides document, conversation, PDF preview, citation, and favorite workflows. The FastAPI backend handles ingestion, PostgreSQL/pgvector retrieval, multi-document RAG, and paper search.

## Repository layout

```text
SciFlow/
├── src/                    # Frontend
│   ├── components/         # UI and research presentation components
│   ├── config/             # Models, prompts, personas, and skills
│   ├── lib/                # Storage, validation, and pure helpers
│   ├── styles/             # Base, workspace, overlay, theme, responsive CSS
│   ├── types/              # TypeScript domain types
│   ├── App.tsx             # Application orchestration
│   └── main.tsx            # Browser entrypoint
├── app/                    # Backend
│   ├── routers/            # System, document, retrieval, RAG, and research routes
│   ├── schemas/            # Pydantic schemas
│   ├── main.py             # FastAPI composition root
│   └── *_service.py        # Domain services
├── alembic/                # Database migrations
├── tests/                  # Backend tests
├── evals/                  # RAG evaluations
├── package.json            # Frontend dependencies
├── requirements.txt        # Backend dependencies
└── compose.yaml            # Local PostgreSQL/pgvector
```

## Requirements

- Node.js `20.19+` or `22.12+`
- Python `3.11–3.13`
- Docker with Docker Compose
- Internet access for the first Hugging Face embedding model download

## Run the complete app locally

Run commands from the repository root.

### Backend setup

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
cp .env.example .env

docker compose up -d --wait db
alembic upgrade head
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend URLs:

- API: <http://127.0.0.1:8000>
- Swagger: <http://127.0.0.1:8000/docs>
- Database check: <http://127.0.0.1:8000/db-test>

### Frontend setup

Open a second terminal:

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. Vite proxies `/api/*` to `http://127.0.0.1:8000` during local development.

### Configure a model

Open Settings in the lower-left corner and configure an API key, protocol, Base URL, and Model Name. The normal web flow stores model credentials in browser storage and sends the key to the backend per request. `.env` model settings are primarily for legacy endpoints, CLI tools, and evaluations; never commit real credentials.

## Development commands

```bash
# Frontend
npm run dev
npm run lint
npm run build

# Backend
source .venv/bin/activate
PYTHONPATH=. pytest -q
python -m compileall -q app
alembic upgrade head
```

## Main endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/db-test` | Check PostgreSQL |
| `GET/POST` | `/documents` | List or create documents |
| `POST` | `/documents/upload` | Upload and process a document |
| `GET/PATCH/DELETE` | `/documents/{id}` | Read, update, or delete a document |
| `GET` | `/documents/{id}/file` | Preview the source PDF |
| `POST` | `/documents/ask-multiple/stream` | Stream a multi-document answer |
| `POST` | `/research/papers/search` | Search papers |

Use Swagger for authoritative request and response schemas.

## Deployment

- Deploy the frontend to Vercel with `npm run build` and output directory `dist`.
- Deploy the FastAPI backend to a service that supports long-running requests, background work, and persistent storage, such as Railway, Render, Fly.io, or your own server.
- In production, point frontend API requests at the public HTTPS backend and configure CORS, PostgreSQL, and durable object/file storage.

## Troubleshooting

- `127.0.0.1:8000` returns JSON instead of the app: that is the API; open `127.0.0.1:5173` for the frontend.
- Requests fail in the browser: ensure both the backend on `8000` and frontend on `5173` are running.
- Documents remain processing: inspect backend logs and verify database and Hugging Face access.
- Sending is unavailable: configure a model and add at least one completed document to the conversation.
- Port `5432` is occupied: change the host port in `compose.yaml` and update `DATABASE_URL`.
