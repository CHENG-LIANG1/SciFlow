"""Public scholarly metadata tools used by built-in research skills."""

from __future__ import annotations

import re

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field


router = APIRouter(prefix="/research", tags=["Research skills"])


class PaperSearchRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=500)
    limit: int = Field(default=8, ge=1, le=12)


def _first(value, fallback="") -> str:
    if isinstance(value, list) and value:
        return str(value[0])
    return fallback


def _plain_abstract(value: str | None) -> str:
    if not value:
        return ""
    return " ".join(re.sub(r"<[^>]+>", " ", value).split())[:420]


@router.post("/papers/search")
async def search_papers(request: PaperSearchRequest) -> dict:
    try:
        async with httpx.AsyncClient(timeout=18.0) as client:
            response = await client.get(
                "https://api.crossref.org/works",
                params={
                    "query.bibliographic": request.query,
                    "rows": request.limit,
                    "select": "DOI,title,author,published,container-title,abstract,type,is-referenced-by-count,URL",
                },
                headers={
                    "User-Agent": "SciFlow/0.1 (research-paper-discovery; mailto:research@sciflow.local)",
                    "Accept": "application/json",
                },
            )
            response.raise_for_status()
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="学术检索服务暂时不可用，请稍后重试") from exc

    items = response.json().get("message", {}).get("items", [])
    lines = [f"## 与“{request.query}”相关的论文", "", "以下结果来自 Crossref 学术元数据，请在正式引用前核对原文。", ""]
    for index, item in enumerate(items, 1):
        title = _first(item.get("title"), "未命名论文")
        doi = str(item.get("DOI") or "").strip()
        url = f"https://doi.org/{doi}" if doi else str(item.get("URL") or "")
        authors = item.get("author") or []
        author_names = [" ".join(filter(None, [author.get("given"), author.get("family")])) for author in authors[:4]]
        author_text = ", ".join(name for name in author_names if name) or "作者信息缺失"
        if len(authors) > 4:
            author_text += " 等"
        date_parts = (item.get("published") or {}).get("date-parts") or []
        year = str(date_parts[0][0]) if date_parts and date_parts[0] else "年份未知"
        venue = _first(item.get("container-title"), str(item.get("type") or "来源未知"))
        citations = int(item.get("is-referenced-by-count") or 0)
        abstract = _plain_abstract(item.get("abstract"))
        linked_title = f"[{title}]({url})" if url else title
        lines.extend([
            f"### {index}. {linked_title}",
            f"{author_text} · {year} · {venue} · 被引 {citations}",
            *( [abstract] if abstract else [] ),
            f"DOI：`{doi}`" if doi else "DOI：暂无",
            "",
        ])

    if not items:
        lines.extend(["没有找到匹配记录。可以尝试更换英文关键词、作者名或完整论文标题。", ""])

    return {"question": request.query, "answer": "\n".join(lines).strip(), "sources": []}
