# SciFlow API

[中文](README.zh-CN.md) | [English](README.md)

SciFlow API 是一个基于 FastAPI 的 PDF 文档问答服务。它可以上传 PDF、提取并切分文本、将多语言向量存入 PostgreSQL/pgvector，并通过 Moonshot/Kimi 兼容接口生成有文档依据的回答。

## 主要功能

- 使用 PyMuPDF 上传和解析 PDF
- 按页面和文本块存储文档
- 使用 `paraphrase-multilingual-MiniLM-L12-v2` 进行多语言语义检索
- Parent–Child 检索：用小块精确匹配，用父块构建完整上下文
- 多查询改写、倒数排名融合（RRF）和 LLM 重排序
- 相邻文本块扩展和 RAG Prompt 预览
- 通过 Moonshot API 生成有依据的回答
- Alembic 数据库迁移和可重复运行的 RAG 评测脚本

## 环境要求

- Python 3.11–3.13
- Docker 和 Docker Compose
- Moonshot API Key

首次上传文档时会从 Hugging Face 下载约 500 MB 的向量模型及依赖，因此首次请求需要网络连接且耗时更长。

## 快速开始

在仓库根目录执行：

```bash
git clone https://github.com/CHENG-LIANG1/SciFlow.git
cd SciFlow

python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt

cp .env.example .env
```

打开 `.env`，将 `replace-with-your-api-key` 替换为有效的 Moonshot API Key。默认数据库配置与 `compose.yaml` 一致。

```bash
docker compose up -d --wait db
alembic upgrade head
uvicorn app.main:app --reload
```

服务地址：

- API：<http://127.0.0.1:8000>
- Swagger 文档：<http://127.0.0.1:8000/docs>
- OpenAPI Schema：<http://127.0.0.1:8000/openapi.json>

验证数据库连接：

```bash
curl http://127.0.0.1:8000/db-test
```

预期返回：

```json
{"result": 1}
```

## 使用 RAG

上传 PDF：

```bash
curl -X POST http://127.0.0.1:8000/documents/upload \
  -H 'accept: application/json' \
  -F 'file=@/absolute/path/to/document.pdf'
```

复制返回的 `document.id`，然后执行语义检索或提问：

```bash
DOCUMENT_ID='paste-document-id-here'

curl --get "http://127.0.0.1:8000/documents/${DOCUMENT_ID}/semantic-search" \
  --data-urlencode 'question=What is the main conclusion?' \
  --data-urlencode 'limit=5'

curl --get "http://127.0.0.1:8000/documents/${DOCUMENT_ID}/rag-answer" \
  --data-urlencode 'question=What is the main conclusion?' \
  --data-urlencode 'limit=5'
```

如果只想查看检索上下文和生成的 Prompt，可以使用 `/rag-preview` 代替 `/rag-answer`。

## 主要接口

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| `GET` | `/db-test` | 检查 PostgreSQL 连接 |
| `POST` | `/documents/upload` | 上传、解析、切分 PDF 并生成向量 |
| `GET` | `/documents` | 分页或按状态列出文档 |
| `GET/PATCH/DELETE` | `/documents/{document_id}` | 读取、更新或删除文档 |
| `GET` | `/documents/{document_id}/pages` | 列出已提取的页面 |
| `GET` | `/documents/{document_id}/chunks` | 列出文档文本块 |
| `GET` | `/documents/{document_id}/search` | 文档内关键词检索 |
| `GET` | `/documents/{document_id}/semantic-search` | 向量相似度检索 |
| `GET` | `/documents/{document_id}/rag-preview` | 预览 RAG 上下文和 Prompt |
| `GET` | `/documents/{document_id}/rag-answer` | 生成有文档依据的回答 |

Swagger 页面包含各接口最准确的请求和响应 Schema。

## 配置

| 变量 | 必需 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `DATABASE_URL` | 否 | `postgresql+psycopg://localhost/sciflow` | SQLAlchemy/psycopg PostgreSQL URL |
| `MOONSHOT_API_KEY` | 是 | — | 生成 RAG 回答所用的 API Key |
| `MOONSHOT_BASE_URL` | 否 | `https://api.moonshot.cn/v1` | OpenAI 兼容 API 地址 |
| `MOONSHOT_MODEL` | 否 | `kimi-k3` | 对话模型名称 |

`.env` 已被 Git 忽略，请勿提交真实凭据。

## 运行评测

评测脚本使用已上传的文档和 `evals/rag_cases.json` 中的用例：

```bash
python evals/run_rag_eval.py --document-id "$DOCUMENT_ID" --limit 5
```

运行包含查询改写、Child Chunk 检索、RRF 和重排序的 advanced 流水线：

```bash
python evals/run_rag_eval.py \
  --document-id "$DOCUMENT_ID" \
  --pipeline advanced \
  --limit 5
```

`expected_facts` 中的每个事实可以配置多个 `aliases`，同一事实内部按 OR 匹配；`fact_match_mode` 控制不同事实之间是全部命中还是任意命中。报告会在 `fact_evaluation` 中保存逐事实匹配详情。

评测报告保存在 `evals/reports/`，该目录已被 Git 忽略。

## 停止或重置数据库

停止服务并保留数据：

```bash
docker compose down
```

删除本地数据卷并重新开始：

```bash
docker compose down -v
```

第二条命令会永久删除本地 SciFlow 数据库数据。

## 常见问题

- **5432 端口已被占用：** 停止其他 PostgreSQL 进程，或修改 `compose.yaml` 中 `5432:5432` 的主机端口并同步更新 `DATABASE_URL`。
- **启动时出现 `MOONSHOT_API_KEY` 错误：** 确认仓库根目录存在 `.env`，且其中包含有效密钥。
- **向量模型下载失败：** 确认可以访问 Hugging Face，然后重试。
- **数据库 Schema 错误：** 等待 `docker compose up -d --wait db` 完成，然后重新执行 `alembic upgrade head`。
- **Git 中看不到上传文件或评测报告：** 这是正常现象；`storage/uploads/` 和 `evals/reports/` 是运行时数据，已被忽略。
