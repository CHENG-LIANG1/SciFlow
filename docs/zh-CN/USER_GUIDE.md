# SciFlow 用户使用教程

[返回中文首页](../../README.zh-CN.md) | [English user guide](../en/USER_GUIDE.md) | [开发者二次开发教程](DEVELOPER_GUIDE.md)

本教程面向只想在自己电脑上使用 SciFlow 的用户。你不需要安装 Python、Node.js 或 PostgreSQL，也不需要注册账号。

## 1. 使用前准备

安装并启动 Docker Desktop，确认 Docker Desktop 显示引擎正在运行。

建议配置：

- Docker Compose v2
- 为 Docker 分配至少 4 GB 内存
- 预留至少 10 GB 磁盘空间
- 首次构建和首次下载向量模型时保持联网

## 2. 一键启动

| 系统 | 中文启动方式 |
| --- | --- |
| macOS | 双击项目根目录的 `start-local-zh.command` |
| Windows | 双击项目根目录的 `start-local-zh.bat` |
| Linux | 在项目根目录运行 `./start-local-zh.sh` |

也可以在任意系统的终端中运行：

```bash
docker compose up -d --build --wait
```

启动完成后，浏览器会打开 <http://127.0.0.1:8000>。第一次启动需要构建镜像，通常比后续启动慢。

## 3. 配置模型并使用

1. 打开页面左下角“设置”。
2. 选择或新建模型配置。
3. 填写 API Key、协议、Base URL 和 Model Name。
4. 上传 PDF、图片、TXT、Markdown、CSV 或 JSON 文件。
5. 等待文档状态变为“可提问”。
6. 把文档加入当前会话后开始提问。

文档、数据库和向量都保存在本机。使用云端模型时，问题和检索出的相关文档片段会发送给你配置的模型供应商。如果需要完全本地运行，请配置本机的 OpenAI 兼容模型服务，并将 Base URL 写成：

```text
http://host.docker.internal:端口/v1
```

## 4. 停止应用

| 系统 | 中文停止方式 |
| --- | --- |
| macOS | 双击 `stop-local-zh.command` |
| Windows | 双击 `stop-local-zh.bat` |
| Linux | 运行 `./stop-local-zh.sh` |

普通停止不会删除任何文档：

```bash
docker compose down
```

## 5. 本地数据

Docker 会创建三个本机持久化卷：

| Docker 卷 | 内容 |
| --- | --- |
| `sciflow-postgres` | 文档信息、页面、文本块和向量 |
| `sciflow-uploads` | 上传文件和规范化后的 PDF |
| `sciflow-model-cache` | Hugging Face 向量模型缓存 |

会话、收藏夹、界面设置和模型 API Key 保存在当前浏览器的本地存储中。清理浏览器网站数据会删除这些浏览器数据，但不会删除 Docker 卷中的文档。

## 6. 常用设置

默认端口是 `8000`。macOS/Linux 可使用其他端口启动：

```bash
SCIFLOW_PORT=8080 ./start-local-zh.sh
```

默认单个上传文件上限为 100 MB。可以在项目根目录创建 `.env`：

```env
SCIFLOW_MAX_UPLOAD_MB=200
```

## 7. 备份

备份数据库：

```bash
docker compose exec -T db pg_dump -U sciflow sciflow > sciflow-database.sql
```

备份上传文件：

```bash
docker compose run --rm --no-deps -v "$PWD:/backup" app \
  sh -c 'tar -czf /backup/sciflow-files.tar.gz -C /app/app/storage .'
```

## 8. 永久清空

下面的命令会永久删除数据库、文档和模型缓存：

```bash
docker compose down -v
```

该操作不可恢复。普通停止不要加 `-v`。

## 9. 常见问题

- 提示找不到 Docker：安装并启动 Docker Desktop后重试。
- 第一次构建很慢：正在下载基础镜像、PyTorch 和前端依赖。
- 文档长时间处理中：运行 `docker compose logs -f app` 查看日志，并检查 Hugging Face 网络。
- 处理过程中关闭应用：下次启动会将任务标记为失败，删除该文档并重新上传。
- `8000` 端口被占用：使用 `SCIFLOW_PORT=8080 ./start-local-zh.sh`。
- 无法发送问题：先配置模型，并确认至少一篇文档已经处理完成且加入会话。
- 服务不健康：运行 `docker compose ps` 和 `docker compose logs app db`。
