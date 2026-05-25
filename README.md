# 🔗 Link · 个人生活智能助手

Link 是一款基于大模型的个人生活智能助手，将出行、饮食、信息与规划等日常需求整合为一个统一入口，通过 AI Agent 智能调度内置工具和 MCP 外部服务，帮助用户轻松管理生活的方方面面。

## 三大核心模块

### 行云流水
整合高德地图（天气查询、路径规划、地点搜索）、12306 火车票、航班查询、酒店预订、滴滴打车等出行服务，帮助用户轻松应对每一次出行。

### 食味人生
融合菜谱推荐、按菜谱/人数/口味定制菜品搭配与膳食规划，让用户吃得开心、吃得健康。

### 生活管家
汇集时间日期、汇率换算、时区查询、节假日查询、新闻搜索、快递查询、打包清单等功能，一手掌握时间、资讯与物流。

---

## 技术架构

```
┌──────────────────────────────────────────────────────────────┐
│                     React 前端 (Vite)                        │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────────────┐  │
│  │ 登录/注册 │ │ 智能对话  │ │ 知识库管理│ │   个人中心     │  │
│  └──────────┘ └──────────┘ └──────────┘ └───────────────┘  │
│                          ↕ HTTP/SSE                        │
└──────────────────────────────────────────────────────────────┘
                            │
┌──────────────────────────────────────────────────────────────┐
│                    FastAPI 后端                              │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────────────┐  │
│  │ Auth API │ │ Agent API│ │   KB API │ │  Profile API  │  │
│  └──────────┘ └──────────┘ └──────────┘ └───────────────┘  │
│  ┌──────────────────────────────────────────────────────┐   │
│  │               LangChain Agent Service                 │   │
│  │  ┌──────────┐ ┌──────────┐ ┌──────────────────────┐ │   │
│  │  │ 内置工具  │ │ MCP 适配  │ │ LangGraph Checkpoint│ │   │
│  │  └──────────┘ └──────────┘ └──────────────────────┘ │   │
│  └──────────────────────────────────────────────────────┘   │
│  ┌──────────┐ ┌───────────┐ ┌──────────────────────────┐   │
│  │  SQLite  │ │  Milvus   │ │ Ollama (Embedding)       │   │
│  └──────────┘ └───────────┘ └──────────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
```

## 技术栈

### 后端

| 类别 | 技术 | 说明 |
|------|------|------|
| Web 框架 | FastAPI | 高性能异步 Python 框架 |
| 数据验证 | Pydantic v2 | 请求/响应模型定义 |
| 数据库 ORM | SQLAlchemy + aiosqlite | 异步 SQLite 操作 |
| AI Agent | LangChain + LangGraph | Agent 框架与对话状态管理 |
| LLM | 通义千问 Qwen3.7-max | DashScope API |
| MCP 协议 | fastmcp | MCP 客户端适配器 |
| 向量数据库 | Milvus | 知识库向量检索 |
| 嵌入模型 | Ollama + qwen3-embedding | 本地嵌入服务 |
| 认证 | JWT (python-jose) | Token 认证 |

### 前端

| 类别 | 技术 | 说明 |
|------|------|------|
| 框架 | React 18 | 函数组件 + Hooks |
| 构建工具 | Vite | 快速开发构建 |
| 语言 | TypeScript | 类型安全 |
| UI 组件库 | Ant Design | 企业级 UI 组件 |
| 状态管理 | Zustand | 轻量级状态管理 |
| 路由 | React Router v6 | SPA 路由 |
| HTTP | Axios | HTTP 请求客户端 |
| Markdown | react-markdown + remark-gfm | 消息渲染 |

---

## 核心功能

- **用户认证**：邮箱注册/登录，支持密码与验证码两种方式
- **多轮对话**：基于 LangGraph checkpoint 的对话上下文持久化，支持流式 SSE 输出
- **AI Agent**：LangChain create_agent 智能调度工具，自动选择合适的工具完成任务
- **联网搜索**：支持 web_search 与 web_fetch，获取实时资讯
- **个人知识库**：支持 PDF 文档上传，基于 Milvus 向量搜索的文档检索
- **菜谱推荐**：上传菜谱图片或描述菜品，智能推荐菜品搭配
- **邮件发送**：可将对话内容直接发送到用户邮箱
- **图片生成**：支持文生图、图像编辑（通义万相）
- **视频生成**：支持图生视频、视频脚本生成（通义万相）
- **语音识别**：支持语音转文字（DashScope fun-asr-realtime）
- **实时工具调用可视化**：前端可查看 Agent 的工具调用过程

### MCP 外部工具集成

| 服务 | 能力 |
|------|------|
| 高德地图 | 地点搜索、周边查询、路线规划、天气查询 |
| 12306 | 火车票查询 |
| 机票服务 | 机场搜索、航班查询 |
| 酒店服务 | 酒店搜索、详情查询 |
| 滴滴出行 | 打车预估、下单、查单、取消 |
| 百度优选 | 商品搜索、比价、排行榜、下单 |
| 快递跟踪 | 快递单号查询 |

