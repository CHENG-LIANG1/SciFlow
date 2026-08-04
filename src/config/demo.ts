import type { Conversation, ReasoningStep, ResearchDocument, Source } from '../types'

export const demoMode = __SCIFLOW_DEMO_MODE__

export const demoDocuments: ResearchDocument[] = [
  {
    id: 'demo-transformers',
    title: 'Attention Is All You Need',
    status: 'completed',
    file_path: null,
    summary: 'Introduces the Transformer architecture and replaces recurrence with self-attention.',
    first_page_preview: 'The dominant sequence transduction models are based on complex recurrent or convolutional neural networks…',
    created_at: '2026-07-28T09:20:00Z',
    pinned: true,
    processing_progress: 100,
    page_count: 15,
    chunk_count: 48,
  },
  {
    id: 'demo-rag',
    title: 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks',
    status: 'completed',
    file_path: null,
    summary: 'Combines parametric generation with retrieved non-parametric memory for knowledge-intensive tasks.',
    first_page_preview: 'Large pre-trained language models have been shown to store factual knowledge in their parameters…',
    created_at: '2026-07-27T14:10:00Z',
    pinned: true,
    processing_progress: 100,
    page_count: 19,
    chunk_count: 61,
  },
  {
    id: 'demo-reranking',
    title: 'Lost in the Middle: How Language Models Use Long Contexts',
    status: 'completed',
    file_path: null,
    summary: 'Studies how answer quality changes with the position of relevant evidence in long contexts.',
    first_page_preview: 'While recent language models can take long contexts as input, relatively little is known about how well they use them…',
    created_at: '2026-07-26T11:35:00Z',
    pinned: false,
    processing_progress: 100,
    page_count: 18,
    chunk_count: 54,
  },
]

export const demoSources: Source[] = [
  { document_id: 'demo-rag', document_title: 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks', page_number: 2, chunk_index: 3 },
  { document_id: 'demo-transformers', document_title: 'Attention Is All You Need', page_number: 4, chunk_index: 9 },
  { document_id: 'demo-reranking', document_title: 'Lost in the Middle: How Language Models Use Long Contexts', page_number: 7, chunk_index: 16 },
]

export const demoReasoningSteps: ReasoningStep[] = [
  { stage: 'retrieval', label: '检索相关证据', detail: '从 3 篇文档的 163 个片段中定位相关内容', progress: 100 },
  { stage: 'reranking', label: '重排证据', detail: '按问题相关性与来源互补性筛选高质量片段', progress: 100 },
  { stage: 'generation', label: '综合回答', detail: '交叉核对论点并保留可追溯的页码引用', progress: 100 },
]

const initialAnswer = `## 核心结论

这三项工作可以看成一条连续的技术路径：**Transformer 提供高效的上下文建模能力，RAG 为模型接入可更新的外部知识，而长上下文研究则提醒我们“放进去”并不等于“有效使用”。**

RAG 的关键贡献，是把生成模型的参数化知识与可检索的外部记忆结合起来，从而让回答更容易更新和追溯（Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks，第 2 页）。

这一机制建立在 Transformer 的自注意力能力之上；不同位置的 token 可以直接建立依赖关系，避免循环结构带来的顺序计算瓶颈（Attention Is All You Need，第 4 页）。

但扩大上下文窗口并不能自动解决证据利用问题。实验显示，当关键证据位于长上下文中部时，模型表现往往下降，因此真实系统仍需要检索、重排与引用核验（Lost in the Middle: How Language Models Use Long Contexts，第 7 页）。

### 对 SciFlow 的启示

1. 先检索小而相关的证据集合，再交给模型综合。
2. 对候选片段重排，降低关键证据被长上下文淹没的风险。
3. 在答案中保留文档与页码，让用户可以回到原文核验。

因此，一个可靠的研究助手不应只追求更长的上下文，而应把**检索质量、证据位置和可验证引用**作为同一条链路来设计。`

const demoCreatedAt = Date.parse('2026-07-29T08:30:00Z')

export const demoConversation: Conversation = {
  id: 'demo-conversation',
  title: 'RAG 与长上下文的研究脉络',
  documentIds: demoDocuments.map((document) => document.id),
  createdAt: demoCreatedAt,
  updatedAt: demoCreatedAt + 65_000,
  pinned: true,
  messages: [
    {
      id: 'demo-question',
      role: 'user',
      content: '结合这三篇论文，解释 Transformer、RAG 和长上下文研究之间的关系，并给出对研究助手设计的启示。',
      createdAt: demoCreatedAt,
    },
    {
      id: 'demo-answer',
      role: 'assistant',
      content: initialAnswer,
      sources: demoSources,
      reasoningSteps: demoReasoningSteps,
      reasoningDurationMs: 2840,
      createdAt: demoCreatedAt + 65_000,
    },
  ],
}

export function createDemoAnswer(question: string, language: 'zh-CN' | 'en') {
  if (language === 'en') {
    return `## Demo synthesis

Your question was: **${question}**

The three papers suggest a practical design principle: use the Transformer for synthesis, retrieval to narrow the evidence set, and reranking to keep decisive passages prominent. RAG connects generation to updateable external evidence (Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks, page 2).

Self-attention makes it possible to model relationships across a sequence efficiently (Attention Is All You Need, page 4). However, long-context experiments show that relevant evidence can still be underused when it appears in the middle of the prompt (Lost in the Middle: How Language Models Use Long Contexts, page 7).

For a research assistant, the robust pipeline is therefore **retrieve → rerank → synthesize → cite**. This is a simulated response for the public demo; the local edition processes your own documents with the real backend.`
  }

  return `## Demo 分析

你问的是：**${question}**

三篇论文共同指向一个实用原则：用 Transformer 完成上下文综合，用检索缩小证据范围，再通过重排让关键片段保持显著。RAG 将生成过程连接到可更新的外部证据（Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks，第 2 页）。

自注意力让序列中不同位置能够高效建立联系（Attention Is All You Need，第 4 页）；但长上下文实验也说明，位于提示中部的相关证据仍可能没有被充分利用（Lost in the Middle: How Language Models Use Long Contexts，第 7 页）。

因此，研究助手更稳健的链路是：**检索 → 重排 → 综合 → 引用**。这是公开展示版的模拟回答；本地版会通过真实后端处理你自己的文档。`
}
