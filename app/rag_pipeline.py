"""端到端 RAG 推理编排模块。

作用：串联向量召回、头部命中邻居扩展、去重排序、上下文构建和 LLM 回答，并返回检索证据元数据。
解决的问题：把 Agent 的“找资料—整理证据—生成答案”流程收敛到单一入口；保留全部直接命中保证召回，只扩展头部结果控制上下文噪声。
"""

from collections.abc import Awaitable, Callable

from fastapi import Query, Depends
from app.database import get_db
from app.rag_service import (
    build_multi_document_context,
    build_multi_document_rag_prompt,
    build_rag_prompt,
)
from app.retrieval_service import retrieve_similar_chunks, expand_with_neighbors
from app.rag_service import build_context
from sqlalchemy.orm import Session
from app.llm_service import generate_answer
from app.child_retrieval_service import retrieve_parent_chunks_via_children, retrieve_parent_chunks_via_multi_query_children
from app.reranker_service import rerank_child_results


ProgressCallback = Callable[[str, int, str], Awaitable[None]]

async def run_rag_pipeline(
    db: Session,
    document_id: str,
    question: str,
    limit: int = 5,
    neighbor_window: int = 1,
    neighbor_seed_count: int = 2,
    api_key: str | None = None,
    persona: str | None = None,
    provider_protocol: str = "openai",
    provider_base_url: str | None = None,
    model_name: str | None = None,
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
        persona=persona,
    )

    answer = await generate_answer(
        prompt,
        api_key=api_key,
        provider_protocol=provider_protocol,
        provider_base_url=provider_base_url,
        model_name=model_name,
    )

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


async def run_parent_child_rag_pipeline(
    db: Session,
    document_id: str,
    question: str,
    child_candidate_limit: int = 30,
    parent_limit: int = 5,
    api_key: str | None = None,
    persona: str | None = None,
    provider_protocol: str = "openai",
    provider_base_url: str | None = None,
    model_name: str | None = None,
) -> dict:
    """
    使用 Child Chunk 精确检索，
    使用对应 Parent Chunk 构建完整上下文。
    """
    rows = retrieve_parent_chunks_via_children(
        db=db,
        document_id=document_id,
        question=question,
        child_candidate_limit=child_candidate_limit,
        parent_limit=parent_limit,
    )

    parents = [
        parent
        for parent, _, _ in rows
    ]

    context = build_context(parents)

    prompt = build_rag_prompt(
        question=question,
        context=context,
        persona=persona,
    )

    answer = await generate_answer(
        prompt,
        api_key=api_key,
        provider_protocol=provider_protocol,
        provider_base_url=provider_base_url,
        model_name=model_name,
    )

    return {
        "question": question,
        "answer": answer,
        "source_count": len(rows),
        "context_chunk_count": len(parents),
        "retrieved_sources": [
            {
                "parent_id": parent.id,
                "child_id": matched_child.id,
                "page_number": parent.page_number,
                "chunk_index": parent.chunk_index,
                "child_index": matched_child.child_index,
                "distance": distance,
            }
            for parent, matched_child, distance in rows
        ],
        "context_sources": [
            {
                "id": parent.id,
                "page_number": parent.page_number,
                "chunk_index": parent.chunk_index,
            }
            for parent in parents
        ],
    }


