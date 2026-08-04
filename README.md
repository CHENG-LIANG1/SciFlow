# SciFlow

[English](README.md) | [中文](README.zh-CN.md)

SciFlow is a local research document workspace. The React frontend and FastAPI backend are packaged in one application image, while PostgreSQL/pgvector, uploaded files, and the embedding model cache are kept in local Docker volumes. The application has no account system and does not upload documents to a SciFlow server.

## One-command local startup

### Requirements

- Docker Desktop with Docker Compose
- At least 4 GB of memory allocated to Docker is recommended
- Internet access for the first image build and first embedding-model download

### macOS / Linux

```bash
./start-local.sh
```

On macOS, `start-local.command` can also be opened directly from Finder.

### Windows

Double-click `start-local.bat`, or run:

```bat
start-local.bat
```

You can also start it directly with Compose:

```bash
docker compose up -d --build --wait
```

Open <http://127.0.0.1:8000> after startup.

- App: <http://127.0.0.1:8000>
- API docs: <http://127.0.0.1:8000/docs>
- Database check: <http://127.0.0.1:8000/api/db-test>

The first build installs the Python, PyTorch, and frontend dependencies, so it takes longer than later starts. Subsequent starts reuse the image and embedding-model cache.

## Stop the application

```bash
./stop-local.sh
```

On Windows, run `stop-local.bat`. Stopping the application preserves documents, database records, and the model cache.

## Local data

Docker creates three persistent volumes on the user's computer:

| Data | Docker volume | Purpose |
| --- | --- | --- |
| PostgreSQL | `sciflow-postgres` | Document metadata, pages, chunks, and vectors |
| Uploads | `sciflow-uploads` | Source PDFs and normalized files |
| Model cache | `sciflow-model-cache` | Hugging Face embedding model |

Conversations, favorites, UI settings, and model API keys remain in the current browser's local storage. Clearing site data removes those browser-side settings but does not delete documents stored in Docker.

The service binds only to `127.0.0.1`, so it is not exposed to the LAN or internet by default. This is a single-machine, single-user package with no registration or login.

Documents and database records always stay on the local machine. When a cloud model is configured, the question and retrieved document passages are still sent to that model provider. For fully local operation, configure a local OpenAI-compatible model endpoint and use `http://host.docker.internal:PORT/v1` as its Base URL.

## Configure a model

Open Settings in the lower-left corner and configure the API key, protocol, Base URL, and Model Name. The key stays in browser storage and is sent only to the local backend with model requests. Never commit real credentials in `.env`.

## Useful commands

```bash
# Follow backend logs
docker compose logs -f app

# Rebuild and start
docker compose up -d --build --wait

# Use another local port
SCIFLOW_PORT=8080 ./start-local.sh

# Back up PostgreSQL
docker compose exec -T db pg_dump -U sciflow sciflow > sciflow-database.sql

# Back up uploaded files
docker compose run --rm --no-deps -v "$PWD:/backup" app \
  sh -c 'tar -czf /backup/sciflow-files.tar.gz -C /app/app/storage .'
```

Uploads are limited to 100 MB per file by default. To change the limit, add the following to `.env` in the repository root:

```env
SCIFLOW_MAX_UPLOAD_MB=200
```

To permanently erase all local data:

```bash
docker compose down -v
```

This cannot be undone. Use `docker compose down` for a normal stop.

## Development mode

Node.js and Python are needed on the host only when changing source code. Start the development database with its local port override:

```bash
docker compose -f compose.yaml -f compose.dev.yaml up -d --wait db

python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

In another terminal:

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. Vite proxies `/api/*` to the local FastAPI process.

## Main endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/db-test` | Check PostgreSQL |
| `GET/POST` | `/api/documents` | List or create documents |
| `POST` | `/api/documents/upload` | Upload and process a document |
| `GET/PATCH/DELETE` | `/api/documents/{id}` | Read, update, or delete a document |
| `GET` | `/api/documents/{id}/file` | Preview the source PDF |
| `POST` | `/api/documents/ask-multiple/stream` | Stream a multi-document answer |
| `POST` | `/api/research/papers/search` | Search papers |

The historical root API paths remain available for existing scripts and tests. Use Swagger for authoritative schemas.

## Repository layout

```text
SciFlow/
├── src/                  # React frontend
├── app/                  # FastAPI backend
├── alembic/              # Database migrations
├── tests/                # Backend tests
├── Dockerfile            # Multi-stage frontend/backend image
├── compose.yaml          # Complete local application
├── compose.dev.yaml      # Development database port override
├── start-local.*         # One-command startup scripts
└── stop-local.*          # Stop scripts
```

## Troubleshooting

- First build is slow: Docker must download base images and install PyTorch, Python, and Node dependencies.
- Documents remain processing: run `docker compose logs -f app` and check Hugging Face access.
- The app was stopped during processing: the task is marked failed on the next start; delete that document and upload it again.
- Port 8000 is occupied: run `SCIFLOW_PORT=8080 ./start-local.sh`.
- Sending is unavailable: configure a model and add at least one completed document to the conversation.
- A service is unhealthy: inspect `docker compose ps` and `docker compose logs app db`.
