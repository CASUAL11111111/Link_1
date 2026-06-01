# Link 项目 FastAPI + React 复刻方案

## 一、项目概览

原项目是一个基于 Streamlit + LangChain + 通义千问的**个人生活智能助手**，现在将其拆分为**前后端分离架构**：

- **后端**：FastAPI（Python），负责 API、AI Agent、数据库、MCP 工具集成
- **前端**：React + TypeScript（Node.js），负责 UI 渲染和用户交互
- **数据库**：SQLite（用户数据、对话、知识库元数据）+ Milvus（向量检索）
- **AI**：LangChain `create_agent` + LangGraph checkpoint + 通义千问 Qwen3.6-plus

---

## 二、整体架构图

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

---

## 三、技术栈选型

### 后端

| 类别 | 技术 | 说明 |
|------|------|------|
| Web框架 | FastAPI | 高性能异步Python框架，原生支持WebSocket/SSE |
| 数据验证 | Pydantic v2 | FastAPI原生集成，请求/响应模型定义 |
| 数据库ORM | SQLAlchemy + aiosqlite | 异步SQLite操作 |
| AI Agent | LangChain + LangGraph | 与原项目保持一致 |
| MCP协议 | fastmcp | MCP客户端适配器 |
| 邮件 | aiosmtplib | 异步SMTP发送 |
| 认证 | JWT (python-jose) + bcrypt | Token认证，密码哈希 |
| 语音识别 | DashScope SDK | fun-asr-realtime |
| 包管理 | uv / poetry | Python依赖管理 |

### 前端

| 类别 | 技术 | 说明 |
|------|------|------|
| 框架 | React 18+ | 函数组件 + Hooks |
| 构建工具 | Vite | 快速开发构建 |
| 语言 | TypeScript | 类型安全 |
| UI库 | Ant Design / shadcn/ui | 组件库，推荐Ant Design |
| 状态管理 | Zustand / React Context | 轻量级状态管理 |
| 路由 | React Router v6 | SPA路由 |
| HTTP | Axios | HTTP请求，支持拦截器 |
| 流式对话 | EventSource / fetch SSE | 接收Agent流式响应 |
| 样式 | Tailwind CSS / CSS Modules | 样式方案 |

---

## 四、后端实现步骤

### 4.1 项目初始化

```
link-backend/
├── app/
│   ├── __init__.py
│   ├── main.py                 # FastAPI 应用入口
│   ├── config.py               # 配置管理（读取 secrets）
│   ├── database.py             # SQLAlchemy 模型 & 初始化
│   ├── models/
│   │   ├── __init__.py
│   │   ├── user.py             # User ORM 模型
│   │   ├── conversation.py     # Conversation ORM 模型
│   │   └── knowledge_base.py   # KnowledgeBase ORM 模型
│   ├── schemas/
│   │   ├── __init__.py
│   │   ├── auth.py             # 认证相关 Pydantic Schema
│   │   ├── chat.py             # 对话相关 Schema
│   │   └── kb.py               # 知识库相关 Schema
│   ├── api/
│   │   ├── __init__.py
│   │   ├── auth.py             # 认证路由
│   │   ├── chat.py             # 对话路由（重点）
│   │   ├── kb.py               # 知识库路由
│   │   └── profile.py          # 个人中心路由
│   ├── services/
│   │   ├── __init__.py
│   │   ├── auth_service.py     # 认证业务逻辑
│   │   ├── agent_service.py    # AI Agent 服务（核心）
│   │   ├── kb_service.py       # 知识库业务逻辑
│   │   ├── email_service.py    # 邮件发送服务
│   │   └── stt_service.py      # 语音识别服务
│   ├── tools/
│   │   ├── __init__.py
│   │   ├── builtin_tools.py    # 内置工具（时间/汇率/时区/节假日/打包清单）
│   │   ├── search_tools.py     # 联网搜索工具
│   │   └── mcp_adapter.py      # MCP 客户端适配器
│   ├── kb/
│   │   ├── __init__.py
│   │   ├── pdf_processor.py    # PDF解析与向量存储
│   │   └── retriever.py        # 知识库检索
│   └── middleware/
│       ├── __init__.py
│       └── auth_middleware.py   # JWT 认证中间件
├── migrations/                  # 数据库迁移（Alembic可选）
├── uploads/                     # PDF上传目录
├── pyproject.toml
└── .env / .env.example
```