### 内置工具

| 工具 | 功能 |
|------|------|
| `get_current_time` | 获取当前日期和时间 |
| `get_timezone_info` | 查询城市时区和时间 |
| `get_exchange_rate` | 实时汇率换算 |
| `get_holidays` | 中国法定节假日查询 |
| `get_packing_list` | 生成出行打包清单 |
| `search_user_knowledge_base` | 用户知识库检索 |
| `send_email_content` | 发送邮件 |
| `recommend_recipe` | 菜谱推荐 |

---

## 项目结构

```
Link/
├── backend/                      # FastAPI 后端
│   ├── app/
│   │   ├── main.py               # FastAPI 应用入口
│   │   ├── database.py           # SQLAlchemy 数据库初始化
│   │   ├── api/                  # API 路由
│   │   │   ├── auth.py           # 认证接口
│   │   │   ├── chat.py           # 对话接口（SSE 流式）
│   │   │   ├── kb.py             # 知识库接口
│   │   │   ├── profile.py        # 个人中心接口
│   │   │   ├── stt.py            # 语音识别接口
│   │   │   ├── tools.py          # 工具列表接口
│   │   │   ├── image_gen.py      # 图片生成接口
│   │   │   ├── video_gen.py      # 视频生成接口
│   │   │   ├── video_script.py   # 视频脚本接口
│   │   │   ├── recipe.py         # 菜谱推荐接口
│   │   │   └── v1/               # API 版本路由聚合
│   │   ├── core/
│   │   │   └── config.py         # 配置管理（pydantic-settings）
│   │   ├── models/               # SQLAlchemy ORM 模型
│   │   │   ├── user.py
│   │   │   ├── conversation.py
│   │   │   ├── knowledge_base.py
│   │   │   └── verification_code.py
│   │   ├── schemas/              # Pydantic 请求/响应 Schema
│   │   │   ├── auth.py
│   │   │   ├── chat.py
│   │   │   ├── kb.py
│   │   │   └── recipe.py
│   │   ├── services/             # 业务逻辑层
│   │   │   ├── agent_service.py  # AI Agent 服务（核心）
│   │   │   ├── auth_service.py   # 认证业务逻辑
│   │   │   ├── email_service.py  # 邮件发送服务
│   │   │   └── recipe_service.py # 菜谱推荐服务
│   │   ├── tools/                # Agent 工具
│   │   │   ├── builtin_tools.py  # 内置工具
│   │   │   ├── search_tools.py   # 联网搜索工具
│   │   │   ├── recipe_tool.py    # 菜谱推荐工具
│   │   │   └── mcp_adapter.py    # MCP 客户端适配器
│   │   ├── kb/                   # 知识库模块
│   │   │   └── retriever.py      # Milvus 检索
│   │   └── middleware/
│   │       └── auth_middleware.py # JWT 认证中间件
│   ├── uploads/                  # PDF 上传目录
│   ├── requirements.txt          # Python 依赖
│   ├── .env                      # 环境变量配置
│   └── test_rag.py               # RAG 测试脚本
├── frontend/                     # React 前端
│   ├── src/
│   │   ├── main.tsx              # 应用入口
│   │   ├── App.tsx               # 路由配置
│   │   ├── api/
│   │   │   └── index.ts          # API 请求封装
│   │   ├── components/
│   │   │   ├── ChatBubble.tsx    # 聊天气泡组件
│   │   │   ├── ReactMarkdown.tsx # Markdown 渲染组件
│   │   │   └── ToolCallPanel.tsx # 工具调用面板
│   │   ├── pages/
│   │   │   ├── LoginPage.tsx     # 登录页
│   │   │   ├── RegisterPage.tsx  # 注册页
│   │   │   ├── ChatPage.tsx      # 对话主页
│   │   │   ├── KnowledgeBasePage.tsx  # 知识库管理
│   │   │   ├── ImageGenerationPage.tsx # 图片生成
│   │   │   ├── VideoGenerationPage.tsx # 视频生成
│   │   │   └── ProfilePage.tsx   # 个人中心
│   │   ├── stores/
│   │   │   ├── authStore.ts      # 认证状态
│   │   │   └── chatStore.ts      # 对话状态
│   │   └── styles/
│   │       └── global.css        # 全局样式
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   └── tsconfig.json
├── docs/                         # 功能文档
│   ├── 文生图.md
│   ├── 图像编辑.md
│   ├── 图生视频.md
│   └── 百度优选mcp.md
├── 原项目/                        # 原 Streamlit 版本（已归档）
└── FastAPI_React复刻方案.md        # 迁移方案文档
```

---

## 环境要求

### 后端

