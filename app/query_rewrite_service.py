"""面向科研文献检索的查询改写服务。

作用：让 LLM 将用户问题扩展为多条更接近英文论文表述的查询，同时保留原始问题并去重。
解决的问题：缓解用户用词与论文用词不一致造成的漏召回；严格限制改写内容，避免 Agent 在检索前引入不存在的事实。
"""

import json
import re

from app.llm_service import generate_answer


def parse_json_array(content: str) -> list[str]:
    content = content.strip()

    # 清除模型可能返回的 Markdown 代码块
    content = re.sub(
        r"^```(?:json)?\s*",
        "",
        content,
        flags=re.IGNORECASE,
    )
    content = re.sub(r"\s*```$", "", content)

    data = json.loads(content)

    if not isinstance(data, list):
        raise ValueError(
            "Query rewrite result must be a JSON array"
        )

    return [
        item.strip()
        for item in data
        if isinstance(item, str) and item.strip()
    ]


async def rewrite_search_queries(
    question: str,
    *,
    api_key: str | None = None,
    provider_protocol: str = "openai",
    provider_base_url: str | None = None,
    model_name: str | None = None,
) -> list[str]:
    prompt = f"""
    你是一个科研论文检索查询改写器。

    请将用户问题改写为 3 条英文检索查询，用于从英文论文中召回相关证据。

    三条查询必须承担不同作用：

    1. Faithful translation
    忠实翻译原始问题，保留所有核心约束和关键概念。

    2. Academic terminology query
    使用论文、章节标题或学术写作中可能出现的规范术语表达。
    保留问题中的核心名词，不要只改写成宽泛主题。

    3. Evidence-oriented query
    根据问题期望的答案形态进行改写：
    - 如果问题询问多个类型、原因、步骤、能力或失败模式，
        明确使用 complete list、enumerate、identified factors、
        recurring patterns 等适合检索列表证据的表达。
    - 如果问题询问数字或资源，突出具体事实、数字和资源名称。
    - 如果问题询问原因，突出 evidence、reason、because 等表达。

    要求：
    - 三条查询必须具有明显不同的检索角度。
    - 不要生成三个仅仅替换少量同义词的句子。
    - 不要遗漏原问题中的关键概念。
    - 不要编造原问题没有给出的数字、结论、人名或专有名词。
    - 不要回答问题。
    - 只返回包含 3 个字符串的 JSON 数组。
    - 不要返回 Markdown 代码块。

    用户问题：
    {question}
    """.strip()

    raw_result = await generate_answer(
        prompt,
        api_key=api_key,
        provider_protocol=provider_protocol,
        provider_base_url=provider_base_url,
        model_name=model_name,
    )
    rewritten_queries = parse_json_array(raw_result)

    # 原始问题也保留，避免查询改写丢失信息
    all_queries = [
        question,
        *rewritten_queries,
    ]

    # 保持顺序去重，最多使用 4 条
    return list(dict.fromkeys(all_queries))[:4]