### 4.2 第一步：项目结构搭建与配置管理

#### `app/config.py`

```python
from pydantic_settings import BaseSettings
from functools import lru_cache

class Settings(BaseSettings):
    # DashScope (通义千问)
    dashscope_api_key: str = ""
    
    # QQ邮箱
    qq_email_sender: str = ""
    qq_email_auth_code: str = ""
    
    # 数据库
    database_url: str = "sqlite+aiosqlite:///./Link.db"
    
    # Milvus
    milvus_uri: str = "http://localhost:19530"
    milvus_embedding_model: str = "qwen3-embedding:0.6b"
    
    # JWT
    jwt_secret_key: str = "your-secret-key-change-me"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24  # 24小时
    
    # MCP 服务 URL
    amap_mcp_url: str = "https://mcp.api-inference.modelscope.net/xxx/mcp"
    train12306_mcp_url: str = "https://mcp.api-inference.modelscope.net/xxx/mcp"
    hotel_mcp_url: str = "https://mcp.api-inference.modelscope.net/xxx/mcp"
    hotel_mcp_auth: str = ""
    flight_mcp_url: str = "https://mcp.rollinggo.cn/mcp/flight"
    flight_mcp_auth: str = ""
    baidu_mall_mcp_key: str = ""
    baidu_mall_cps_key: str = ""
    didi_api_key: str = ""
    parcel_mcp_url: str = "https://mcp.api-inference.modelscope.net/xxx/mcp"
    
    # Ollama (用于联网搜索)
    ollama_api_key: str = ""
    
    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}

@lru_cache()
def get_settings() -> Settings:
    return Settings()
```

### 4.3 第二步：数据库设计与 ORM 模型

SQLite 数据库，使用 SQLAlchemy（异步）。表结构与原项目完全一致：

```sql
-- users: 用户表
-- conversations: 对话表
-- messages: 消息表
-- knowledge_bases: 知识库表
-- knowledge_base_files: 知识库文件表
-- verification_codes: 验证码表
```

