"""大语言模型调用适配层。

作用：加载 Moonshot/OpenAI 兼容接口配置，复用异步客户端并负责提交最终提示词。
解决的问题：把生成模型供应商与 RAG 编排解耦，集中管理超时、重试和空响应检查，便于 Agent 后续替换模型。
"""

import os
from dotenv import load_dotenv
from openai import AsyncOpenAI

from pathlib import Path

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(ENV_PATH, override=True)

def get_required_env(name: str) -> str:
    value = os.getenv(name)
    if not value:
        raise RuntimeError("Man, it's terribly wrong")
    return value


MOONSHOT_API_KEY = get_required_env("MOONSHOT_API_KEY")
MOONSHOT_BASE_URL = os.getenv(
    "MOONSHOT_BASE_URL",
    "https://api.moonshot.cn/v1",
)
MOONSHOT_MODEL = os.getenv(
    "MOONSHOT_MODEL",
    "kimi-k3",
)


client = AsyncOpenAI(
    api_key=MOONSHOT_API_KEY,
    base_url=MOONSHOT_BASE_URL,
    timeout=60.0,
    max_retries=2,
)


async def generate_answer(prompt: str) -> str:
    if not prompt.strip():
        raise ValueError("prompt cannot be empty")

    completion = await client.chat.completions.create(
        model=MOONSHOT_MODEL,
        messages=[
            {
                "role": "user",
                "content": prompt,
            }
        ],
        max_completion_tokens=1500,
    )

    answer = completion.choices[0].message.content

    if not answer:
        raise RuntimeError("Kimi returned an empty response")

    return answer.strip()
