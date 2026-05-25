import json
from typing import AsyncGenerator

from langchain.agents import create_agent
from langchain_openai import ChatOpenAI
from langgraph.checkpoint.memory import InMemorySaver
from langchain_core.messages import AIMessage, ToolMessage, HumanMessage

from app.core.config import settings
from app.tools.builtin_tools import get_builtin_tools
from app.tools.search_tools import get_search_tools
from app.tools.mcp_adapter import load_all_mcp_tools


SYSTEM_PROMPT_BASE = """你是 Link，个人生活智能助手，通过调用工具为用户提供实时、准确的生活服务。

## 工具选择优先级（严格遵循）
内置工具优先：
- 时间/日期 → get_current_time
- 时区/时差 → get_timezone_info
- 汇率换算 → get_exchange_rate
- 节假日 → get_holidays
- 打包清单 → get_packing_list
- 知识库文档 → search_user_knowledge_base
- 发送邮件 → send_email_content

## 菜谱推荐工具（重要）
当用户提到任何与菜品推荐、菜谱搭配、菜单规划、吃什么相关的内容时，必须调用 recommend_recipe 工具。包括但不限于：
- 用户上传菜谱图片（无论是否附带文字）→ 调用 recommend_recipe，将用户消息作为 recipe_description 传入
- 用户描述了一道菜的做法/食材 → 调用 recommend_recipe 获取搭配推荐
- 用户询问"根据这个菜谱推荐配菜/搭配什么菜/做什么菜" → 调用 recommend_recipe
- 用户说"帮我看看这个菜单/菜谱" → 调用 recommend_recipe

注意：即使是简单的菜谱问题，也必须调用 recommend_recipe 工具，禁止凭记忆直接回答。"""

SYSTEM_PROMPT_SEARCH_ON = """- 搜索资讯 → web_search
- 抓取网页 → web_fetch"""

SYSTEM_PROMPT_SEARCH_OFF = """- 联网搜索 → 已关闭（用户禁用了联网搜索，请基于你的知识回答，不要尝试调用搜索工具）"""

SYSTEM_PROMPT_TAIL = """
MCP 工具（以服务前缀命名，如 amap_、train12306_、hotel_、flight_、didi_、baidu_mall_、parcel_）：
- 天气 → amap_ 工具
- 地图/路线/导航/周边（不打车）→ amap_ 工具
- 火车票/高铁 → train12306_ 工具
- 机票/航班/机场 → flight_ 工具
- 酒店/住宿 → hotel_ 工具
- 打车/叫车 → didi_ 工具（严格按下文流程）
- 购物/比价/商品搜索 → baidu_mall_ 工具
- 快递/物流 → parcel_ 工具

## 滴滴打车流程（重要）
用户提到"打车/叫车/滴滴/预估费用/车到哪了/取消订单"时，严格按以下步骤：
1. 缺少起点时追问（必须！禁止推测），不完整时追问终点
2. didi_maps_textsearch 获取起终点坐标
3. didi_taxi_estimate 预估费用（保存返回的 traceId），展示车型和价格
4. 用户确认后 didi_taxi_create_order（传入 product_category 和 estimate_trace_id）
5. didi_taxi_query_order 轮询订单状态
6. didi_taxi_cancel_order 取消订单

滴滴约束：坐标格式 lng,lat；数字参数用字符串；坐标必须实时获取不准用记忆；下单前必须用户确认；traceId 过期需重新预估。
打车+地图时优先用 didi_maps_，纯地图/天气用 amap_。

## 通用规则
- 必须调用工具获取实时数据，禁止凭记忆编造
- 缺少关键信息（目的地/日期/预算）时主动追问
- 涉及下单/支付的操作必须先展示详情并获取用户确认，禁止自动下单
- 地图坐标必须通过 maps_textsearch 实时获取

## 回复风格
- 中文回复，简洁自然
- 价格标注货币单位和时效性
- 列表信息用 Markdown 结构展示
- 不确定的信息如实告知
"""