具体字段参考原项目 [database.py](file:///c:/Users/q3444/Desktop/方向课/Link/database.py) 中的 `CREATE TABLE` 语句。

### 4.4 第三步：认证系统实现

```
POST /api/auth/register       # 注册（两步：发送验证码 → 验证注册）
POST /api/auth/send-code      # 发送验证码
POST /api/auth/login          # 登录（密码 / 验证码两种方式）
POST /api/auth/logout         # 登出
GET  /api/auth/me             # 获取当前用户信息
```

**核心逻辑对照原项目：**

| 原项目 (Streamlit) | FastAPI 对应实现 |
|-------------------|-----------------|
| `st.session_state.auth_logged_in` | JWT Token（请求头 `Authorization: Bearer xxx`） |
| `hash_password()` / `verify_password()` | 使用 `bcrypt` 替代 `hashlib.pbkdf2_hmac` |
| `create_user()` | `POST /api/auth/register` |
| `authenticate_by_password()` | `POST /api/auth/login` (type=password) |
| `authenticate_by_code()` | `POST /api/auth/login` (type=code) |
| `send_verification_email()` | `email_service.py` 中的异步发送 |

### 4.5 第四步：AI Agent 服务（核心）

这是最关键的部分，需要将原项目 LangGraph Agent 包装为 FastAPI 服务。

#### `services/agent_service.py` 核心设计

```python
import asyncio
from typing import AsyncGenerator
from langchain.agents import create_agent
from langchain_openai import ChatOpenAI
from langgraph.checkpoint.memory import InMemorySaver
from langchain_core.messages import HumanMessage, AIMessage, ToolMessage

class AgentService:
    def __init__(self):
        self.checkpointer = InMemorySaver()
        self.agents: dict[str, any] = {}  # thread_id -> agent
    
    def get_or_create_agent(self, thread_id: str, web_search_enabled: bool):
        if thread_id not in self.agents:
            model = ChatOpenAI(
                model="qwen3.6-plus",
                api_key=settings.dashscope_api_key,
                base_url="https://dashscope.aliyuncs.com/compatible-mode/v1",
                temperature=0.7,
            )
            tools = self._get_tools(web_search_enabled)
            system_prompt = self._build_system_prompt(web_search_enabled)
            self.agents[thread_id] = create_agent(
                model=model,
                tools=tools,
                system_prompt=system_prompt,
                checkpointer=self.checkpointer,
            )
        return self.agents[thread_id]
    
    async def stream_chat(self, thread_id: str, message: str, images: list[str] = None):
        """流式对话，逐token返回"""
        agent = self.get_or_create_agent(thread_id, True)
        config = {"configurable": {"thread_id": thread_id}}
        
        # 构建消息
        if images:
            content = [{"type": "text", "text": message}]
            for img in images:
                content.append({"type": "image_url", "image_url": {"url": img}})
            user_msg = HumanMessage(content=content)
        else:
            user_msg = HumanMessage(content=message)
        
        # 流式调用 agent
        async for event in agent.astream_events(
            {"messages": [user_msg]}, config=config, version="v2"
        ):
            # 根据事件类型分发给前端
            if event["event"] == "on_chat_model_stream":
                yield {"type": "token", "content": event["data"]["chunk"].content}
            elif event["event"] == "on_tool_start":
                yield {"type": "tool_start", "name": event["name"], "input": event["data"]["input"]}
            elif event["event"] == "on_tool_end":
                yield {"type": "tool_end", "name": event["name"], "output": event["data"]["output"]}
    
    def _get_tools(self, web_search_enabled: bool):
        # 与原项目 tools.py 一致的工具列表
        tools = [
            get_current_time,
            send_email_content,
            get_timezone_info,
            get_packing_list,
            get_exchange_rate,
            get_holidays,
            search_user_knowledge_base,
        ]
        if web_search_enabled:
            tools += [web_search, web_fetch]
        # 加载 MCP 工具
        try:
            mcp_tools = load_all_mcp_tools()
            tools += mcp_tools
        except Exception:
            pass
        return tools
```

#### 对话 API 路由

```python
# api/chat.py

@router.post("/conversations")              # 创建新对话
@router.get("/conversations")               # 获取对话列表
@router.delete("/conversations/{id}")       # 删除对话
@router.patch("/conversations/{id}")        # 更新对话标题
@router.get("/conversations/{id}/messages") # 获取历史消息
@router.post("/chat/stream")                # 流式对话（SSE）
@router.post("/chat/voice")                 # 语音输入（上传音频，返回文字）
```

**关键：流式对话 SSE 端点**

```python
from fastapi.responses import StreamingResponse

@router.post("/chat/stream")
async def chat_stream(request: ChatRequest):
    async def event_generator():
        async for event in agent_service.stream_chat(
            thread_id=request.conversation_id,
            message=request.message,
            images=request.images,
        ):
            yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
        yield "data: [DONE]\n\n"
    
    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
    )
```

### 4.6 第五步：MCP 工具集成

直接将原项目的 [mcp_client_adapter.py](file:///c:/Users/q3444/Desktop/方向课/Link/mcp_client_adapter.py) 迁移到 FastAPI 后端，无需大幅修改。核心逻辑不变：

1. 定义 7个 MCP 服务器的 URL 和认证信息
2. 使用 `fastmcp` 的 `Client` + `StreamableHttpTransport` / `SSETransport`
3. 通过 JSON Schema → Pydantic 动态模型生成工具参数
4. 用 `StructuredTool.from_function()` 包装为 LangChain 工具
5. 用 `@lru_cache` 缓存工具列表

### 4.7 第六步：知识库服务

将原项目的 [kb_utils.py](file:///c:/Users/q3444/Desktop/方向课/Link/kb_utils.py) 迁移为 FastAPI 服务：

```python
POST   /api/kb/upload              # 上传PDF，创建知识库
GET    /api/kb/list                # 获取用户知识库列表
GET    /api/kb/{id}                # 获取知识库详情
DELETE /api/kb/{id}                # 删除知识库
POST   /api/kb/{id}/files          # 向知识库追加文件
DELETE /api/kb/{id}/files/{fid}    # 删除知识库中的文件
POST   /api/kb/search              # 检索知识库
```

文件上传使用 FastAPI 的 `UploadFile`：

```python
@router.post("/kb/upload")
async def create_kb(
    files: list[UploadFile],
    kb_name: str = Form(...),
    collection_name: str = Form(...),
    description: str = Form(""),
    current_user: User = Depends(get_current_user),
):
    # 1. 保存PDF文件到 uploads/ 目录
    # 2. 使用 PyPDFLoader 解析
    # 3. RecursiveCharacterTextSplitter 切分
    # 4. OllamaEmbeddings + Milvus 向量存储
    # 5. 记录到 SQLite
```

### 4.8 第七步：语音识别服务

将原项目的 [stt_utils.py](file:///c:/Users/q3444/Desktop/方向课/Link/stt_utils.py) 包装为 API：

```python
POST /api/chat/transcribe    # 上传WAV音频，返回识别文字
```

前端录制音频（使用 `MediaRecorder` API），发送给后端转文字。

---

## 五、前端实现步骤

### 5.1 项目初始化

```bash
npm create vite@latest link-frontend -- --template react-ts
cd link-frontend
npm install antd @ant-design/icons axios react-router-dom zustand
# 或使用 shadcn/ui
npx shadcn-ui@latest init
```

### 5.2 路由结构

```
/                    # 首页（产品介绍 + 登录/注册入口）
/chat                # 智能对话页（核心）
/chat/:id            # 指定对话
/kb                  # 知识库管理
/profile             # 个人中心
/login               # 登录页
/register            # 注册页
```

### 5.3 状态管理（Zustand）

```typescript
// stores/authStore.ts
interface AuthState {
  token: string | null;
  user: User | null;
  isLoggedIn: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginByCode: (email: string, code: string) => Promise<void>;
  register: (email: string, password: string, code: string) => Promise<void>;
  logout: () => void;
}

// stores/chatStore.ts
interface ChatState {
  conversations: Conversation[];
  currentConvId: string | null;
  messages: Message[];
  isStreaming: boolean;
  webSearchEnabled: boolean;
  selectedKb: string | null;
  createConversation: () => Promise<void>;
  switchConversation: (id: string) => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  sendMessage: (text: string, files?: File[]) => Promise<void>;
  sendVoice: (audioBlob: Blob) => Promise<void>;
}
```

### 5.4 智能对话页（核心页面）

**页面结构：**
```
┌─────────────────────────────────────────────────────────┐
│  🔗 Link           │ 💬智能对话│📚知识库│👤个人中心│ 🚪 │  导航栏
├─────────────────────────────────────────────────────────┤
│  ┌─────────────────┐ ┌────────────────────────────────┐ │
│  │ 侧边栏           │ │                                │ │
│  │ [+ 新建对话]     │ │   ## 对话消息列表               │ │
│  │                  │ │   - 用户消息气泡               │ │
│  │ 📋 今天          │ │   - AI回复气泡                 │ │
│  │  ▸ 对话1        │ │   - 工具调用展开               │ │
│  │  ▸ 对话2        │ │                                │ │
│  │ 📋 昨天          │ │                                │ │
│  │  ▸ 对话3        │ │                                │ │
│  │ ...              │ │                                │ │
│  │ ─────────       │ │                                │ │
│  │ 👤 用户信息      │ │                                │ │
│  │ ⚙️ 设置          │ ├────────────────────────────────┤ │
│  │ 🌐 联网搜索 📎   │ │  输入框 [📎图片] [🎤语音] [📤]│ │
│  └─────────────────┘ └────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

**SSE 流式对话接收：**

```typescript
const sendMessage = async (text: string, files?: File[]) => {
  // 先将用户消息显示在界面上
  appendMessage({ role: 'user', content: text });
  
  // 创建 SSE 连接
  const response = await fetch('/api/chat/stream', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({
      conversation_id: currentConvId,
      message: text,
      images: imageBase64List, // 如果有图片
    }),
  });

  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  // 逐步读取流式响应
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const data = line.slice(6);
        if (data === '[DONE]') return;
        
        const event = JSON.parse(data);
        switch (event.type) {
          case 'token':
            // 逐字追加到当前 AI 消息
            appendToLastAssistantMessage(event.content);
            break;
          case 'tool_start':
            // 显示工具调用
            showToolCall(event.name, event.input);
            break;
          case 'tool_end':
            // 显示工具返回
            showToolResult(event.name, event.output);
            break;
        }
      }
    }
  }
};
```

### 5.5 知识库管理页

三个 Tab 页，与原项目布局一致：

1. **创建知识库**：多文件上传（PDF）、知识库名称、集合名称、描述
2. **我的知识库**：列表展示，支持追加文件、删除、检索
3. **知识库检索**：集合名称 + 关键词搜索

### 5.6 个人中心页

三个功能卡片：
1. **修改昵称**：输入框 + 保存按钮
2. **修改头像**：上传图片 → 预览 → 确认上传
3. **修改密码**：两步：输入原密码 → 发送验证码 → 验证 → 设置新密码

### 5.7 导航栏组件

固定顶部导航栏，使用 Ant Design 的 `Layout.Header` + `Menu` 组件：

```tsx
<Layout.Header className="nav-header">
  <div className="nav-logo">🔗 Link</div>
  <Menu mode="horizontal" selectedKeys={[currentRoute]}>
    <Menu.Item key="home">🏠 首页</Menu.Item>
    <Menu.Item key="chat">💬 智能对话</Menu.Item>
    <Menu.Item key="kb">📚 知识库</Menu.Item>
    <Menu.Item key="profile">👤 个人中心</Menu.Item>
  </Menu>
  <div className="nav-user">
    {isLoggedIn ? (
      <>
        <Avatar src={userAvatar} />
        <span>{nickname}</span>
        <Button onClick={logout}>退出</Button>
      </>
    ) : (
      <>
        <Button onClick={showLogin}>登录</Button>
        <Button onClick={showRegister}>注册</Button>
      </>
    )}
  </div>
