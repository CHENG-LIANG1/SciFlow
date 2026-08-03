# SciFlow

[中文](README.zh-CN.md) | [English](README.md)

SciFlow 是一个面向科研阅读的全栈文档工作台。前端使用 React、TypeScript 和 Vite，后端使用 FastAPI、PostgreSQL 与 pgvector，支持文档上传、异步解析、多文档检索问答、PDF 引用预览、会话与收藏管理。

## 项目结构

```text
SciFlow/
├── src/                      # 前端
│   ├── components/           # 通用 UI、科研展示和品牌组件
│   ├── config/               # 模型、科研技能、提示词配置
│   ├── lib/                  # 本地存储、校验和纯工具函数
│   ├── styles/               # 基础、工作区、弹窗、主题和响应式样式
│   ├── types/                # TypeScript 领域类型
│   ├── App.tsx               # 页面状态编排与主视图
│   └── main.tsx              # 前端入口
├── app/                      # 后端
│   ├── routers/              # system、documents、retrieval、rag、research 路由
│   ├── schemas/              # Pydantic 请求/响应模型
│   ├── main.py               # FastAPI 应用入口，仅挂载路由
│   ├── *_service.py          # 领域服务
│   └── rag_pipeline.py       # RAG 流水线编排
├── alembic/                  # 数据库迁移
├── tests/                    # 后端测试
├── evals/                    # RAG 评测
├── package.json              # 前端依赖和命令
├── requirements.txt          # 后端依赖
└── compose.yaml              # 本地 PostgreSQL/pgvector
```

## 环境要求

- Node.js `20.19+` 或 `22.12+`
- Python `3.11–3.13`
- Docker 与 Docker Compose
- 首次处理文档时可访问 Hugging Face（会下载向量模型）

检查版本：

```bash
node -v
npm -v
python3 --version
docker --version
```

## 本地启动完整应用

所有命令都在仓库根目录执行。

### 1. 安装后端

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
cp .env.example .env
```

默认数据库配置已经与 `compose.yaml` 对齐。网页正常使用时，模型 API Key 在左下角“设置”中配置；Key 保存在浏览器本地，并随问答请求发送给后端。`.env` 中的 Moonshot 配置主要供旧接口、命令行脚本和评测使用，切勿提交真实 Key。

### 2. 启动数据库并迁移

```bash
docker compose up -d --wait db
source .venv/bin/activate
alembic upgrade head
```

### 3. 启动后端（终端一）

```bash
source .venv/bin/activate
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

后端地址：

- API：<http://127.0.0.1:8000>
- Swagger：<http://127.0.0.1:8000/docs>
- 数据库检查：<http://127.0.0.1:8000/db-test>

### 4. 启动前端（终端二）

```bash
npm install
npm run dev
```

打开 <http://127.0.0.1:5173>。Vite 会自动把浏览器发往 `/api/*` 的请求代理到 `http://127.0.0.1:8000`。

### 5. 配置模型并开始使用

1. 打开页面左下角“设置”。
2. 新建或选择模型供应商配置。
3. 填写 API Key、Base URL、Model Name 和协议。
4. 上传 PDF、图片、TXT、Markdown、CSV 或 JSON。
5. 等待文档状态变为“可提问”，加入当前会话后提问。

支持多个模型配置，所有供应商都可以覆盖 Base URL 和 Model Name。

## 常用开发命令

前端：

```bash
npm run dev
npm run lint
npm run build
npm run preview
```

后端：

```bash
source .venv/bin/activate
PYTHONPATH=. pytest -q
python -m compileall -q app
alembic current
alembic upgrade head
```

## 主要接口

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| `GET` | `/db-test` | 数据库连接检查 |
| `GET/POST` | `/documents` | 列出或创建文档 |
| `POST` | `/documents/upload` | 上传并异步处理文档 |
| `GET/PATCH/DELETE` | `/documents/{id}` | 文档详情、更新和删除 |
| `GET` | `/documents/{id}/file` | PDF 原文件预览 |
| `GET` | `/documents/{id}/pages` | 文档页面 |
| `GET` | `/documents/{id}/chunks` | 文档文本块 |
| `POST` | `/documents/ask-multiple/stream` | 多文档流式问答 |
| `POST` | `/research/papers/search` | 论文检索 |

以 Swagger 中的 Schema 为准。

## 部署说明

- 前端可以部署到 Vercel，构建命令为 `npm run build`，输出目录为 `dist`。
- 后端需要支持长连接、后台任务和持久化文件，建议部署到 Railway、Render、Fly.io 或自有服务器。
- 生产环境应把 Vite 的 `/api` 代理替换为后端公网地址，并配置 HTTPS、CORS、持久化数据库和对象存储。
- 不要把模型 API Key 写入前端环境变量或提交到 Git。

## 停止与重置

停止数据库并保留数据：

```bash
docker compose down
```

永久删除本地数据库卷：

```bash
docker compose down -v
```

第二条命令不可恢复。

## 常见问题

- 页面打开但接口失败：确认 `8000` 后端和 `5173` 前端都在运行。
- `127.0.0.1:8000` 只有 JSON：这是后端 API，网页入口是 `127.0.0.1:5173`。
- 文档长时间处理中：查看后端终端日志，并确认数据库和 Hugging Face 网络可用。
- 无法发送问题：先配置模型，再确认至少一篇文档已处理完成并加入会话。
- `5432` 被占用：修改 `compose.yaml` 主机端口，并同步修改 `.env` 的 `DATABASE_URL`。