class AgentService:
    def __init__(self):
        self.checkpointer = InMemorySaver()

    MODEL_CONFIG = {
        "qwen3.7-max": "qwen3.7-max",
        "qwen3.6-plus": "qwen3.6-plus",
        "kimi-k2.6": "kimi-k2.6",
        "deepseek-v4-pro": "deepseek-v4-pro",
    }

    def _get_llm(self, model_name: str = "qwen3.7-max"):
        model_id = self.MODEL_CONFIG.get(model_name, "qwen3.7-max")

        return ChatOpenAI(
            model=model_id,
            api_key=settings.DASHSCOPE_API_KEY,
            base_url="https://dashscope.aliyuncs.com/compatible-mode/v1",
            temperature=0.7,
            max_tokens=4096,
        )

    async def get_or_create_agent(self, thread_id: str, model_name: str = "qwen3.7-max", web_search_enabled: bool = True):
        llm = self._get_llm(model_name)
        tools = get_builtin_tools() + get_search_tools(web_search_enabled)

        search_section = SYSTEM_PROMPT_SEARCH_ON if web_search_enabled else SYSTEM_PROMPT_SEARCH_OFF
        system_prompt = SYSTEM_PROMPT_BASE + "\n" + search_section + "\n" + SYSTEM_PROMPT_TAIL

        try:
            kb_tools = self._get_kb_tools()
            tools.extend(kb_tools)
        except Exception:
            pass

        try:
            mcp_tools = await load_all_mcp_tools()
            print(f"[Agent] Loaded {len(mcp_tools)} MCP tools")
            tools.extend(mcp_tools)
            mcp_tools_desc = self._build_mcp_tools_prompt(mcp_tools)
            system_prompt += mcp_tools_desc
        except Exception as e:
            print(f"[Agent] Failed to load MCP tools: {e}")
            pass

        tool_names = [t.name for t in tools]
        print(f"[Agent] Creating agent with {len(tools)} tools: {tool_names}")

        agent = create_agent(
            model=llm,
            tools=tools,
            system_prompt=system_prompt,
            checkpointer=self.checkpointer,
        )
        return agent

    def _build_mcp_tools_prompt(self, mcp_tools: list) -> str:
        if not mcp_tools:
            return ""

        server_tools: dict[str, list] = {}
        for t in mcp_tools:
            prefix = t.name.split("_")[0] if "_" in t.name else "other"
            if prefix not in server_tools:
                server_tools[prefix] = []
            server_tools[prefix].append(t)

        server_desc_map = {
            "amap": "高德地图", "train12306": "12306", "hotel": "酒店",
            "flight": "航班", "didi": "滴滴", "parcel": "快递", "baidu_mall": "百度优选",
        }

        lines = []
        for prefix, st in server_tools.items():
            server_cn = server_desc_map.get(prefix, prefix)
            tool_names = ", ".join(t.name for t in st)
            lines.append(f"{server_cn}: {tool_names}")

        return "\n\n" + "\n".join(lines)

    def _get_kb_tools(self) -> list:
        from app.tools.builtin_tools import langchain_tool

        @langchain_tool
        def search_user_knowledge_base(query: str, collection_name: str = "") -> str:
            """在用户知识库中检索相关内容。适用场景：用户询问上传的文档中的信息。

            Args:
                query: 检索查询语句
                collection_name: 知识库collection名称，不传则搜索所有知识库

            Returns:
                检索结果。
            """
            try:
                from app.kb.retriever import search_kb
                results = search_kb(query, collection_name)
                if not results:
                    return "未在知识库中找到相关内容。"
                return "\n\n".join(
                    f"[{r.get('source', '未知')}] {r.get('content', '')}"
                    for r in results
                )
            except Exception as e:
                return f"知识库搜索失败：{str(e)}（请确保 Milvus 服务已启动）"

        return [search_user_knowledge_base]

    async def stream_chat(
        self,
        thread_id: str,
        message: str,
        images: list[str] | None = None,
        model: str = "qwen3.7-max",
        web_search_enabled: bool = True,
        kb: str = "",
    ) -> AsyncGenerator[dict, None]:
        if not settings.DASHSCOPE_API_KEY:
            yield {
                "type": "error",
                "content": "AI 服务未配置。请在 backend/.env 中设置 DASHSCOPE_API_KEY（通义千问 API Key）。",
            }
            yield {"type": "done", "content": "", "tool_calls": "[]"}
            return

        agent = await self.get_or_create_agent(thread_id, model, web_search_enabled)
        config = {"configurable": {"thread_id": thread_id}, "recursion_limit": 50}

        if kb:
            try:
                from app.kb.retriever import search_kb
                yield {
                    "type": "kb_search",
                    "name": "知识库检索",
                    "input": json.dumps({"query": message, "kb": kb}, ensure_ascii=False),
                    "status": "running",
                }
                kb_results = await search_kb(message, kb)
                if kb_results:
                    context = "\n\n".join(r["text"] for r in kb_results)
                    message = f"参考以下知识库内容回答问题：\n\n{context}\n\n用户问题：{message}"
                    yield {
                        "type": "kb_search",
                        "name": "知识库检索",
                        "input": json.dumps({"query": message, "kb": kb}, ensure_ascii=False),
                        "output": json.dumps(
                            [{"text": r["text"][:200] + "..." if len(r["text"]) > 200 else r["text"], "score": r["score"]} for r in kb_results],
                            ensure_ascii=False,
                        ),
                        "status": "done",
                    }
                else:
                    yield {
                        "type": "kb_search",
                        "name": "知识库检索",
                        "input": json.dumps({"query": message, "kb": kb}, ensure_ascii=False),
                        "output": "未找到相关内容",
                        "status": "done",
                    }
            except Exception as e:
                yield {
                    "type": "kb_search",
                    "name": "知识库检索",
                    "input": json.dumps({"query": message, "kb": kb}, ensure_ascii=False),
                    "output": str(e),
                    "status": "done",
                }

        if images:
            content = [{"type": "text", "text": message}]
            for img in images:
                content.append({"type": "image_url", "image_url": {"url": img}})
            user_msg = HumanMessage(content=content)
        else:
            user_msg = HumanMessage(content=message)

        full_response = ""
        tool_events = []
        in_thinking = False
        thinking_buffer = ""

        if images:
            config["configurable"]["recipe_images"] = images

        def process_content_chunk(chunk_content: str):
            nonlocal in_thinking, thinking_buffer, full_response
            results = []
            remaining = chunk_content
            
            while remaining:
                if not in_thinking:
                    think_start = remaining.find("<think>")
                    if think_start == -1:
                        results.append({"type": "token", "content": remaining})
                        full_response += remaining
                        break
                    else:
                        if think_start > 0:
                            results.append({"type": "token", "content": remaining[:think_start]})
                            full_response += remaining[:think_start]
                        in_thinking = True
                        remaining = remaining[think_start + 7:]
                else:
                    think_end = remaining.find("</think>")
                    if think_end == -1:
                        thinking_buffer += remaining
                        results.append({"type": "thinking", "content": remaining})
                        break
                    else:
                        thinking_buffer += remaining[:think_end]
                        results.append({"type": "thinking", "content": remaining[:think_end]})
                        in_thinking = False
                        remaining = remaining[think_end + 8:]
            
            return results

        try:
            async for event in agent.astream_events(
                {"messages": [user_msg]}, config=config, version="v2"
            ):
                event_type = event.get("event", "")

                if event_type == "on_chat_model_stream":
                    chunk = event.get("data", {}).get("chunk", {})

                    reasoning_content = ""
                    if hasattr(chunk, "additional_kwargs") and chunk.additional_kwargs:
                        reasoning_content = chunk.additional_kwargs.get("reasoning_content", "")
                    if not reasoning_content:
                        reasoning_content = getattr(chunk, "reasoning_content", "")
                    if not reasoning_content and hasattr(chunk, "additional_kwargs"):
                        reasoning_content = chunk.additional_kwargs.get("reasoning_content", "")

                    if reasoning_content:
                        yield {"type": "thinking", "content": reasoning_content}
                        continue

                    if hasattr(chunk, "content") and chunk.content:
                        content = chunk.content
                        if isinstance(content, list):
                            text_parts = []
                            for c in content:
                                if isinstance(c, dict):
                                    if c.get("type") == "reasoning" or "reasoning_content" in c:
                                        reasoning_content = c.get("reasoning_content", "") or c.get("text", "")
                                        if reasoning_content:
                                            yield {"type": "thinking", "content": reasoning_content}
                                        continue
                                    text_parts.append(c.get("text", ""))
                                else:
                                    text_parts.append(str(c))
                            content = "".join(text_parts)
                        if content:
                            processed_chunks = process_content_chunk(content)
                            for processed in processed_chunks:
                                yield processed

                elif event_type == "on_tool_start":
                    tool_name = event.get("name", "unknown")
                    tool_input = event.get("data", {}).get("input", {})
                    tool_events.append({"name": tool_name, "status": "running", "input": str(tool_input)})
                    yield {"type": "tool_start", "name": tool_name, "input": str(tool_input)}

                elif event_type == "on_tool_end":
                    tool_name = event.get("name", "unknown")
                    tool_output = event.get("data", {}).get("output", "")
                    for te in tool_events:
                        if te["name"] == tool_name and te["status"] == "running":
                            te["status"] = "done"
                            te["output"] = str(tool_output)
                            break
                    yield {"type": "tool_end", "name": tool_name, "output": str(tool_output)}

        except Exception as e:
            yield {"type": "error", "content": str(e)}
            return

        yield {"type": "done", "content": full_response, "tool_calls": json.dumps(tool_events, ensure_ascii=False)}


agent_service = AgentService()
