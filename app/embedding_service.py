"""多语言文本向量化服务。

作用：使用同一个 SentenceTransformer 模型把文档片段和用户问题映射到归一化的 384 维向量空间，并缓存模型实例。
解决的问题：让中英文或措辞不同但语义相近的内容可以被召回；归一化向量使余弦距离排序稳定且可比较。
"""

from functools import lru_cache

from sentence_transformers import SentenceTransformer


MODEL_NAME = (
    "sentence-transformers/"
    "paraphrase-multilingual-MiniLM-L12-v2"
)


@lru_cache(maxsize=1)
def get_embedding_model() -> SentenceTransformer:
    return SentenceTransformer(MODEL_NAME)


def generate_embedding(text: str) -> list[float]:
    model = get_embedding_model()

    embedding = model.encode(
        text,
        normalize_embeddings=True,
    )

    return embedding.tolist()
