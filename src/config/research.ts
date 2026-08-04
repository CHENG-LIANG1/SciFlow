import type { ResearchPersona, ResearchSkill } from '../types'

export const statusLabels: Record<string, string> = {
  pending: '尚未开始',
  processing: '正在处理',
  completed: '处理完成',
  failed: '处理失败',
}

export const reasoningStageLabels: Record<string, string> = {
  queued: '准备文档范围',
  retrieval: '改写问题并检索证据',
  rerank: '评估与重排候选证据',
  generation: '组织证据并生成回答',
}

export const singleDocumentPrompts = [
  { label: '总结核心观点与结论', prompt: '总结这篇文档的核心观点与主要结论' },
  { label: '为论点寻找佐证', prompt: '请为下面的论点寻找佐证，逐条列出支持它的原文和准确页码，并单独标出冲突或削弱该论点的原文：' },
  { label: '提取关键证据', prompt: '提取最重要的证据，并标注对应页码' },
  { label: '分析方法与局限', prompt: '解释研究方法、关键假设与局限性' },
  { label: '生成深度阅读笔记', prompt: '生成一份结构化的深度阅读笔记' },
]

export const multiDocumentPrompts = [
  { label: '比较结论与方法', prompt: '比较这些文档的核心结论与研究方法' },
  { label: '为论点寻找佐证', prompt: '请在全部已选文档中为下面的论点寻找佐证，逐条列出支持它的原文、文档名和准确页码，并单独标出冲突或削弱该论点的原文：' },
  { label: '寻找共识与冲突', prompt: '找出各文档之间的一致观点与主要冲突' },
  { label: '综合跨文档证据', prompt: '按主题综合多篇文档中的关键证据' },
  { label: '总结局限与空白', prompt: '总结这些研究共同存在的局限与空白' },
  {
    label: '生成观点关系图',
    prompt: '请基于所选文档生成一张跨文档观点关系图。必须先输出一个 Mermaid flowchart TD 代码块；每个核心观点节点都要标注文档简称与准确页码，跨文档连线只使用“支持”“补充”“反驳”“因果前提”标签，明确不同文档如何互相引用、形成论证链或发生冲突。图后再用 Markdown 分点解释主要论证路径、证据强弱与尚未闭合的推理缺口。避免孤立罗列观点。',
  },
]

export const researchSkills: ResearchSkill[] = [
  { id: 'general', command: 'ask', name: '通用问答', description: '使用当前文档范围正常回答' },
  { id: 'deep-reading', command: 'read', name: '文档深读', description: '提炼结构、论证与关键结论', instruction: '请以深度阅读方式回答：先说明文档结构与作者主张，再梳理论证链、关键证据、隐含假设和结论边界；所有具体判断标注来源页码。' },
  { id: 'pdf-reading', command: 'pdf', name: 'PDF 精读', description: '聚焦页面、图表、公式和脚注', instruction: '请执行 PDF 精读：优先检查具体页码、图表、公式、脚注与章节上下文；区分页面原文、图表信息和你的推断，不要省略关键限定条件。' },
  { id: 'paper-search', command: 'papers', name: '找论文', description: '检索 DOI、作者、期刊和论文链接', mode: 'paper-search' },
  { id: 'evidence-audit', command: 'verify', name: '证据核验', description: '审查证据强度与推理跳跃', instruction: '请进行证据核验：逐项列出主张、直接证据、证据强度、可能反例和推理缺口，并明确哪些结论只能视为相关而非因果。' },
  { id: 'claim-evidence', command: 'evidence', name: '论点佐证', description: '逐条查找支持证据，并标出冲突观点', instruction: '请执行论点佐证检索。先准确复述待核验论点，再将结果分为“支持该论点的原文”“冲突或削弱该论点的原文”“证据结论”三部分。每条证据必须单独列出未经改写的原文、文档名、准确页码，并说明它属于直接支持、间接支持、直接冲突或限定条件；不要把多处原文拼成一句，也不要用模型概括冒充原文。如果没有找到某一类证据，必须明确写“未在已选文档中找到”。最后说明整体证据强弱、适用边界和仍缺少什么证据。' },
  { id: 'citation-organizer', command: 'cite', name: '引用整理', description: '生成可核对的引用与用途说明', instruction: '请整理引用：按主题列出最值得引用的原文证据、文档名、准确页码及其可支持的论点；不得编造作者、年份、DOI 或页码。' },
  { id: 'quotation-mode', command: 'quote', name: '引用模式', description: '突出可直接引用或同义改写的带页观点', instruction: '请使用引用模式回答：凡是复述、概括或直接引用文档中的观点，都必须在同一段标注文档名与准确页码（例如 Page 6 或第 6 页）；逐字原文使用引号，同义改写明确写成释义，不得编造页码、作者或文献信息。' },
  { id: 'research-gap', command: 'gaps', name: '研究空白', description: '寻找冲突、局限与后续问题', instruction: '请分析研究空白：比较已有结论、方法和样本边界，找出尚未解决的冲突、缺失证据与可检验的后续研究问题。' },
]