- Python >= 3.12
- Ollama（用于本地嵌入模型，默认端口 11434）
- Milvus（向量数据库，默认端口 19530）

### 前端

- Node.js >= 18
- npm >= 9

---

## 快速开始

### 1. 克隆项目

```bash
git clone <repo-url>
cd Link
```

### 2. 启动依赖服务

```bash
# 启动 Ollama 并拉取嵌入模型
ollama pull qwen3-embedding:0.6b

# 启动 Milvus（Docker 方式）
docker run -d --name milvus-standalone \
  -p 19530:19530 \
  -p 9091:9091 \
  milvusdb/milvus:latest
```

### 3. 配置后端

```bash
cd backend

# 创建虚拟环境
python -m venv .venv
.venv\Scripts\activate   # Windows
# source .venv/bin/activate  # macOS/Linux

# 安装依赖
pip install -r requirements.txt

# 配置环境变量（编辑 .env 文件）
# 必须配置 DASHSCOPE_API_KEY（通义千问 API Key）
# 可选配置 MCP 服务 URL 等
```

`.env` 关键配置项：

```env
DASHSCOPE_API_KEY=你的通义千问APIKey
MILVUS_URI=http://localhost:19530
MILVUS_EMBEDDING_MODEL=qwen3-embedding:0.6b
JWT_SECRET_KEY=修改为随机字符串
QQ_EMAIL_SENDER=你的QQ邮箱
QQ_EMAIL_AUTH_CODE=QQ邮箱授权码
```

### 4. 启动后端

```bash
cd backend
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

后端启动后可访问：
- API 文档：http://localhost:8000/docs
- 健康检查：http://localhost:8000/health

### 5. 配置并启动前端

```bash
cd frontend

# 安装依赖
npm install

# 配置环境变量（编辑 .env）
echo "VITE_API_BASE_URL=http://localhost:8000/api/v1" > .env

# 启动开发服务器
npm run dev
```

前端启动后访问：http://localhost:5173

---

## API 接口概览

所有接口前缀：`/api/v1`

### 认证 `/api/v1/auth`

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/auth/register` | 用户注册 |
| POST | `/auth/send-code` | 发送验证码 |
| POST | `/auth/login` | 用户登录 |
| POST | `/auth/logout` | 退出登录 |
| GET | `/auth/me` | 获取当前用户信息 |

### 对话 `/api/v1/chat`

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/chat` | 发送消息（SSE 流式响应） |
| GET | `/chat/threads` | 获取对话列表 |
| GET | `/chat/threads/{id}` | 获取对话历史 |

### 知识库 `/api/v1/kb`

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/kb/upload` | 上传 PDF 文档 |
| GET | `/kb/files` | 获取文件列表 |
| DELETE | `/kb/files/{id}` | 删除文件 |

### 图片生成 `/api/v1/image`

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/image/text-to-image` | 文生图 |
| POST | `/image/edit` | 图像编辑 |

### 视频生成 `/api/v1/video`

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/video/image-to-video` | 图生视频 |
| POST | `/video/script` | 视频脚本生成 |

### 其他

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/recipe/recommend` | 菜谱推荐 |
| POST | `/stt/recognize` | 语音转文字 |
| GET | `/tools` | 获取可用工具列表 |
| GET | `/profile` | 获取个人信息 |
| PUT | `/profile` | 更新个人信息 |

---

## 配置说明

### 支持的 AI 模型

在对话设置中可选择以下模型：

| 模型标识 | 实际模型 |
|---------|---------|
| `qwen3.7-max` | Qwen3.7-max |
| `qwen3.6-plus` | Qwen3.6-plus |
| `kimi-k2.6` | Kimi K2.6 |
| `deepseek-v4-pro` | DeepSeek V4 Pro |

### MCP 服务配置

MCP 工具按需加载，在 `.env` 中配置对应服务的 URL 和认证信息即可启用：

```env
AMAP_MCP_URL=             # 高德地图 MCP 地址
TRAIN_MCP_URL=            # 12306 MCP 地址
HOTEL_MCP_URL=            # 酒店 MCP 地址
HOTEL_MCP_AUTH=           # 酒店 MCP 认证
FLIGHT_MCP_URL=           # 机票 MCP 地址
FLIGHT_MCP_AUTH=          # 机票 MCP 认证
BAIDU_MALL_MCP_KEY=       # 百度优选 MCP Key
BAIDU_MALL_CPS_KEY=       # 百度优选 CPS Key
DIDI_API_KEY=             # 滴滴 API Key
DIDI_MCP_URL=             # 滴滴 MCP 地址
PARCEL_MCP_URL=           # 快递 MCP 地址
```

---

## 项目背景

本项目最初基于 Streamlit 构建，采用单文件单体架构。现已迁移至 FastAPI + React 前后端分离架构，以获得更好的可维护性、可扩展性和用户体验。详细迁移方案见 `FastAPI_React复刻方案.md`。
