import json

import requests
from langchain_core.tools import tool as langchain_tool

from app.core.config import settings

OLLAMA_WEB_SEARCH_URL = "https://ollama.com/api/web_search"
OLLAMA_WEB_FETCH_URL = "https://ollama.com/api/web_fetch"


def _get_headers() -> dict:
    return {
        "Authorization": f"Bearer {settings.OLLAMA_API_KEY}",
        "Content-Type": "application/json",
    }


@langchain_tool
def web_search(query: str, max_results: int = 5) -> str:
    """使用必应搜索引擎搜索网络最新信息。适用场景：用户询问最新新闻、实时资讯、不了解的知识。

    Args:
        query: 搜索关键词
        max_results: 返回结果数量，默认5条，最大10条

    Returns:
        搜索结果的标题、URL和内容摘要。
    """
    if not settings.OLLAMA_API_KEY:
        return "网络搜索未配置，请在后台设置 OLLAMA_API_KEY。"

    try:
        payload = {
            "query": query,
            "max_results": min(max_results, 10),
        }
        resp = requests.post(
            OLLAMA_WEB_SEARCH_URL,
            headers=_get_headers(),
            json=payload,
            timeout=30,
        )
        if resp.status_code == 200:
            data = resp.json()
            results = data.get("results", [])
            if not results:
                return f"搜索「{query}」未找到相关结果。"

            output = [f"🔍 搜索「{query}」结果：", ""]
            for i, r in enumerate(results, 1):
                title = r.get("title", "无标题")
                url = r.get("url", "")
                content = r.get("content", "")
                if len(content) > 500:
                    content = content[:500] + "..."
                output.append(f"{i}. {title}")
                output.append(f"   URL: {url}")
                output.append(f"   {content}")
                output.append("")
            return "\n".join(output)
        elif resp.status_code == 401:
            return "网络搜索失败：API Key 无效或已过期，请检查 OLLAMA_API_KEY。"
        elif resp.status_code == 429:
            return "网络搜索失败：请求过于频繁，请稍后重试。"
        else:
            return f"网络搜索失败：服务返回状态码 {resp.status_code}。"
    except Exception as e:
        return f"网络搜索异常：{str(e)}"


@langchain_tool
def web_fetch(url: str) -> str:
    """获取指定网页的完整内容。适用场景：用户提供链接想要查看详细内容。

    Args:
        url: 要获取内容的网页地址

    Returns:
        网页的标题和正文内容。
    """
    if not settings.OLLAMA_API_KEY:
        return "网页抓取未配置，请在后台设置 OLLAMA_API_KEY。"

    try:
        resp = requests.post(
            OLLAMA_WEB_FETCH_URL,
            headers=_get_headers(),
            json={"url": url},
            timeout=30,
        )
        if resp.status_code == 200:
            data = resp.json()
            title = data.get("title", "无标题")
            content = data.get("content", "")
            links = data.get("links", [])
            result = [f"📄 {title}", "", content]
            if len(content) > 4000:
                result[2] = content[:4000] + "\n...[内容已截断]"
            if links:
                result.append("")
                result.append(f"📎 页面链接（共 {len(links)} 个）：")
                for link in links[:10]:
                    result.append(f"  - {link}")
            return "\n".join(result)
        elif resp.status_code == 401:
            return "网页抓取失败：API Key 无效或已过期。"
        else:
            return f"网页抓取失败：服务返回状态码 {resp.status_code}。"
    except Exception as e:
        return f"网页抓取异常：{str(e)}"


def get_search_tools(web_search_enabled: bool = True) -> list:
    if web_search_enabled:
        return [web_search, web_fetch]
    return []
