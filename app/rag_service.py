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
) -> str:
    return f"""
你是一个科研文献助手。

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