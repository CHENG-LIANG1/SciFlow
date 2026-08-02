"""父级文本切分与清洗模块。

作用：修复 PDF 断词和换行，尽量按完整句子生成带重叠的 Parent Chunk。
解决的问题：在召回率与上下文完整性之间取平衡；重叠可减少答案证据被边界截断，较大的父块便于 Agent 最终阅读。
"""

import re


def normalize_text(text: str) -> str:
    """
    清洗 PDF 提取文本：

    1. 统一换行符
    2. 修复换行导致的英文断词，例如：
       inter-
       vention
       → intervention
    3. 将普通换行转换为空格
    4. 合并多余空格
    """
    text = text.replace("\r\n", "\n").replace("\r", "\n")

    # 修复英文单词因换行产生的连字符
    text = re.sub(
        r"(?<=\w)-\n(?=\w)",
        "",
        text,
    )

    paragraphs: list[str] = []

    # 尽量保留 PDF 中的段落边界
    for raw_paragraph in re.split(r"\n\s*\n", text):
        paragraph = re.sub(
            r"\s*\n\s*",
            " ",
            raw_paragraph,
        )

        paragraph = re.sub(
            r"[ \t]+",
            " ",
            paragraph,
        ).strip()

        if paragraph:
            paragraphs.append(paragraph)

    return "\n\n".join(paragraphs)


def split_text(
    text: str,
    chunk_size: int = 700,
    overlap: int = 120,
) -> list[str]:
    if chunk_size <= 0:
        raise ValueError("chunk_size must be greater than 0")

    if overlap < 0 or overlap >= chunk_size:
        raise ValueError(
            "overlap must be between 0 and chunk_size"
        )

    cleaned_text = normalize_text(text)

    if not cleaned_text:
        return []

    # 尽量按照完整句子切分，避免从句子中间截断
    sentences = [
        sentence.strip()
        for sentence in re.split(
            r"(?<=[.!?。！？])\s+",
            cleaned_text,
        )
        if sentence.strip()
    ]

    chunks: list[str] = []
    current_sentences: list[str] = []
    current_length = 0

    for sentence in sentences:
        # 单个句子本身超过 chunk_size 时退化为字符切片
        if len(sentence) > chunk_size:
            if current_sentences:
                chunks.append(
                    " ".join(current_sentences)
                )
                current_sentences = []
                current_length = 0

            step = chunk_size - overlap

            for start in range(0, len(sentence), step):
                piece = sentence[
                    start : start + chunk_size
                ].strip()

                if piece:
                    chunks.append(piece)

                if start + chunk_size >= len(sentence):
                    break

            continue

        projected_length = (
            current_length
            + (1 if current_sentences else 0)
            + len(sentence)
        )

        if (
            current_sentences
            and projected_length > chunk_size
        ):
            chunks.append(
                " ".join(current_sentences)
            )

            # 从上一个 Chunk 保留末尾若干完整句子
            overlap_sentences: list[str] = []
            overlap_length = 0

            for previous_sentence in reversed(
                current_sentences
            ):
                overlap_sentences.insert(
                    0,
                    previous_sentence,
                )

                overlap_length += (
                    len(previous_sentence) + 1
                )

                if overlap_length >= overlap:
                    break

            current_sentences = overlap_sentences
            current_length = len(
                " ".join(current_sentences)
            )

            # 防止重叠内容加上新句子后仍超过限制
            if (
                current_sentences
                and current_length
                + 1
                + len(sentence)
                > chunk_size
            ):
                current_sentences = []
                current_length = 0

        current_sentences.append(sentence)
        current_length = len(
            " ".join(current_sentences)
        )

    if current_sentences:
        final_chunk = " ".join(
            current_sentences
        ).strip()

        if not chunks or chunks[-1] != final_chunk:
            chunks.append(final_chunk)

    return chunks
