from fastapi import Query, Depends
from app.database import get_db
from app.rag_service import build_rag_prompt
from app.retrieval_service import retrieve_similar_chunks, expand_with_neighbors
from app.rag_service import build_context
from sqlalchemy.orm import Session
from app.llm_service import generate_answer

async def run_rag_pipeline(
    db: Session,
    document_id: str,
    question: str,
    limit: int = 5,
    neighbor_window: int = 1,
    neighbor_seed_count: int = 2,
) -> dict:
    rows = retrieve_similar_chunks(
        db=db,
        document_id=document_id,
        question=question,
        limit=limit,
    )

    # 所有向量检索直接命中的 Chunk 都保留
    direct_chunks = [
        chunk
        for chunk, _ in rows
    ]

    # 只扩展排名最靠前的若干个 Chunk
    neighbor_rows = rows[:neighbor_seed_count]

    neighbor_chunks = expand_with_neighbors(
        db=db,
        rows=neighbor_rows,
        window=neighbor_window,
    )

    # 原始命中与相邻 Chunk 合并，通过 id 去重
    chunk_map = {
        chunk.id: chunk
        for chunk in [
            *direct_chunks,
            *neighbor_chunks,
        ]
    }

    # 按论文中的页码和 Chunk 顺序组织 Context
    chunks = sorted(
        chunk_map.values(),
        key=lambda chunk: (
            chunk.page_number,
            chunk.chunk_index,
        ),
    )

    context = build_context(chunks)

    prompt = build_rag_prompt(
        question=question,
        context=context,
    )

    answer = await generate_answer(prompt)

    return {
        "question": question,
        "answer": answer,
        "source_count": len(rows),
        "context_chunk_count": len(chunks),
        "retrieved_sources": [
            {
                "id": chunk.id,
                "page_number": chunk.page_number,
                "chunk_index": chunk.chunk_index,
                "distance": distance,
            }
            for chunk, distance in rows
        ],
        "context_sources": [
            {
                "id": chunk.id,
                "page_number": chunk.page_number,
                "chunk_index": chunk.chunk_index,
            }
            for chunk in chunks
        ],
    }