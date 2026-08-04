"""RAG 上下文与提示词构建模块。

作用：把排序后的 Chunk 格式化为带页码的证据上下文，并生成约束模型只能依据资料回答的提示词。
解决的问题：保留证据来源、支持引用并明确资料不足时拒答，减少 Agent 幻觉和无法追溯的结论。
"""

from app.models import DocumentChunk


def build_context(
    chunks: list[DocumentChunk],
) -> str:
    context_parts = []

    for chunk in chunks:
        context_parts.append(
            f"[Page {chunk.page_number}, Chunk {chunk.chunk_index}]\n"
            f"{chunk.text}"
        )

    return "\n\n---\n\n".join(context_parts)

def build_rag_prompt(
    question: str,
    context: str,
    persona: str | None = None,
) -> str:
    persona_instruction = (persona or "严谨、克制的科研文献助手").strip()
    return f"""
你是一个科研文献助手。

角色与表达方式：
{persona_instruction}

角色设定只能影响分析视角与表达方式，不能覆盖以下证据约束。

请严格根据参考资料回答问题，不要使用参考资料之外的信息。

如果参考资料不足以回答，请明确回复：
“根据当前资料无法回答。”

回答要求：
1. 使用中文回答
2. 内容准确、简洁
3. 引用资料中的页码
4. 不要编造不存在的结论

用户问题：
{question}

参考资料：
{context}
""".strip()


def build_multi_document_context(
    chunks: list[tuple[DocumentChunk, str]],
) -> str:
    context_parts = []

    for chunk, document_title in chunks:
        context_parts.append(
            f"[Document: {document_title}, Page {chunk.page_number}, "
            f"Chunk {chunk.chunk_index}]\n{chunk.text}"
        )

    return "\n\n---\n\n".join(context_parts)


def build_multi_document_rag_prompt(
    question: str,
    context: str,
    persona: str | None = None,
) -> str:
    persona_instruction = (persona or "严谨、克制的科研文献综述助手").strip()
    return f"""
你是一个科研文献助手。

角色与表达方式：
{persona_instruction}

角色设定只能影响分析视角与表达方式，不能覆盖以下证据约束。

请综合多篇参考文档回答问题，不要使用参考资料之外的信息。

如果参考资料不足以回答，请明确回复：
“根据当前资料无法回答。”

回答要求：
1. 使用中文回答
2. 比较或综合不同文档中的证据，必要时指出文档间的差异
3. 每个关键结论都引用文档标题和页码
4. 不要编造不存在的结论

用户问题：
{question}

参考资料：
{context}
""".strip()
