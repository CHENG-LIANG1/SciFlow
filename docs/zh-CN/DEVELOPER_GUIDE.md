# SciFlow 开发者二次开发教程

[返回中文首页](../../README.zh-CN.md) | [English developer guide](../en/DEVELOPER_GUIDE.md) | [用户使用教程](USER_GUIDE.md)

本教程面向需要修改前端、后端、数据库迁移或本地打包流程的开发者。

## 1. 技术架构

- 前端：React、TypeScript、Vite
- 后端：FastAPI、SQLAlchemy、Alembic
- 数据库：PostgreSQL 17、pgvector
- 文档处理：PyMuPDF、SentenceTransformers
- 本地交付：Docker 多阶段构建、Docker Compose

生产镜像先使用 Node.js 构建 `dist/`，再把前端静态文件复制到 Python 镜像。FastAPI 在 `/` 提供网页，在 `/api` 提供接口。PostgreSQL 单独运行在 Compose 服务中。

## 2. 开发环境

- Node.js `20.19+` 或 `22.12+`
- Python `3.11–3.13`
- Docker Desktop 与 Docker Compose v2
- 首次下载向量模型时可访问 Hugging Face

## 3. 启动开发数据库

开发配置会把 PostgreSQL 映射到本机 `5432`：

```bash
docker compose -f compose.yaml -f compose.dev.yaml up -d --wait db
```

如果端口被占用：

```bash
SCIFLOW_DB_PORT=5433 docker compose -f compose.yaml -f compose.dev.yaml up -d --wait db
```

同时修改 `.env` 中的数据库端口。

## 4. 启动后端

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

后端地址：

- Swagger：<http://127.0.0.1:8000/docs>
- API 健康检查：<http://127.0.0.1:8000/api/db-test>
- 兼容根路径：<http://127.0.0.1:8000/db-test>

## 5. 启动前端

在第二个终端运行：

```bash
npm install
npm run dev
```

访问 <http://127.0.0.1:5173>。Vite 会把 `/api/*` 原样代理到 `http://127.0.0.1:8000`。

## 6. 环境变量

```env
DATABASE_URL=postgresql+psycopg://sciflow:sciflow@localhost:5432/sciflow
SCIFLOW_MAX_UPLOAD_MB=100
MOONSHOT_API_KEY=replace-with-your-api-key
MOONSHOT_BASE_URL=https://api.moonshot.cn/v1
MOONSHOT_MODEL=kimi-k3
```

网页正常使用时，模型配置和 API Key 由浏览器设置提供。`.env` 中的模型变量主要用于兼容接口、脚本和评测。

## 7. API 路径约定

新增路由时将 Router 注册到 `app/main.py` 的统一 API 组合函数。生产前端使用 `/api` 前缀；历史根路径目前保留给已有脚本和测试。

文档相关接口应继续放在 `app/routers/`，Pydantic 请求/响应模型放在 `app/schemas/`，可复用业务逻辑放在 `*_service.py`。

## 8. 数据库迁移

修改 `app/models.py` 后生成并检查迁移：

```bash
alembic revision --autogenerate -m "describe change"
alembic upgrade head
```

不要只修改模型而不提交 Alembic 迁移。

## 9. 测试和构建

```bash
source .venv/bin/activate
python -m compileall -q app
PYTHONPATH=. pytest -q

npm run build
npm run lint
```

Docker 完整验证：

```bash
docker compose up -d --build --wait
curl http://127.0.0.1:8000/api/db-test
docker compose logs app db
```

## 10. 本地打包结构

- `Dockerfile`：Node 前端构建阶段 + Python 运行阶段
- `compose.yaml`：完整本地应用和持久化卷
- `compose.dev.yaml`：开发数据库端口映射
- `start-local-*`：中英文、跨平台启动入口
- `stop-local-*`：中英文、跨平台停止入口

修改依赖时需要同步更新 `requirements.txt` 或 `package-lock.json`，然后重新执行 `docker compose up -d --build --wait`。

## 11. 后端可靠性约定

- 上传文件必须经过大小限制，默认 100 MB。
- 应用启动时会把异常中断的文档处理任务标记为失败。
- 数据库连接启用了 `pool_pre_ping`。
- 本地打包固定使用一个 Uvicorn Worker；多实例需要先引入独立任务队列和共享文件存储。

## 12. 提交前检查

```bash
git diff --check
python -m compileall -q app
PYTHONPATH=. pytest -q
npm run build
```

确认没有提交 `.env`、模型 API Key、Docker 本地数据或真实用户文档。
