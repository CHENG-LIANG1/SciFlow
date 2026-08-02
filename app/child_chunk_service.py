"""细粒度 Child Chunk 切分模块。

作用：把 Parent Chunk 再拆成更短、尽量保持句子完整的检索片段，超长句使用重叠滑窗兜底。
解决的问题：较小的语义单元更容易准确命中查询，可提升召回精度；命中后仍可回到 Parent Chunk，为 Agent 提供完整上下文。
"""

import re


def split_long_sentence(
    sentence: str,
    max_chars: int,
    overlap: int,
) -> list[str]:
    step = max_chars - overlap

    return [
        sentence[start : start + max_chars].strip()
        for start in range(0, len(sentence), step)
        if sentence[start : start + max_chars].strip()
    ]


def split_into_child_chunks(
    text: str,
    max_chars: int = 350,
    long_sentence_overlap: int = 60,
) -> list[str]:
    """
    将 Parent Chunk 拆成更小的 Child Chunks。

    - 优先保留完整句子
    - 多个短句可以合并
    - 超长句使用字符切分兜底
    - Child 用于检索，Parent 用于最终上下文
    """
    if max_chars <= 0:
        raise ValueError("max_chars must be greater than 0")

    if not 0 <= long_sentence_overlap < max_chars:
        raise ValueError(
            "long_sentence_overlap must be between 0 and max_chars"
        )

    normalized_text = re.sub(
        r"\s+",
        " ",
        text,
    ).strip()

    if not normalized_text:
        return []

    sentences = [
        sentence.strip()
        for sentence in re.split(
            r"(?<=[.!?。！？])\s+",
            normalized_text,
        )
        if sentence.strip()
    ]

    children: list[str] = []
    current_sentences: list[str] = []
    current_length = 0

    def flush_current() -> None:
        nonlocal current_sentences, current_length

        if current_sentences:
            children.append(
                " ".join(current_sentences)
            )

        current_sentences = []
        current_length = 0

    for sentence in sentences:
        if len(sentence) > max_chars:
            flush_current()

            children.extend(
                split_long_sentence(
                    sentence=sentence,
                    max_chars=max_chars,
                    overlap=long_sentence_overlap,
                )
            )
            continue

        separator_length = 1 if current_sentences else 0
        candidate_length = (
            current_length
            + separator_length
            + len(sentence)
        )

        if candidate_length <= max_chars:
            current_sentences.append(sentence)
            current_length = candidate_length
        else:
            flush_current()
            current_sentences.append(sentence)
            current_length = len(sentence)

    flush_current()

    return children
