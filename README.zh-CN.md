# SciFlow

[中文](README.zh-CN.md) | [English](README.md)

> **[立即体验 SciFlow 在线 Demo →](https://sciflow-demo.vercel.app)**
>
> 使用模拟科研数据直接体验界面，无需安装，也不会上传你的文件。

## 在本地启动 SciFlow

安装并启动 Docker Desktop，然后根据系统运行一键启动脚本：

| macOS | Windows | Linux |
| --- | --- | --- |
| 双击 `start-local-zh.command` | 双击 `start-local-zh.bat` | 运行 `./start-local-zh.sh` |

启动完成后打开 <http://127.0.0.1:8000>。你的文档和应用数据都保存在自己的电脑上。

SciFlow 是一个在用户电脑上运行的科研文档工作台。React 前端与 FastAPI 后端打包为一个本地应用，PostgreSQL/pgvector、上传文件和向量模型缓存都保存在本机 Docker 卷中。应用不提供账号系统。

## 中文文档

- [普通用户使用教程](docs/zh-CN/USER_GUIDE.md)：安装要求、一键启动、模型配置、数据备份和故障排查。
- [开发者二次开发教程](docs/zh-CN/DEVELOPER_GUIDE.md)：源码开发、数据库迁移、API 约定、测试和打包。

English documentation:

- [User guide](docs/en/USER_GUIDE.md)
- [Developer guide](docs/en/DEVELOPER_GUIDE.md)

## 更多启动方式

只需要预先安装并启动 Docker Desktop。

| 系统 | 中文启动 | 中文停止 |
| --- | --- | --- |
| macOS | 双击 `start-local-zh.command` | 双击 `stop-local-zh.command` |
| Windows | 双击 `start-local-zh.bat` | 双击 `stop-local-zh.bat` |
| Linux | `./start-local-zh.sh` | `./stop-local-zh.sh` |

启动完成后访问 <http://127.0.0.1:8000>。

通用命令仍然可用，并会根据系统语言显示中文或英文：

```bash
./start-local.sh
./stop-local.sh
```

也可以直接使用 Docker Compose：

```bash
docker compose up -d --build --wait
```

## 数据与隐私

- 文档、数据库和向量保存在用户电脑上的 Docker 持久化卷中。
- 会话、收藏夹、界面设置和模型 API Key 保存在当前浏览器本地。
- 服务只绑定到 `127.0.0.1`，默认不向局域网或公网开放。
- 使用云端模型时，问题和检索出的相关片段会发送给用户配置的模型供应商。

详细操作、备份方式和完全本地模型配置请查看[普通用户使用教程](docs/zh-CN/USER_GUIDE.md)。

## 项目结构

```text
SciFlow/
├── src/                  # React 前端
├── app/                  # FastAPI 后端
├── alembic/              # 数据库迁移
├── tests/                # 自动化测试
├── docs/zh-CN/           # 中文用户与开发者教程
├── docs/en/              # 英文用户与开发者教程
├── Dockerfile            # 前后端多阶段镜像
├── compose.yaml          # 本地完整应用
├── compose.dev.yaml      # 开发数据库端口映射
├── start-local-*         # 中英文跨平台启动入口
└── stop-local-*          # 中英文跨平台停止入口
```
