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
) -> list[str]:
    prompt = f"""
    你是一个科研论文检索查询改写器。

    请把用户问题改写成 3 条适合检索英文论文的英文查询。

    要求：
    1. 只返回 JSON 字符串数组
    2. 不要回答问题
    3. 不要添加原问题中不存在的数字、结论或专有名词
    4. 保持原问题的研究对象、场景和限定条件不变
    5. 第一条表达完整问题
    6. 如果问题包含多个维度，其余查询分别聚焦不同维度
    7. 使用可能出现在论文中的简洁英文表达
    8. 不要把具体实验问题改写成泛化的行业问题

    示例：
    用户问题：
    研究者为 AI agents 提供了哪些时间、资金和计算资源？

    合理改写方向：
    - What time, funding, and computational resources were provided to the AI agents?
    - What project duration and financial budget were allocated to the agents?
    - What compute infrastructure and resource access were provided during the experiment?

    用户问题：
    {question}
    """.strip()

    raw_result = await generate_answer(prompt)
    rewritten_queries = parse_json_array(raw_result)

    # 原始问题也保留，避免查询改写丢失信息
    all_queries = [
        question,
        *rewritten_queries,
    ]

    # 保持顺序去重，最多使用 4 条
    return list(dict.fromkeys(all_queries))[:4]
