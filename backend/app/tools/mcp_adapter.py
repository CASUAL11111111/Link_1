import asyncio
import base64
import json
import os
import uuid
from app.core.config import settings
from pydantic import BaseModel, Field, create_model

MCP_IMAGES_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "mcp_images")
os.makedirs(MCP_IMAGES_DIR, exist_ok=True)

MCP_IMAGES_URL_PREFIX = "/api/v1/mcp-images"

try:
    from fastmcp import Client
    from fastmcp.client.transports import StreamableHttpTransport, SSETransport
    from langchain_core.tools import StructuredTool
    import mcp.types as mcp_types
    HAS_MCP = True
except ImportError:
    mcp_types = None
    HAS_MCP = False


MCP_SERVERS = [
    {"name": "amap", "url": settings.AMAP_MCP_URL, "auth": "", "transport": "http"},
    {"name": "train12306", "url": settings.TRAIN_MCP_URL, "auth": "", "transport": "http"},
    {"name": "hotel", "url": settings.HOTEL_MCP_URL, "auth": settings.HOTEL_MCP_AUTH, "transport": "http"},
    {"name": "flight", "url": settings.FLIGHT_MCP_URL, "auth": settings.FLIGHT_MCP_AUTH, "transport": "http"},
    {"name": "didi", "url": settings.DIDI_MCP_URL, "auth": "", "transport": "http", "query": {"key": settings.DIDI_API_KEY} if settings.DIDI_API_KEY else {}},
    {"name": "parcel", "url": settings.PARCEL_MCP_URL, "auth": "", "transport": "http"},
    {"name": "baidu_mall", "url": "https://mcp-youxuan.baidu.com/mcp/sse" if settings.BAIDU_MALL_MCP_KEY else "", "auth": "", "transport": "sse", "query": {"key": settings.BAIDU_MALL_MCP_KEY, "cps_key": settings.BAIDU_MALL_CPS_KEY} if settings.BAIDU_MALL_MCP_KEY else {}},
]

_TYPE_MAP = {
    "string": str,
    "integer": int,
    "number": float,
    "boolean": bool,
    "array": list,
    "object": dict,
}


async def load_all_mcp_tools() -> list:
    if not HAS_MCP:
        print("[MCP] fastmcp not installed, skipping MCP tools")
        return []

    print(f"[MCP] Loading tools from {len(MCP_SERVERS)} servers...")
    tasks = []
    for server in MCP_SERVERS:
        if not server["url"]:
            continue
        tasks.append(_load_mcp_server_tools_async(
            server["name"], server["url"], server["auth"],
            server.get("query", {}), server.get("transport", "http")
        ))

    results = await asyncio.gather(*tasks, return_exceptions=True)
    tools = []
    for i, r in enumerate(results):
        if isinstance(r, tuple) and len(r) == 2:
            server_name, langchain_tools = r
            tools.extend(langchain_tools)
            print(f"[MCP] Server {i} ({server_name}): loaded {len(langchain_tools)} tools")
        else:
            print(f"[MCP] Server {i}: failed - {r}")
    print(f"[MCP] Total MCP tools loaded: {len(tools)}")
    return tools


async def _load_mcp_server_tools_async(name: str, url: str, auth: str, query: dict = None, transport_type: str = "http") -> tuple:
    try:
        if query:
            from urllib.parse import urlencode
            filtered_query = {k: v for k, v in query.items() if v}
            if filtered_query:
                sep = "&" if "?" in url else "?"
                url = f"{url}{sep}{urlencode(filtered_query)}"
            print(f"[MCP] {name} URL (with query): {url}")

        headers = {}
        if auth:
            headers["Authorization"] = f"Bearer {auth}"

        if transport_type == "sse":
            transport = SSETransport(url, headers=headers)
        else:
            transport = StreamableHttpTransport(url=url, headers=headers)

        async with Client(transport) as client:
            mcp_tools = await client.list_tools()
            langchain_tools = _convert_mcp_tools_to_langchain(
                server_name=name,
                url=url,
                auth=auth,
                transport_type=transport_type,
                mcp_tools=list(mcp_tools),
            )
            return (name, langchain_tools)
    except Exception as e:
        print(f"[MCP] Failed to load tools from {name} ({url}): {e}")
        return (name, [])


def _truncate_desc(desc: str, max_len: int = 150) -> str:
    if len(desc) <= max_len:
        return desc
    return desc[:max_len - 3].rsplit("。", 1)[0] + "。"