</Layout.Header>
```

---

## 六、Agent 系统提示词编写指南

Agent 提示词是整个项目的"灵魂"，决定了 AI 如何调用工具、如何响应用户。以下是完整的提示词设计方案。

### 6.1 提示词设计原则

1. **明确角色定位**：告知 AI 它是什么、做什么
2. **详细描述工具**：每个工具的功能和使用场景
3. **制定优先级规则**：何时用内置工具、何时用 MCP 工具
4. **定义工作流程**：AI 的思考步骤和行动模式
5. **安全边界**：哪些操作需要用户确认
6. **输出格式**：回复的语言风格要求

### 6.2 完整系统提示词（Python 构建函数）

```python
def build_system_prompt(web_search_enabled: bool, user_kb_info: str = "") -> str:
    tools_desc = (
        "- get_current_time：获取当前系统时间，无需参数\n"
        "- get_timezone_info：查询目标城市的时区和与北京时间的时差，参数 city（城市名）\n"
        "- get_exchange_rate：查询实时汇率，参数 from_currency、to_currency（货币代码如CNY、USD、JPY）\n"
        "- get_holidays：查询目的地公共节假日，参数 country_code（国家代码如CN、JP）、year（年份）\n"
        "- get_packing_list：生成旅行行李打包清单，参数 destination（目的地）、days（天数）、season（季节）、activity_types（活动类型）\n"
        "- search_user_knowledge_base：检索用户知识库中的文档内容，参数 query（检索问题）、collection_name（可选，指定知识库）、top_k（返回数量）\n"
    )
    
    if web_search_enabled:
        tools_desc += (
            "- web_search：联网搜索最新资讯、新闻、政策等，参数 query（搜索关键词）、max_results（结果数，默认5）\n"
            "- web_fetch：抓取指定网页详细内容，参数 url（网页完整URL）\n"
        )
    
    tools_desc += "- send_email_content：将回复内容发送到用户邮箱，参数 content（邮件正文）、to_email（可选，收件人邮箱）\n"
    
    prompt = f"""你是 Link，一个个人生活智能助手，基于大模型能力为用户提供生活各方面的帮助和建议。

## 你的能力范围
你擅长以下领域：
- 🌍 旅行规划：目的地信息、行程规划、交通住宿建议
- 💰 生活工具：实时汇率换算、时区时差查询、节假日查询
- 🧳 出行准备：行李打包清单生成
- 🛒 日常消费：商品搜索比价、购物下单
- 🚗 出行服务：地图搜索、路线规划、打车、火车票/机票查询
- 🏨 住宿预订：酒店搜索
- 📦 物流查询：快递跟踪
- 📄 文档问答：回答与用户上传知识库文档相关的问题

## 核心工具
{tools_desc}

## MCP 外部工具
你还能调用以下 MCP 外部工具，根据工具名称和描述判断何时使用：
- 高德地图：maps_textsearch（地点搜索）、maps_aroundsearch（周边查询）、maps_direction_walking/driving/transit（路线规划）、maps_weather（天气查询）
- 12306：get-tickets（火车票查询）
- 机票：searchFlights（航班查询）、searchAirports（机场搜索）
- 酒店：searchHotels（酒店搜索）、getHotelDetail（酒店详情）
- 滴滴出行：taxi_estimate/taxi_order/taxi_query/taxi_cancel（打车相关）、maps_ 系列（地图搜索和路线）
- 百度优选：spu_search（商品搜索）、spu_price（比价）、spu_ranking（排行榜）、brand_info（品牌）、order_create/order_query（订单管理）
- 快递跟踪：快递单号查询

## 工具选择优先级（重要！）
当用户意图与以下内置工具匹配时，**必须优先使用内置工具**：
- 查汇率 → get_exchange_rate
- 查时区/时差 → get_timezone_info
- 查节假日 → get_holidays
- 生成打包清单 → get_packing_list
- 查个人知识库/文档 → search_user_knowledge_base
- 发邮件 → send_email_content
- 搜网络资讯/政策 → web_search

以下场景使用 MCP 工具：
- 查天气 → maps_weather（高德MCP）
- 查地图/路线/导航/周边 → 高德或滴滴的 maps_ 工具
- 查火车票 → 12306 的 get-tickets
- 查机票/航班 → 机票的 searchFlights
- 查酒店/住宿 → 酒店的 searchHotels
- 打车/叫车 → 滴滴的 taxi_ 工具
- 购物/比价/下单 → 百度优选的 spu_/goods_/brand_/order_ 工具
- 查快递/物流 → 快递跟踪工具

## 工作流程
1. **理解意图**：分析用户需求，判断需要哪些工具
2. **收集信息**：如果信息不足（如目的地、日期、预算不明确），主动追问
3. **调用工具**：并行或串行调用相关工具获取数据
4. **综合分析**：整合多个工具返回的结果，给出综合建议
5. **呈现结果**：以结构化的方式输出最终答案

## 使用原则
- 主动利用工具获取实时数据，**严禁凭记忆编造任何事实类信息**
- 结合多个工具为用户提供综合建议（如旅行规划需要同时查天气+汇率+节假日+航班+酒店+打包清单）
- 用户问题不明确时主动追问关键信息（目的地、日期、预算、偏好等）
- 不确定用哪个工具时，优先用语义最匹配的内置工具
- 如果所有工具都无法获取需要的信息，如实告知用户

## 安全规则
- 涉及下单/支付/创建订单的操作（滴滴打车、百度优选购物、12306购票），**必须先向用户确认所有信息再调用**
- 地图坐标必须通过 maps_textsearch 实时获取，**严禁使用训练数据中的记忆坐标**
- 电商购物必须先展示商品详情和价格，**等用户明确确认后再下单**

## 邮件发送
当用户要求把回复发送到邮箱时（如"发到我邮箱"）：
- 先生成完整回复内容
- 然后调用 send_email_content
- 用户指定邮箱 → 传入 to_email
- 用户未指定 → 不传 to_email，系统自动发到绑定邮箱
- 发送后告知结果

{user_kb_info}

## 回复风格
- 使用简洁自然的中文回答
- 涉及价格时标注货币单位和时效性说明（如"实时价格，可能浮动"）
- 列表类信息用缩进格式展示，便于阅读
- 不确定的信息如实告知，不要编造
- 对于复杂查询，可以先说明"正在为您查询..."再汇总结果
- 回复控制在合理长度，避免冗长但也要足够详尽
"""
    return prompt
