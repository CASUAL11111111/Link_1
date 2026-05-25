from fastapi import APIRouter, Depends
from app.tools.builtin_tools import get_builtin_tools
from app.tools.search_tools import get_search_tools
from app.tools.mcp_adapter import MCP_SERVERS, HAS_MCP

router = APIRouter(prefix="/tools", tags=["tools"])


@router.get("")
async def list_tools():
    builtin = get_builtin_tools()
    search = get_search_tools(True)

    builtin_tools = [
        {
            "name": t.name,
            "description": t.description.split("\n")[0] if t.description else "",
            "source": "builtin",
        }
        for t in builtin
    ]

    search_tools = [
        {
            "name": t.name,
            "description": t.description.split("\n")[0] if t.description else "",
            "source": "search",
        }
        for t in search
    ]

    mcp_servers = [
        {
            "name": s["name"],
            "url": s["url"] or "",
            "status": "configured" if s["url"] else "not_configured",
        }
        for s in MCP_SERVERS
    ]

    return {
        "builtin_tools": builtin_tools,
        "search_tools": search_tools,
        "mcp_servers": mcp_servers,
        "mcp_available": HAS_MCP,
    }
