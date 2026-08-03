# SciFlow API

[English](README.md) | [中文](README.zh-CN.md)

SciFlow API is a FastAPI service for uploading PDF documents, extracting and chunking their text, storing multilingual embeddings in PostgreSQL with pgvector, and answering document-grounded questions through a Moonshot/Kimi-compatible API.

## What it includes

- PDF upload and text extraction with PyMuPDF
- Page- and chunk-level document storage
- Multilingual semantic search with `paraphrase-multilingual-MiniLM-L12-v2`
- Parent-child retrieval for precise matching with context-rich generation
- Multi-query rewriting, Reciprocal Rank Fusion (RRF), and LLM reranking
- Neighbor expansion and RAG prompt preview
- Grounded answers generated through the Moonshot API
- Alembic database migrations and a repeatable RAG evaluation script

## Prerequisites

- Python 3.11–3.13
- Docker with Docker Compose
- A Moonshot API key

The first document upload downloads the embedding model from Hugging Face (roughly 500 MB including supporting model files), so the first request takes longer and needs internet access.

## Quick start

Run every command below from the repository root.

```bash
git clone https://github.com/CHENG-LIANG1/SciFlow.git
cd SciFlow

python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt

cp .env.example .env
```

Open `.env` and replace `replace-with-your-api-key` with a valid Moonshot API key. The default database credentials match `compose.yaml`.

Start PostgreSQL with pgvector, apply the schema, and launch the API:

```bash
docker compose up -d --wait db
alembic upgrade head
uvicorn app.main:app --reload
```

The service is now available at:

- API: <http://127.0.0.1:8000>
- Interactive Swagger docs: <http://127.0.0.1:8000/docs>
- OpenAPI schema: <http://127.0.0.1:8000/openapi.json>

Verify the database connection in another terminal:

```bash
curl http://127.0.0.1:8000/db-test
```

Expected response:

```json
{"result": 1}
```

## Try the RAG flow

Upload a PDF:

```bash
curl -X POST http://127.0.0.1:8000/documents/upload \
  -H 'accept: application/json' \
  -F 'file=@/absolute/path/to/document.pdf'
```

Copy the returned `document.id`, then search or ask a question:

```bash
DOCUMENT_ID='paste-document-id-here'

curl --get "http://127.0.0.1:8000/documents/${DOCUMENT_ID}/semantic-search" \
  --data-urlencode 'question=What is the main conclusion?' \
  --data-urlencode 'limit=5'

curl --get "http://127.0.0.1:8000/documents/${DOCUMENT_ID}/rag-answer" \
  --data-urlencode 'question=What is the main conclusion?' \
  --data-urlencode 'limit=5'
```

Use `/rag-preview` instead of `/rag-answer` to inspect the retrieved context and generated prompt without calling the LLM.

## Main endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/db-test` | Check the PostgreSQL connection |
| `POST` | `/documents/upload` | Upload, parse, chunk, and embed a PDF |
| `GET` | `/documents` | List documents with pagination/status filtering |
| `GET/PATCH/DELETE` | `/documents/{document_id}` | Read, update, or delete a document |
| `GET` | `/documents/{document_id}/pages` | List extracted pages |
| `GET` | `/documents/{document_id}/chunks` | List document chunks |
| `GET` | `/documents/{document_id}/search` | Keyword search within a document |
| `GET` | `/documents/{document_id}/semantic-search` | Vector similarity search |
| `GET` | `/documents/{document_id}/rag-preview` | Inspect RAG context and prompt |
| `GET` | `/documents/{document_id}/rag-answer` | Generate a grounded answer |

The Swagger page contains the authoritative request and response schemas for every endpoint.

## Configuration

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | No | `postgresql+psycopg://localhost/sciflow` | SQLAlchemy/psycopg PostgreSQL URL |
| `MOONSHOT_API_KEY` | Yes | — | API key used for RAG answers |
| `MOONSHOT_BASE_URL` | No | `https://api.moonshot.cn/v1` | OpenAI-compatible API base URL |
| `MOONSHOT_MODEL` | No | `kimi-k3` | Chat model name |

`.env` is intentionally ignored by Git. Never commit real credentials.

## Run evaluations

The evaluation runner uses an already uploaded document and the cases in `evals/rag_cases.json`:

```bash
python evals/run_rag_eval.py --document-id "$DOCUMENT_ID" --limit 5
```

Run the advanced retrieval pipeline with query rewriting, child-chunk retrieval,
RRF, and reranking:

```bash
python evals/run_rag_eval.py \
  --document-id "$DOCUMENT_ID" \
  --pipeline advanced \
  --limit 5
```

Evaluation facts may define multiple `aliases`. Aliases within one fact use OR
matching, while `fact_match_mode` controls whether all or any facts must match.
The generated report includes per-fact matching details under `fact_evaluation`.

Reports are written to `evals/reports/`, which is ignored by Git.

## Stop or reset the database

Stop services while keeping the database:

```bash
docker compose down
```

Delete the local database volume and start fresh:

```bash
docker compose down -v
```

The second command permanently removes local SciFlow database data.

## Troubleshooting

- **Port 5432 is already in use:** stop the other PostgreSQL process or change the host side of `5432:5432` in `compose.yaml` and update `DATABASE_URL` accordingly.
- **`MOONSHOT_API_KEY` error at startup:** confirm `.env` exists at the repository root and contains a real key.
- **Embedding model download fails:** verify internet access to Hugging Face, then retry the request.
- **Database schema errors:** wait for `docker compose up -d --wait db` to finish, then rerun `alembic upgrade head`.
- **Uploaded files or reports are missing from Git:** this is expected; `storage/uploads/` and `evals/reports/` contain runtime-generated data and are ignored.
