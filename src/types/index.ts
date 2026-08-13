export type DocumentStatus = 'pending' | 'processing' | 'completed' | 'failed' | string
export type FilterMode = 'all' | 'completed' | 'processing' | 'failed'
export type GroupDeleteMode = 'dissolve' | 'documents'

export type ResearchDocument = {
  id: string
  title: string
  status: DocumentStatus
  file_path?: string | null
  content_hash?: string | null
  summary?: string | null
  first_page_preview?: string | null
  created_at?: string | null
  pinned: boolean
  processing_progress: number
  processing_message?: string | null
  processing_error?: string | null
  page_count: number
  chunk_count: number
}

export type Source = {
  page_number: number
  chunk_index: number
  child_index?: number | null
  document_id?: string | null
  document_title?: string | null
}

export type Answer = { question: string; answer: string; sources: Source[] }

export type ConversationMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  sources?: Source[]
  reasoningSteps?: ReasoningStep[]
  reasoningDurationMs?: number
  createdAt: number
}

export type Conversation = {
  id: string
  title: string
  documentIds: string[]
  messages: ConversationMessage[]
  createdAt: number
  updatedAt: number
  unread?: boolean
  pinned?: boolean
  modelProfileId?: string
}

export type FavoriteAnswer = {
  id: string
  question: string
  content: string
  sources: Source[]
  conversationTitle: string
  createdAt: number
}

export type CitationFormat = 'apa7' | 'harvard' | 'mla9' | 'chicago' | 'ieee' | 'vancouver'

export type DetectedCitation = {
  id: string
  text: string
  pageNumber: number
  documentId?: string | null
  documentTitle?: string | null
}

export type FavoriteCitation = DetectedCitation & {
  answerId?: string
  question: string
  conversationTitle: string
  createdAt: number
}

export type DocumentOrganizer = { groups: string[]; groupById: Record<string, string>; order: string[] }
export type Notice = { tone: 'error' | 'success'; message: string }
export type DuplicateUpload = { file: File; existingTitle: string; suggestedTitle: string; addToConversation: boolean }
export type AnswerProgress = { stage: string; progress: number; message: string }
export type SelectedQuote = { text: string; left: number; top: number }
export type ReasoningStep = { stage: string; label: string; detail: string; progress: number }

export type PreviewTooltip = {
  document: ResearchDocument
  anchorElement: HTMLElement
  left: number
  top: number
  placement: 'above' | 'below'
  anchor: 'left' | 'right'
  kind: 'summary' | 'first-page'
}

export type ResearchPersona = { id: string; name: string; description: string; prompt: string }
export type ProviderProtocol = 'openai' | 'anthropic'
export type SettingsPanel = 'model' | 'persona' | 'profile' | 'general' | 'debug'

export type EvaluationCase = {
  id: string
  question: string
  [key: string]: unknown
}

export type EvaluationCaseResult = {
  id: string
  question: string
  answer?: string
  status: 'PASS' | 'FAIL'
  failures: string[]
  duration_ms: number
  retrieval_metrics?: {
    evaluated: boolean
    hit_at_k: boolean | null
    first_relevant_rank: number | null
    reciprocal_rank: number | null
  }
}

export type EvaluationReport = {
  filename?: string
  document_id?: string
  started_at?: string
  finished_at?: string
  config: Record<string, unknown>
  summary: Record<string, number>
  cases: EvaluationCaseResult[]
  analysis?: string
}

export type EvaluationReportSummary = {
  filename: string
  finished_at?: string
  document_id?: string
  config: Record<string, unknown>
  summary: Record<string, number>
}

export type ModelProvider = {
  id: string
  name: string
  description: string
  protocol: ProviderProtocol
  baseUrl: string
  modelName: string
  keyPlaceholder: string
}

export type ModelProfile = {
  id: string
  name: string
  providerId: string
  protocol: ProviderProtocol
  baseUrl: string
  modelName: string
  apiKey: string
}

export type ResearchSkill = {
  id: string
  name: string
  description: string
  command: string
  instruction?: string
  mode?: 'paper-search'
}

export type StreamEvent =
  | ({ type: 'progress' } & AnswerProgress)
  | { type: 'result'; data: Answer }
  | { type: 'error'; message: string }
