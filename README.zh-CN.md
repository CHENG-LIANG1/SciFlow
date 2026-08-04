# SciFlow

[中文](README.zh-CN.md) | [English](README.md)

SciFlow 是一个在用户电脑上运行的科研文档工作台。React 前端和 FastAPI 后端打包在同一个应用镜像中，PostgreSQL/pgvector、上传文件和向量模型缓存都保存在本机 Docker 卷中。应用不提供账号系统，也不会把文档上传到 SciFlow 的服务器。

## 本地一键启动

### 环境要求

- Docker Desktop（包含 Docker Compose）
- 建议为 Docker 分配至少 4 GB 内存
- 首次构建镜像和首次处理文档时需要联网

### macOS / Linux

```bash
./start-local.sh
```

macOS 也可以直接双击 `start-local.command`。

### Windows

双击 `start-local.bat`，或者在命令提示符中运行：

```bat
start-local.bat
```

也可以直接使用 Docker Compose：

```bash
docker compose up -d --build --wait
```

启动完成后打开 <http://127.0.0.1:8000>。脚本会在支持的系统上自动打开浏览器。

- 应用：<http://127.0.0.1:8000>
- API 文档：<http://127.0.0.1:8000/docs>
- 数据库检查：<http://127.0.0.1:8000/api/db-test>

首次构建需要安装 Python、PyTorch 和前端依赖，等待时间会比后续启动长。后续启动会复用已经构建的镜像和下载过的向量模型。

## 停止应用

macOS / Linux：

```bash
./stop-local.sh
```

macOS 也可以直接双击 `stop-local.command`。

Windows：

```bat
stop-local.bat
```

停止应用不会删除文档、数据库或模型缓存。

## 数据保存在什么地方

Docker 会在用户电脑上创建三个持久化卷：

| 数据 | Docker 卷 | 用途 |
| --- | --- | --- |
| PostgreSQL | `sciflow-postgres` | 文档信息、页面、文本块和向量 |
| 上传文件 | `sciflow-uploads` | 原始 PDF 和转换后的文件 |
| 模型缓存 | `sciflow-model-cache` | Hugging Face 向量模型 |

会话、收藏夹、界面设置和模型 API Key 保存在当前浏览器的本地存储中。清理浏览器网站数据会删除会话和设置，但不会删除 Docker 中的文档。

服务端口只绑定到 `127.0.0.1`，默认不会向局域网或公网开放。这个版本是单机单用户模式，不包含注册、登录或用户隔离。

文档和数据库始终保存在本机。使用云端模型时，问题和检索出的相关文档片段仍会发送给用户配置的模型供应商；如果需要完全本地运行，可以配置本机的 OpenAI 兼容模型服务，并使用 `http://host.docker.internal:端口/v1` 作为 Base URL。

## 配置模型

1. 打开页面左下角“设置”。
2. 填写 API Key、Base URL、Model Name 和协议。
3. 上传 PDF、图片、TXT、Markdown、CSV 或 JSON。
4. 等待状态变为“可提问”，然后将文档加入当前会话。

API Key 保存在浏览器本地，并随问答请求发送给本机后端。不要将包含真实 Key 的 `.env` 文件提交到 Git。

## 常用管理命令

查看日志：

```bash
docker compose logs -f app
```

重新构建并启动：

```bash
docker compose up -d --build --wait
```

使用其他本机端口：

```bash
SCIFLOW_PORT=8080 ./start-local.sh
```

默认单个上传文件不能超过 100 MB。如需调整，在仓库根目录的 `.env` 中设置：

```env
SCIFLOW_MAX_UPLOAD_MB=200
```

备份数据库：

```bash
docker compose exec -T db pg_dump -U sciflow sciflow > sciflow-database.sql
```

备份上传文件：

```bash
docker compose run --rm --no-deps -v "$PWD:/backup" app \
  sh -c 'tar -czf /backup/sciflow-files.tar.gz -C /app/app/storage .'
```

永久删除所有本地数据：

```bash
docker compose down -v
```

最后一条命令不可恢复；普通停止请使用 `docker compose down`。

## 开发模式

只有修改源码时才需要在本机安装 Node.js 和 Python。开发数据库使用额外的端口映射配置：

```bash
docker compose -f compose.yaml -f compose.dev.yaml up -d --wait db

python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

第二个终端运行：

```bash
npm install
npm run dev
```

开发页面为 <http://127.0.0.1:5173>，Vite 会把 `/api/*` 转发到本地 FastAPI。

## 主要接口

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| `GET` | `/api/db-test` | 数据库连接检查 |
| `GET/POST` | `/api/documents` | 列出或创建文档 |
| `POST` | `/api/documents/upload` | 上传并异步处理文档 |
| `GET/PATCH/DELETE` | `/api/documents/{id}` | 文档详情、更新和删除 |
| `GET` | `/api/documents/{id}/file` | PDF 原文件预览 |
| `GET` | `/api/documents/{id}/pages` | 文档页面 |
| `GET` | `/api/documents/{id}/chunks` | 文档文本块 |
| `POST` | `/api/documents/ask-multiple/stream` | 多文档流式问答 |
| `POST` | `/api/research/papers/search` | 论文检索 |

以 Swagger 中的 Schema 为准。历史根路径接口继续保留，供现有脚本和测试兼容使用。

## 项目结构

```text
SciFlow/
├── src/                  # React 前端
├── app/                  # FastAPI 后端
├── alembic/              # 数据库迁移
├── tests/                # 后端测试
├── Dockerfile            # 前后端多阶段构建镜像
├── compose.yaml          # 本地完整应用
├── compose.dev.yaml      # 开发数据库端口映射
├── start-local.*         # 一键启动脚本
└── stop-local.*          # 停止脚本
```

## 常见问题

- 构建很慢：首次需要下载 Python、PyTorch、Node 依赖和基础镜像。
- 文档长时间处理中：运行 `docker compose logs -f app` 查看日志，并确认可以访问 Hugging Face。
- 处理文档时关闭应用：下次启动会将该任务标记为失败，删除对应文档后重新上传即可。
- `8000` 被占用：使用 `SCIFLOW_PORT=8080 ./start-local.sh`。
- 网页无法发送问题：先配置模型，再确认至少一篇文档处理完成并加入会话。
- Docker 提示服务不健康：运行 `docker compose ps` 和 `docker compose logs app db` 查看原因。
