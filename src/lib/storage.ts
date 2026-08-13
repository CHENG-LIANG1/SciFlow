import { modelProviders } from '../config/models'
import type { CitationFormat, Conversation, DocumentOrganizer, FavoriteAnswer, FavoriteCitation, ModelProfile, ProviderProtocol } from '../types'

export const storageKeys = {
  conversations: 'sciflow-conversations-v2',
  activeConversation: 'sciflow-active-conversation-v2',
  documentOrganizer: 'sciflow-document-organizer-v1',
  legacyApiKey: 'sciflow-moonshot-api-key-v1',
  apiKey: 'sciflow-model-api-key-v2',
  provider: 'sciflow-model-provider-v2',
  protocol: 'sciflow-model-protocol-v2',
  baseUrl: 'sciflow-model-base-url-v2',
  modelName: 'sciflow-model-name-v2',
  persona: 'sciflow-research-persona-v1',
  customPersona: 'sciflow-custom-persona-v1',
  profileName: 'sciflow-profile-name-v1',
  profileAvatar: 'sciflow-profile-avatar-v1',
  favoriteAnswers: 'sciflow-favorite-answers-v1',
  favoriteCitations: 'sciflow-favorite-citations-v1',
  defaultCitationFormat: 'sciflow-default-citation-format-v1',
  modelProfiles: 'sciflow-model-profiles-v1',
  defaultModelProfile: 'sciflow-default-model-profile-v1',
  latestHandledDocument: 'sciflow-latest-handled-document-v1',
  sidebarWidth: 'sciflow-sidebar-width-v1',
  favoritesWidth: 'sciflow-favorites-width-v2',
  debugMode: 'sciflow-debug-mode-v1',
} as const

export function loadPanelWidth(key: string, fallback: number, min: number, max: number) {
  const stored = Number(localStorage.getItem(key))
  return Number.isFinite(stored) && stored >= min && stored <= max ? stored : fallback
}

export function loadStoredApiKey() {
  return localStorage.getItem(storageKeys.apiKey) ?? localStorage.getItem(storageKeys.legacyApiKey) ?? ''
}

function getStoredProvider() {
  const storedId = localStorage.getItem(storageKeys.provider) ?? 'moonshot'
  return modelProviders.find((provider) => provider.id === storedId) ?? modelProviders[0]
}

function createLegacyModelProfile(): ModelProfile {
  const provider = getStoredProvider()
  return {
    id: 'default-model-profile',
    name: provider.name,
    providerId: provider.id,
    protocol: (localStorage.getItem(storageKeys.protocol) as ProviderProtocol | null) ?? provider.protocol,
    baseUrl: localStorage.getItem(storageKeys.baseUrl) ?? provider.baseUrl,
    modelName: localStorage.getItem(storageKeys.modelName) ?? provider.modelName,
    apiKey: loadStoredApiKey(),
  }
}

export function loadModelProfiles(): ModelProfile[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKeys.modelProfiles) ?? '[]') as ModelProfile[]
    const profiles = parsed.filter((profile) => profile && profile.id && profile.name && ['openai', 'anthropic'].includes(profile.protocol))
    return profiles.length > 0 ? profiles : [createLegacyModelProfile()]
  } catch {
    return [createLegacyModelProfile()]
  }
}

export function loadDocumentOrganizer(): DocumentOrganizer {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKeys.documentOrganizer) ?? '{}') as Partial<DocumentOrganizer>
    return {
      groups: Array.isArray(parsed.groups) ? parsed.groups : [],
      groupById: parsed.groupById ?? {},
      order: Array.isArray(parsed.order) ? parsed.order : [],
    }
  } catch {
    return { groups: [], groupById: {}, order: [] }
  }
}

export function createConversation(): Conversation {
  const now = Date.now()
  return { id: crypto.randomUUID(), title: '新会话', documentIds: [], messages: [], createdAt: now, updatedAt: now }
}

export function loadConversations(): Conversation[] {
  try {
    const stored = localStorage.getItem(storageKeys.conversations)
    if (!stored) return [createConversation()]
    const parsed = JSON.parse(stored) as Conversation[]
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [createConversation()]
  } catch {
    return [createConversation()]
  }
}

export function loadFavoriteAnswers(): FavoriteAnswer[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKeys.favoriteAnswers) ?? '[]') as FavoriteAnswer[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function loadFavoriteCitations(): FavoriteCitation[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKeys.favoriteCitations) ?? '[]') as FavoriteCitation[]
    return Array.isArray(parsed) ? parsed.filter((citation) => citation?.id && citation?.text && citation?.pageNumber) : []
  } catch {
    return []
  }
}

export function loadDefaultCitationFormat(): CitationFormat {
  const stored = localStorage.getItem(storageKeys.defaultCitationFormat)
  return ['apa7', 'harvard', 'mla9', 'chicago', 'ieee', 'vancouver'].includes(stored ?? '')
    ? stored as CitationFormat
    : 'apa7'
}

const initialConversations = loadConversations()
const initialModelProfiles = loadModelProfiles()
const storedDefaultModelProfileId = localStorage.getItem(storageKeys.defaultModelProfile)
const initialDefaultModelProfileId = initialModelProfiles.some((profile) => profile.id === storedDefaultModelProfileId)
  ? storedDefaultModelProfileId!
  : initialModelProfiles[0].id
const initialModelProfile = initialModelProfiles.find((profile) => profile.id === initialDefaultModelProfileId) ?? initialModelProfiles[0]
const storedActiveConversationId = localStorage.getItem(storageKeys.activeConversation)
const initialActiveConversationId = initialConversations.some((conversation) => conversation.id === storedActiveConversationId)
  ? storedActiveConversationId!
  : initialConversations[0].id

export const initialAppState = {
  conversations: initialConversations,
  modelProfiles: initialModelProfiles,
  defaultModelProfileId: initialDefaultModelProfileId,
  modelProfile: initialModelProfile,
  activeConversationId: initialActiveConversationId,
  selectedDocumentIds: initialConversations.find((conversation) => conversation.id === initialActiveConversationId)?.documentIds ?? [],
}
