# SciFlow User Guide

[Back to English home](../../README.md) | [中文用户教程](../zh-CN/USER_GUIDE.md) | [Developer guide](DEVELOPER_GUIDE.md)

This guide is for people who want to run SciFlow privately on their own computer. You do not need to install Python, Node.js, or PostgreSQL, and there is no account registration.

## 1. Prerequisites

Install and start Docker Desktop. Confirm that Docker Desktop reports that its engine is running.

Recommended setup:

- Docker Compose v2
- At least 4 GB of memory allocated to Docker
- At least 10 GB of free disk space
- Internet access during the first build and first embedding-model download

## 2. One-click startup

| Platform | English startup |
| --- | --- |
| macOS | Double-click `start-local-en.command` in the project root |
| Windows | Double-click `start-local-en.bat` in the project root |
| Linux | Run `./start-local-en.sh` in the project root |

You can also run this command on any platform:

```bash
docker compose up -d --build --wait
```

After startup, open <http://127.0.0.1:8000>. The first start builds the image and takes longer than subsequent starts.

## 3. Configure a model and start working

1. Open Settings in the lower-left corner.
2. Select or create a model profile.
3. Enter the API key, protocol, Base URL, and Model Name.
4. Upload a PDF, image, TXT, Markdown, CSV, or JSON file.
5. Wait until the document is ready.
6. Add it to the active conversation and ask a question.

Documents, database records, and vectors remain on the local computer. When using a cloud model, the question and retrieved passages are sent to the configured model provider. For fully local operation, configure a local OpenAI-compatible model service and use this Base URL form:

```text
http://host.docker.internal:PORT/v1
```

## 4. Stop the application

| Platform | English stop command |
| --- | --- |
| macOS | Double-click `stop-local-en.command` |
| Windows | Double-click `stop-local-en.bat` |
| Linux | Run `./stop-local-en.sh` |

A normal stop preserves all documents:

```bash
docker compose down
```

## 5. Local data

Docker creates three persistent volumes:

| Docker volume | Contents |
| --- | --- |
| `sciflow-postgres` | Document metadata, pages, chunks, and vectors |
| `sciflow-uploads` | Uploaded files and normalized PDFs |
| `sciflow-model-cache` | Hugging Face embedding-model cache |

Conversations, favorites, UI settings, and model API keys remain in the current browser's local storage. Clearing browser site data removes those browser records but does not delete documents in Docker volumes.

## 6. Common settings

The default port is `8000`. On macOS/Linux, use another port with:

```bash
SCIFLOW_PORT=8080 ./start-local-en.sh
```

The default upload limit is 100 MB per file. Create `.env` in the project root to change it:

```env
SCIFLOW_MAX_UPLOAD_MB=200
```

## 7. Backups

Back up PostgreSQL:

```bash
docker compose exec -T db pg_dump -U sciflow sciflow > sciflow-database.sql
```

Back up uploaded files:

```bash
docker compose run --rm --no-deps -v "$PWD:/backup" app \
  sh -c 'tar -czf /backup/sciflow-files.tar.gz -C /app/app/storage .'
```

## 8. Permanently erase local data

This command deletes the database, documents, and model cache permanently:

```bash
docker compose down -v
```

This cannot be undone. Do not add `-v` for a normal stop.

## 9. Troubleshooting

- Docker is not found: install and start Docker Desktop, then retry.
- The first build is slow: Docker is downloading base images, PyTorch, and frontend dependencies.
- A document remains processing: run `docker compose logs -f app` and check Hugging Face access.
- The app was stopped during processing: the task is marked failed on the next start; delete the document and upload it again.
- Port 8000 is occupied: run `SCIFLOW_PORT=8080 ./start-local-en.sh`.
- Sending is unavailable: configure a model and add at least one ready document to the conversation.
- A service is unhealthy: run `docker compose ps` and `docker compose logs app db`.