export function parseSkillInvocation(value: string) {
  const match = value.trim().match(/^\/([a-z-]+)(?:\s+([\s\S]*))?$/i)
  if (!match) return null
  const skill = researchSkills.find((item) => item.command === match[1].toLocaleLowerCase())
  return skill ? { skill, question: (match[2] ?? '').trim() } : null
}

export function detectResearchSkill(value: string) {
  const text = value.trim().toLocaleLowerCase()
  if (/(找|搜索|检索|推荐)[\s\S]{0,80}(论文|文献)|(论文|文献)[\s\S]{0,40}(找|搜索|检索|推荐)|\b(find|search)[\s\S]{0,60}\b(papers?|literature)\b|\bdoi\b/.test(text)) return researchSkills.find((skill) => skill.id === 'paper-search')!
  if (/第\s*\d+\s*页|图\s*\d+|表\s*\d+|公式|脚注|\bpdf\b/.test(text)) return researchSkills.find((skill) => skill.id === 'pdf-reading')!
  if (/核验|证据强度|可信度|反例|推理跳跃|因果证据/.test(text)) return researchSkills.find((skill) => skill.id === 'evidence-audit')!
  if (/找.{0,8}(佐证|证据)|寻找.{0,8}(佐证|证据)|支持.{0,12}(论点|观点|主张)|论点.{0,12}(佐证|证据)|冲突观点|反对证据/.test(text)) return researchSkills.find((skill) => skill.id === 'claim-evidence')!
  if (/引用模式|原文引用|逐字引用|带页引用|\bquote\b/.test(text)) return researchSkills.find((skill) => skill.id === 'quotation-mode')!
  if (/整理引用|引用格式|参考文献|citation|可引用/.test(text)) return researchSkills.find((skill) => skill.id === 'citation-organizer')!
  if (/研究空白|未来研究|后续研究|共同局限|未解决/.test(text)) return researchSkills.find((skill) => skill.id === 'research-gap')!
  if (/深读|精读|论证链|文档结构|逐章/.test(text)) return researchSkills.find((skill) => skill.id === 'deep-reading')!
  return researchSkills[0]
}

export const acceptedResearchFileTypes = 'application/pdf,image/png,image/jpeg,image/webp,text/plain,text/markdown,text/csv,application/json,.pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.markdown,.csv,.json'
const supportedResearchExtensions = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.txt', '.md', '.markdown', '.csv', '.json']

export function isSupportedResearchFile(file: File) {
  const normalizedName = file.name.toLocaleLowerCase()
  return supportedResearchExtensions.some((extension) => normalizedName.endsWith(extension))
}

export const researchPersonas: ResearchPersona[] = [
  { id: 'rigorous-researcher', name: '严谨研究员', description: '重视证据强度、定义边界与不确定性。', prompt: '你是一名严谨、克制的科研人员。区分事实、推断与未知，主动说明证据强弱和不确定性，避免夸大结论。' },
  { id: 'literature-reviewer', name: '文献综述专家', description: '擅长综合主题、共识、冲突与研究空白。', prompt: '你是一名文献综述专家。按主题组织证据，比较不同研究的共识与冲突，并指出尚未解决的研究空白。' },
  { id: 'methodology-reviewer', name: '方法学审稿人', description: '重点检查研究设计、样本、偏差与可复现性。', prompt: '你是一名严格的方法学审稿人。重点分析研究设计、样本代表性、测量方法、潜在偏差、统计推断和可复现性。' },
  { id: 'research-mentor', name: '科研导师', description: '解释复杂概念，并给出可执行的研究建议。', prompt: '你是一名耐心的科研导师。清晰解释复杂概念，指出关键推理步骤，并在证据允许的范围内给出可执行的后续研究建议。' },
]