async def run_advanced_rag_pipeline(
    db: Session,
    document_id: str,
    question: str,
    per_query_limit: int = 30,
    rerank_candidate_limit: int = 30,
    parent_limit: int = 5,
    api_key: str | None = None,
    persona: str | None = None,
    provider_protocol: str = "openai",
    provider_base_url: str | None = None,
    model_name: str | None = None,
) -> dict:
    """
    完整检索流程：

    1. Query Rewrite：将问题改写成多条查询
    2. Child Retrieval：检索小粒度 Child Chunk
    3. RRF：融合多条查询的排名
    4. Reranker：按照直接回答问题的能力重新排序
    5. Parent Retrieval：使用完整 Parent Chunk 构建上下文
    6. LLM：根据上下文生成答案
    """
    queries, fused_results = (
        await retrieve_parent_chunks_via_multi_query_children(
            db=db,
            document_id=document_id,
            question=question,
            per_query_limit=per_query_limit,
            rrf_candidate_limit=10,
            evidence_query_limit=20,
            parent_limit=rerank_candidate_limit,
            api_key=api_key,
            provider_protocol=provider_protocol,
            provider_base_url=provider_base_url,
            model_name=model_name,
        )
    )

    reranked_results = await rerank_child_results(
        question=question,
        results=fused_results,
        final_limit=parent_limit,
        api_key=api_key,
        provider_protocol=provider_protocol,
        provider_base_url=provider_base_url,
        model_name=model_name,
    )

    parents = [
        result.parent
        for result in reranked_results
    ]

    context = build_context(parents)

    prompt = build_rag_prompt(
        question=question,
        context=context,
        persona=persona,
    )

    answer = await generate_answer(
        prompt,
        api_key=api_key,
        provider_protocol=provider_protocol,
        provider_base_url=provider_base_url,
        model_name=model_name,
    )

    return {
        "question": question,
        "answer": answer,
        "rewritten_queries": queries,
        "rerank_candidate_count": len(fused_results),
        "source_count": len(reranked_results),
        "context_chunk_count": len(parents),
        "retrieved_sources": [
            {
                "parent_id": result.parent.id,
                "child_id": result.child.id,
                "page_number": result.parent.page_number,
                "chunk_index": result.parent.chunk_index,
                "child_index": result.child.child_index,
                "rrf_score": result.rrf_score,
                "matched_query_count": (
                    result.matched_query_count
                ),
                "distance": result.best_distance,
            }
            for result in reranked_results
        ],
        "context_sources": [
            {
                "id": parent.id,
                "page_number": parent.page_number,
                "chunk_index": parent.chunk_index,
            }
            for parent in parents
        ],
    }


async def run_multi_document_rag_pipeline(
    db: Session,
    document_titles: dict[str, str],
    question: str,
    image_pdf_paths: list[str] | None = None,
    progress_callback: ProgressCallback | None = None,
    per_query_limit: int = 50,
    rerank_candidate_limit: int = 40,
    parent_limit: int = 10,
    api_key: str | None = None,
    persona: str | None = None,
    provider_protocol: str = "openai",
    provider_base_url: str | None = None,
    model_name: str | None = None,
) -> dict:
    """在最多十篇已完成文档中执行一次联合检索、重排与回答。"""

    document_ids = list(document_titles)

    if progress_callback:
        await progress_callback(
            "retrieval",
            12,
            f"正在从 {len(document_ids)} 篇文档中改写查询并检索证据",
        )

    queries, fused_results = (
        await retrieve_parent_chunks_via_multi_query_children(
            db=db,
            document_id=None,
            document_ids=document_ids,
            question=question,
            per_query_limit=per_query_limit,
            rrf_candidate_limit=15,
            evidence_query_limit=25,
            parent_limit=rerank_candidate_limit,
            api_key=api_key,
            provider_protocol=provider_protocol,
            provider_base_url=provider_base_url,
            model_name=model_name,
        )
    )

    if progress_callback:
        await progress_callback(
            "rerank",
            48,
            f"已找到 {len(fused_results)} 条候选证据，正在进行相关性重排",
        )

    reranked_results = await rerank_child_results(
        question=question,
        results=fused_results,
        final_limit=parent_limit,
        api_key=api_key,
        provider_protocol=provider_protocol,
        provider_base_url=provider_base_url,
        model_name=model_name,
    )

    if progress_callback:
        await progress_callback(
            "generation",
            76,
            f"已选出 {len(reranked_results)} 条核心证据，正在生成联合回答",
        )

    context = build_multi_document_context(
        [
            (
                result.parent,
                document_titles[result.parent.document_id],
            )
            for result in reranked_results
        ]
    )
    prompt = build_multi_document_rag_prompt(
        question=question,
        context=context,
        persona=persona,
    )
    if image_pdf_paths:
        prompt += (
            "\n\n本次问题还附带了图像文档。请直接检查随请求提供的图像内容，"
            "把图中可见信息与上述文本证据一起分析；无法辨认的细节必须明确说明。"
        )
    generation_options = {
        "provider_protocol": provider_protocol,
        "provider_base_url": provider_base_url,
        "model_name": model_name,
    }
    if image_pdf_paths:
        generation_options["image_pdf_paths"] = image_pdf_paths
    answer = await generate_answer(prompt, api_key=api_key, **generation_options)

    if progress_callback:
        await progress_callback(
            "completed",
            100,
            "回答已生成",
        )

    return {
        "question": question,
        "answer": answer,
        "document_ids": document_ids,
        "rewritten_queries": queries,
        "rerank_candidate_count": len(fused_results),
        "source_count": len(reranked_results),
        "sources": [
            {
                "document_id": result.parent.document_id,
                "document_title": document_titles[result.parent.document_id],
                "page_number": result.parent.page_number,
                "chunk_index": result.parent.chunk_index,
                "child_index": result.child.child_index,
            }
            for result in reranked_results
        ],
    }