def _build_args_schema(schema_name: str, input_schema: dict) -> type:
    if not input_schema:
        return type(f"{schema_name}_Empty", (BaseModel,), {})

    properties = input_schema.get("properties", {})
    required_fields = set(input_schema.get("required", []))

    fields = {}
    for prop_name, prop_schema in properties.items():
        prop_type = prop_schema.get("type", "string")
        prop_desc = prop_schema.get("description", "") or ""
        prop_desc = _truncate_desc(prop_desc, 80) if prop_desc else ""
        python_type = _TYPE_MAP.get(prop_type, str)

        if prop_name in required_fields:
            fields[prop_name] = (python_type, Field(description=prop_desc))
        else:
            fields[prop_name] = (python_type | None, Field(default=None, description=prop_desc))

    safe_name = schema_name.replace("-", "_").replace(".", "_")
    return create_model(f"MCP_{safe_name}_Input", **fields)


def _save_mcp_image(img_data: str, mime: str) -> str:
    ext_map = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/gif": ".gif"}
    ext = ext_map.get(mime, ".png")
    filename = f"{uuid.uuid4().hex}{ext}"
    filepath = os.path.join(MCP_IMAGES_DIR, filename)
    binary = base64.b64decode(img_data)
    with open(filepath, "wb") as f:
        f.write(binary)
    return f"{MCP_IMAGES_URL_PREFIX}/{filename}"


def _extract_mcp_content(content: list) -> tuple:
    if not content:
        return "工具执行完成，无返回内容。", []

    texts = []
    images = []

    for block in content:
        try:
            block_type = getattr(block, "type", None)

            if block_type == "text":
                texts.append(getattr(block, "text", ""))
            elif block_type == "image":
                img_data = getattr(block, "data", "")
                mime = getattr(block, "mimeType", None) or getattr(block, "mime_type", None) or "image/png"
                if img_data:
                    url = _save_mcp_image(img_data, mime)
                    images.append(url)
                    texts.append("[图片]")
                else:
                    texts.append("[图片:无数据]")
            else:
                t = getattr(block, "text", None)
                if t and isinstance(t, str):
                    texts.append(t)
        except Exception:
            texts.append(str(block)[:200])

    result = "\n".join(texts)
    max_chars = 2000
    if len(result) > max_chars:
        result = result[:max_chars] + f"\n...[截断，原{len(result)}字符]"

    final_text = result if result else "工具执行完成，无返回内容。"
    if len(images) > 5:
        final_text += f"\n(共 {len(images)} 张图片，仅显示前 5 张)"
        images = images[:5]
    return final_text, images


def _convert_mcp_tools_to_langchain(
    server_name: str,
    url: str,
    auth: str,
    mcp_tools: list,
    transport_type: str = "http",
) -> list:
    tools = []
    for mcp_tool in mcp_tools:
        tool_name = f"{server_name}_{mcp_tool.name}"
        raw_desc = mcp_tool.description or f"MCP tool from {server_name}"
        tool_desc = _truncate_desc(raw_desc)

        args_schema = _build_args_schema(tool_name, getattr(mcp_tool, "inputSchema", None) or {})

        def make_caller(tool_name_inner=mcp_tool.name, t_type=transport_type):
            async def _call_mcp(**kwargs) -> str:
                filtered = {k: v for k, v in kwargs.items() if v is not None}
                headers = {}
                if auth:
                    headers["Authorization"] = f"Bearer {auth}"
                if t_type == "sse":
                    transport = SSETransport(url, headers=headers)
                else:
                    transport = StreamableHttpTransport(url=url, headers=headers)
                try:
                    async with Client(transport) as client:
                        result = await client.call_tool(tool_name_inner, filtered)
                        content = getattr(result, "content", None)
                        if content is not None:
                            text, images = _extract_mcp_content(content)
                            return json.dumps({"text": text, "images": images}, ensure_ascii=False)
                        return json.dumps({"text": str(result)[:6000], "images": []}, ensure_ascii=False)
                except Exception as e:
                    print(f"[MCP] Tool call failed: {tool_name} | URL: {url} | Error: {e}")
                    return json.dumps({"text": f"MCP工具调用失败: {str(e)}", "images": []}, ensure_ascii=False)
            return _call_mcp

        langchain_tool = StructuredTool.from_function(
            name=tool_name,
            description=tool_desc,
            args_schema=args_schema,
            coroutine=make_caller(),
        )
        tools.append(langchain_tool)
    return tools
