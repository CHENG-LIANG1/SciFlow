"""大语言模型调用适配层。

支持 OpenAI 兼容接口和 Anthropic Messages API。每次问答都可以携带独立的
API Key、Base URL 与模型名，因此部署后的前端不依赖服务端固定供应商。
"""

import base64
import os
from urllib.parse import urlparse

from dotenv import load_dotenv
import httpx
import pymupdf
from openai import AsyncOpenAI

from pathlib import Path

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(ENV_PATH, override=True)

MOONSHOT_API_KEY = os.getenv("MOONSHOT_API_KEY")
MOONSHOT_BASE_URL = os.getenv(
    "MOONSHOT_BASE_URL",
    "https://api.moonshot.cn/v1",
)
MOONSHOT_MODEL = os.getenv(
    "MOONSHOT_MODEL",
    "kimi-k3",
)


def validate_provider_base_url(base_url: str) -> str:
    """只接受带主机名的 HTTP(S) 地址，避免意外使用 file:// 等协议。"""
    normalized = base_url.strip().rstrip("/")
    parsed = urlparse(normalized)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError("Base URL 必须是有效的 HTTP(S) 地址")
    if parsed.username or parsed.password:
        raise ValueError("Base URL 不能包含用户名或密码")
    return normalized


def render_pdf_pages_as_data_urls(paths: list[str] | None) -> list[str]:
    """Render normalized image uploads for multimodal model requests."""
    images: list[str] = []
    for path in paths or []:
        with pymupdf.open(path) as document:
            if document.page_count == 0:
                continue
            page = document[0]
            scale = min(2.0, 1600 / max(page.rect.width, page.rect.height))
            pixmap = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
            encoded = base64.b64encode(pixmap.tobytes("jpeg", jpg_quality=82)).decode("ascii")
            images.append(f"data:image/jpeg;base64,{encoded}")
    return images


async def _generate_anthropic_answer(
    prompt: str,
    *,
    api_key: str,
    base_url: str,
    model_name: str,
    image_data_urls: list[str] | None = None,
) -> str:
    endpoint = (
        f"{base_url}/messages"
        if base_url.endswith("/v1")
        else f"{base_url}/v1/messages"
    )
    content: list[dict] = [{"type": "text", "text": prompt}]
    for data_url in image_data_urls or []:
        _, encoded = data_url.split(",", 1)
        content.append({
            "type": "image",
            "source": {"type": "base64", "media_type": "image/jpeg", "data": encoded},
        })

    async with httpx.AsyncClient(timeout=60.0) as client:
        response = await client.post(
            endpoint,
            headers={
                "x-api-key": api_key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            },
            json={
                "model": model_name,
                "max_tokens": 1500,
                "messages": [{"role": "user", "content": content}],
            },
        )
        response.raise_for_status()
        payload = response.json()

    content = payload.get("content", [])
    return "\n".join(
        block.get("text", "").strip()
        for block in content
        if isinstance(block, dict) and block.get("type") == "text"
    ).strip()


async def generate_answer(
    prompt: str,
    api_key: str | None = None,
    *,
    provider_protocol: str = "openai",
    provider_base_url: str | None = None,
    model_name: str | None = None,
    image_pdf_paths: list[str] | None = None,
) -> str:
    if not prompt.strip():
        raise ValueError("prompt cannot be empty")

    resolved_api_key = (api_key or MOONSHOT_API_KEY or "").strip()
    if not resolved_api_key:
        raise RuntimeError("Model API key is required")

    resolved_base_url = validate_provider_base_url(
        provider_base_url or MOONSHOT_BASE_URL
    )
    resolved_model_name = (model_name or MOONSHOT_MODEL).strip()
    if not resolved_model_name:
        raise ValueError("Model name cannot be empty")
    image_data_urls = render_pdf_pages_as_data_urls(image_pdf_paths)

    if provider_protocol == "anthropic":
        answer = await _generate_anthropic_answer(
            prompt,
            api_key=resolved_api_key,
            base_url=resolved_base_url,
            model_name=resolved_model_name,
            image_data_urls=image_data_urls,
        )
    elif provider_protocol == "openai":
        client = AsyncOpenAI(
            api_key=resolved_api_key,
            base_url=resolved_base_url,
            timeout=60.0,
            max_retries=2,
        )

        message_content = (
            [{"type": "text", "text": prompt}]
            + [{"type": "image_url", "image_url": {"url": image_url}} for image_url in image_data_urls]
            if image_data_urls
            else prompt
        )
        completion = await client.chat.completions.create(
            model=resolved_model_name,
            messages=[{"role": "user", "content": message_content}],
            max_tokens=1500,
        )
        answer = completion.choices[0].message.content or ""
    else:
        raise ValueError("Unsupported provider protocol")

    if not answer:
        raise RuntimeError("Model returned an empty response")

    return answer.strip()