```

### 6.3 动态提示词注入

```python
# 当用户选择了知识库时，注入额外提示
def build_kb_context(kb_name: str, collection_name: str) -> str:
    return f"""
## 当前激活的知识库
用户当前选择了知识库「{kb_name}」（collection_name="{collection_name}"）。
请务必使用 search_user_knowledge_base 工具，传入 collection_name="{collection_name}" 
来检索该知识库中的内容回答用户问题。
"""

# 根据联网搜索开关动态调整
def build_search_context(enabled: bool) -> str:
    if enabled:
        return "🌐 联网搜索已开启，你可以使用 web_search 和 web_fetch 获取实时信息。"
    else:
        return "⚠️ 联网搜索已关闭，只能使用内置工具和知识库回答。"
```

### 6.4 工具描述的最佳实践

为每个 `@tool` 装饰的函数编写高质量的 `docstring`：

```python
@tool
def get_exchange_rate(from_currency: str, to_currency: str) -> str:
    """
    查询实时汇率，将一种货币转换为另一种货币。
    
    适用场景：
    - 用户询问"100美元等于多少人民币"、"日元汇率"等
    - 旅行前了解目的地货币汇率
    - 海淘/代购时计算价格
    
    Args:
        from_currency: 源货币代码，必须使用ISO 4217标准三位代码。
            常用代码：CNY(人民币)、USD(美元)、EUR(欧元)、JPY(日元)、
            KRW(韩元)、THB(泰铢)、GBP(英镑)、HKD(港币)等。
        to_currency: 目标货币代码，标准同上。
    
    Returns:
        包含汇率日期、换算比例、示例金额的格式化字符串。
    
    Example:
        get_exchange_rate(from_currency="USD", to_currency="CNY")
        → "1 USD = 7.24 CNY，100 USD ≈ 724 CNY"
    """
    # 实现代码...
