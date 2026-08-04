"""LLM-based reranking for fused parent-child retrieval candidates."""

import json
import re

from app.child_retrieval_service import FusedChildResult
from app.llm_service import generate_answer


def parse_ranked_ids(
    content: str,
    valid_ids: list[int],
) -> list[int]:
    """
    解析大模型返回的候选编号顺序。

    预期格式：
    [4, 3, 1, 2, 5]

    Markdown fences, unknown IDs, duplicate IDs, and non-integer values are
    tolerated. Omitted valid IDs are appended in their original order so the
    caller always receives a complete, deterministic ranking.
    """
    content = content.strip()

    content = re.sub(
        r"^```(?:json)?\s*",
        "",
        content,
        flags=re.IGNORECASE,
    )
    content = re.sub(
        r"\s*```$",
        "",
        content,
    )

    data = json.loads(content)

    if not isinstance(data, list):
        raise ValueError(
            "Reranker result must be a JSON array"
        )

    valid_id_set = set(valid_ids)
    ranked_ids: list[int] = []

    for item in data:
        if not isinstance(item, int):
            continue

        if item not in valid_id_set:
            continue

        if item in ranked_ids:
            continue

        ranked_ids.append(item)

    # 模型如果遗漏了候选，按原始顺序补到末尾
    for candidate_id in valid_ids:
        if candidate_id not in ranked_ids:
            ranked_ids.append(candidate_id)

    return ranked_ids


async def rerank_child_results(
    question: str,
    results: list[FusedChildResult],
    final_limit: int = 5,
    *,
    api_key: str | None = None,
    provider_protocol: str = "openai",
    provider_base_url: str | None = None,
    model_name: str | None = None,
) -> list[FusedChildResult]:
    """
    根据候选文本能否直接回答原问题，对 RRF 结果重新排序。

    Only the first ``final_limit`` candidates are returned for context building.
    """
    if not results:
        return []

    candidate_blocks = []

    for candidate_id, result in enumerate(
        results,
        start=1,
    ):
        candidate_blocks.append(
            (
                f"Candidate {candidate_id}\n"
                f"Page: {result.parent.page_number}\n"
                f"Text: {result.child.text}"
            )
        )

    candidates_text = "\n\n---\n\n".join(
        candidate_blocks
    )

    prompt = f"""
你是一个科研论文检索重排序器。

请根据候选文本对用户问题的直接回答能力进行排序。

排序原则：
1. 优先选择直接包含答案证据的文本
2. 优先选择具体事实、数字、条件和资源名称
3. 只讨论相同主题但不能回答问题的文本应排在后面
4. 不要因为标题包含相似关键词就将其排在前面
5. 不要回答用户问题
6. 只返回候选编号组成的 JSON 数组

例如：
[4, 2, 1, 3, 5]

用户问题：
{question}

候选文本：
{candidates_text}
""".strip()

    raw_result = await generate_answer(
        prompt,
        api_key=api_key,
        provider_protocol=provider_protocol,
        provider_base_url=provider_base_url,
        model_name=model_name,
    )

    valid_ids = list(
        range(1, len(results) + 1)
    )

    ranked_ids = parse_ranked_ids(
        content=raw_result,
        valid_ids=valid_ids,
    )

    reranked_results = [
        results[candidate_id - 1]
        for candidate_id in ranked_ids
    ]

    return reranked_results[:final_limit]