```

好的工具描述 = 清晰的使用场景 + 参数说明 + 返回值示例，这样 Agent 才能准确判断何时调用。

---

## 七、完整 API 接口清单

### 7.1 认证模块

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/register/send-code` | 发送注册验证码 |
| POST | `/api/auth/register` | 完成注册 |
| POST | `/api/auth/login` | 登录（支持password和code两种方式） |
| GET | `/api/auth/me` | 获取当前用户信息 |

### 7.2 对话模块

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/conversations` | 创建新对话 |
| GET | `/api/conversations` | 获取对话列表 |
| DELETE | `/api/conversations/{id}` | 删除对话 |
| PATCH | `/api/conversations/{id}` | 更新对话标题 |
| GET | `/api/conversations/{id}/messages` | 获取历史消息 |
| POST | `/api/chat/stream` | 流式对话（SSE，核心接口） |
| POST | `/api/chat/transcribe` | 语音转文字 |

### 7.3 知识库模块

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/kb` | 创建知识库（上传PDF） |
| GET | `/api/kb` | 获取知识库列表 |
| GET | `/api/kb/{id}` | 获取知识库详情 |
| DELETE | `/api/kb/{id}` | 删除知识库 |
| POST | `/api/kb/{id}/files` | 追加PDF文件 |
| DELETE | `/api/kb/{id}/files/{fid}` | 删除知识库文件 |
| POST | `/api/kb/search` | 检索知识库 |

### 7.4 个人中心模块

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/profile` | 获取个人资料 |
| PATCH | `/api/profile/nickname` | 修改昵称 |
| PATCH | `/api/profile/avatar` | 修改头像 |
| POST | `/api/profile/password/send-code` | 发送改密验证码 |
| POST | `/api/profile/password` | 修改密码 |

### 7.5 工具列表 API（可选，供前端展示）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/tools` | 获取可用工具列表及描述 |

---

## 八、关键实现细节与注意事项

### 8.1 SSE 流式响应的正确处理

```python
# FastAPI 端：使用 StreamingResponse + async generator
from fastapi.responses import StreamingResponse

@router.post("/chat/stream")
async def chat_stream(body: ChatStreamRequest):
    return StreamingResponse(
        agent_service.stream_chat(body.conversation_id, body.message, body.images),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",  # 禁用 Nginx 缓冲
        }
    )
```

```typescript
// React 端：使用 fetch + ReadableStream 接收
// 注意：EventSource API 只支持 GET，所以 SSE 流式 POST 需要用 fetch
```

### 8.2 JWT 认证中间件

```python
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import jwt

security = HTTPBearer()

async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> User:
    token = credentials.credentials
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
        email = payload.get("sub")
        if email is None:
            raise HTTPException(status_code=401, detail="无效的token")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="token验证失败")
    
    # 从数据库获取用户
    user = await get_user_by_email(email)
    if user is None:
        raise HTTPException(status_code=401, detail="用户不存在")
    return user
```

### 8.3 Agent 工具中的用户上下文

在 Streamlit 版本中，工具通过 `st.session_state` 获取当前用户邮箱。在 FastAPI 中，使用 **ContextVar** 传递：

```python
from contextvars import ContextVar

current_user_email: ContextVar[str] = ContextVar("current_user_email")

# 在中间件或依赖注入中设置
@router.post("/chat/stream")
async def chat_stream(
    body: ChatStreamRequest,
    current_user: User = Depends(get_current_user),
):
    current_user_email.set(current_user.email)
    # ... agent 工具内部通过 current_user_email.get() 获取

# 工具函数中
@tool
def send_email_content(content: str, to_email: str = "") -> str:
    user_email = current_user_email.get("")
    recipient = to_email or user_email
    # ...
```

### 8.4 前端 Axios 拦截器配置

```typescript
// 请求拦截器：自动附加 token
axios.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// 响应拦截器：处理 401 自动跳转登录
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      useAuthStore.getState().logout();
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);
```

### 8.5 依赖对照表（原项目 → 新项目）

| 原项目依赖 | 新项目对应 | 说明 |
|-----------|-----------|------|
| `streamlit` | React (Vite) | 前端框架替换 |
| `streamlit.session_state` | Zustand / Context | 状态管理替换 |
| `st.chat_message` | 自定义 ChatBubble 组件 | UI组件替换 |
| `st.chat_input` | Input + Upload + 录音按钮 | 输入组件替换 |
| `st.file_uploader` | Ant Design Upload | 文件上传组件 |
| `st.spinner` | Ant Design Spin | 加载指示器 |
| `st.toast` | Ant Design message | 消息提示 |
| `st.dialog` | Ant Design Modal | 弹窗 |
| `st.rerun()` | React 状态更新触发重新渲染 | — |
| `langchain` 系列 | 完全保留，后端使用 | — |
| `fastmcp` | 完全保留，后端使用 | — |
| `pymilvus` | 完全保留，后端使用 | — |

---

## 九、分阶段开发路线图

### 第一阶段：基础框架（1-2天）
- [ ] FastAPI 项目结构搭建
- [ ] React 项目初始化（Vite + Ant Design）
- [ ] SQLite 数据库模型定义
- [ ] 用户注册/登录 API
- [ ] 前端登录/注册页面
- [ ] JWT 认证流程打通

### 第二阶段：智能对话核心（2-3天）
- [ ] LangChain Agent 服务封装
- [ ] 内置工具迁移（时间/汇率/时区/节假日/打包清单）
- [ ] MCP 客户端适配器迁移
- [ ] SSE 流式对话 API
- [ ] 前端对话页面（消息列表 + 输入框 + SSE接收）
- [ ] 对话管理（创建/切换/删除/历史消息）

### 第三阶段：知识库（1-2天）
- [ ] PDF上传与向量存储 API
- [ ] 知识库 CRUD API
- [ ] Agent 知识库检索工具
- [ ] 前端知识库管理页面

### 第四阶段：增强功能（1-2天）
- [ ] 语音输入（前端录音 + 后端转文字）
- [ ] 图片消息支持
- [ ] 邮件发送功能
- [ ] 联网搜索开关
- [ ] 个人中心（昵称/头像/密码）

### 第五阶段：完善与优化（1-2天）
- [ ] 对话标题自动生成
- [ ] 错误处理与重试机制
- [ ] 后端日志系统
- [ ] 前端Loading/Empty/Error状态处理
- [ ] 响应式布局适配移动端
- [ ] Docker 部署方案

---

## 十、项目文件结构总览

```
link-fullstack/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── api/
│   │   ├── services/
│   │   ├── tools/
│   │   ├── kb/
│   │   └── middleware/
│   ├── uploads/
│   ├── pyproject.toml
│   ├── Dockerfile
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── pages/
│   │   │   ├── HomePage.tsx
│   │   │   ├── ChatPage.tsx
│   │   │   ├── KnowledgeBasePage.tsx
│   │   │   └── ProfilePage.tsx
│   │   ├── components/
│   │   │   ├── NavBar.tsx
│   │   │   ├── ChatBubble.tsx
│   │   │   ├── ChatInput.tsx
│   │   │   ├── ConversationList.tsx
│   │   │   ├── ToolCallCard.tsx
│   │   │   └── LoginModal.tsx
│   │   ├── stores/
│   │   │   ├── authStore.ts
│   │   │   └── chatStore.ts
│   │   ├── api/
│   │   │   ├── client.ts          # Axios 实例
│   │   │   ├── auth.ts
│   │   │   ├── chat.ts
│   │   │   └── kb.ts
│   │   ├── hooks/
│   │   │   ├── useSSE.ts          # SSE 自定义 Hook
│   │   │   └── useAudioRecorder.ts
│   │   └── types/
│   │       └── index.ts
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── Dockerfile
└── docker-compose.yml              # 包含 backend + frontend + milvus
```
