import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { LogoMark } from './components/brand/LogoMark'
import { MarkdownContent } from './components/research/MarkdownContent'
import { ReasoningTrace } from './components/research/ReasoningTrace'
import { CustomSelect } from './components/ui/CustomSelect'
import { Icon } from './components/ui/Icon'
import { PdfPreview } from './features/documents/PdfPreview'
import { FavoritesDrawer } from './features/favorites/FavoritesDrawer'
import { CitationComposer } from './features/citations/CitationComposer'
import { DebugEvaluationPanel } from './features/debug/DebugEvaluationPanel'
import { modelProviders } from './config/models'
import { createDemoAnswer, demoConversation, demoDocuments, demoMode, demoReasoningSteps, demoSources } from './config/demo'
import { citationFormatOptions } from './lib/citations'
import { detectAppLanguage, getAppCopy, languageStorageKey, type AppLanguage } from './i18n'
import { loadAppTheme, themeOptions, themeStorageKey, type AppTheme } from './theme'
import {
  acceptedResearchFileTypes,
  detectResearchSkill,
  isSupportedResearchFile,
  multiDocumentPrompts,
  parseSkillInvocation,
  reasoningStageLabels,
  researchPersonas,
  researchSkills,
  singleDocumentPrompts,
  statusLabels,
} from './config/research'
import { isValidProviderUrl, previousUserQuestion, uniquePageSources } from './lib/research'
import {
  createConversation,
  initialAppState,
  loadDocumentOrganizer,
  loadDefaultCitationFormat,
  loadFavoriteAnswers,
  loadFavoriteCitations,
  loadPanelWidth,
  storageKeys,
} from './lib/storage'
import type {
  Answer,
  AnswerProgress,
  CitationFormat,
  Conversation,
  ConversationMessage,
  DocumentOrganizer,
  DetectedCitation,
  DuplicateUpload,
  FavoriteAnswer,
  FavoriteCitation,
  GroupDeleteMode,
  ModelProfile,
  Notice,
  PreviewTooltip,
  ProviderProtocol,
  ReasoningStep,
  ResearchDocument,
  ResearchSkill,
  SelectedQuote,
  SettingsPanel,
  Source,
  StreamEvent,
} from './types'

const {
  conversations: conversationsStorageKey,
  activeConversation: activeConversationStorageKey,
  documentOrganizer: documentOrganizerStorageKey,
  persona: personaStorageKey,
  customPersona: customPersonaStorageKey,
  profileName: profileNameStorageKey,
  profileAvatar: profileAvatarStorageKey,
  favoriteAnswers: favoriteAnswersStorageKey,
  favoriteCitations: favoriteCitationsStorageKey,
  defaultCitationFormat: defaultCitationFormatStorageKey,
  modelProfiles: modelProfilesStorageKey,
  defaultModelProfile: defaultModelProfileStorageKey,
  latestHandledDocument: latestHandledDocumentStorageKey,
  sidebarWidth: sidebarWidthStorageKey,
  favoritesWidth: favoritesWidthStorageKey,
  debugMode: debugModeStorageKey,
} = storageKeys

const {
  conversations: initialConversations,
  modelProfiles: initialModelProfiles,
  defaultModelProfileId: initialDefaultModelProfileId,
  modelProfile: initialModelProfile,
  activeConversationId: initialActiveConversationId,
  selectedDocumentIds: initialSelectedDocumentIds,
} = initialAppState

function App() {
  const [documents, setDocuments] = useState<ResearchDocument[]>(demoMode ? demoDocuments : [])
  const [conversations, setConversations] = useState<Conversation[]>(demoMode ? [demoConversation] : initialConversations)
  const [activeConversationId, setActiveConversationId] = useState(demoMode ? demoConversation.id : initialActiveConversationId)
  const [selectedIds, setSelectedIds] = useState<string[]>(demoMode ? demoConversation.documentIds : initialSelectedDocumentIds)
  const [documentManagerOpen, setDocumentManagerOpen] = useState(false)
  const [documentOrganizer, setDocumentOrganizer] = useState<DocumentOrganizer>(loadDocumentOrganizer)
  const [activeGroup, setActiveGroup] = useState('全部')
  const [newGroupName, setNewGroupName] = useState('')
  const [editingGroup, setEditingGroup] = useState<string | null>(null)
  const [groupRenameValue, setGroupRenameValue] = useState('')
  const [groupToDelete, setGroupToDelete] = useState<string | null>(null)
  const [groupDeleteMode, setGroupDeleteMode] = useState<GroupDeleteMode>('dissolve')
  const [managerSelectedIds, setManagerSelectedIds] = useState<string[]>([])
  const [bulkNewGroupName, setBulkNewGroupName] = useState('')
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [draggingDocumentId, setDraggingDocumentId] = useState<string | null>(null)
  const [previewTooltip, setPreviewTooltip] = useState<PreviewTooltip | null>(null)
  const [activeConversationMenuId, setActiveConversationMenuId] = useState<string | null>(null)
  const [editingConversation, setEditingConversation] = useState<Conversation | null>(null)
  const [deletingConversation, setDeletingConversation] = useState<Conversation | null>(null)
  const [conversationRenameValue, setConversationRenameValue] = useState('')
  const [draggingConversationId, setDraggingConversationId] = useState<string | null>(null)
  const [recentDockOpen, setRecentDockOpen] = useState(false)
  const [sidebarWidth, setSidebarWidth] = useState(() => loadPanelWidth(sidebarWidthStorageKey, 340, 260, 480))
  const [favoritesWidth, setFavoritesWidth] = useState(() => loadPanelWidth(favoritesWidthStorageKey, 720, 480, 900))
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsPanel, setSettingsPanel] = useState<SettingsPanel>('general')
  const [debugMode, setDebugMode] = useState(() => localStorage.getItem(debugModeStorageKey) === 'true')
  const [clearDataConfirmOpen, setClearDataConfirmOpen] = useState(false)
  const [isClearingData, setIsClearingData] = useState(false)
  const [language, setLanguage] = useState<AppLanguage>(detectAppLanguage)
  const [theme, setTheme] = useState<AppTheme>(loadAppTheme)
  const [modelProfiles, setModelProfiles] = useState<ModelProfile[]>(initialModelProfiles)
  const [defaultModelProfileId, setDefaultModelProfileId] = useState(initialDefaultModelProfileId)
  const [editingModelProfileId, setEditingModelProfileId] = useState(initialModelProfile.id)
  const [draftProfileName, setDraftProfileName] = useState(initialModelProfile.name)
  const [draftProviderId, setDraftProviderId] = useState(initialModelProfile.providerId)
  const [draftProviderProtocol, setDraftProviderProtocol] = useState<ProviderProtocol>(initialModelProfile.protocol)
  const [draftProviderBaseUrl, setDraftProviderBaseUrl] = useState(initialModelProfile.baseUrl)
  const [draftModelName, setDraftModelName] = useState(initialModelProfile.modelName)
  const [draftApiKey, setDraftApiKey] = useState(initialModelProfile.apiKey)
  const [modelEditorOpen, setModelEditorOpen] = useState(false)
  const [modelEditorMode, setModelEditorMode] = useState<'create' | 'edit'>('create')
  const [modelEditorError, setModelEditorError] = useState('')
  const [profileDeleteArmed, setProfileDeleteArmed] = useState(false)
  const [showApiKey, setShowApiKey] = useState(false)
  const [selectedPersonaId, setSelectedPersonaId] = useState(() => localStorage.getItem(personaStorageKey) ?? researchPersonas[0].id)
  const [draftPersonaId, setDraftPersonaId] = useState(() => localStorage.getItem(personaStorageKey) ?? researchPersonas[0].id)
  const [customPersona, setCustomPersona] = useState(() => localStorage.getItem(customPersonaStorageKey) ?? '')
  const [draftCustomPersona, setDraftCustomPersona] = useState(() => localStorage.getItem(customPersonaStorageKey) ?? '')
  const [profileName, setProfileName] = useState(() => {
    const storedName = localStorage.getItem(profileNameStorageKey)
    return !storedName || storedName === '你' ? 'User' : storedName
  })
  const [profileAvatar, setProfileAvatar] = useState(() => localStorage.getItem(profileAvatarStorageKey) ?? '')
  const [favoriteAnswers, setFavoriteAnswers] = useState<FavoriteAnswer[]>(loadFavoriteAnswers)
  const [favoriteCitations, setFavoriteCitations] = useState<FavoriteCitation[]>(loadFavoriteCitations)
  const [defaultCitationFormat, setDefaultCitationFormat] = useState<CitationFormat>(loadDefaultCitationFormat)
  const [latestHandledDocumentId, setLatestHandledDocumentId] = useState(() => localStorage.getItem(latestHandledDocumentStorageKey))
  const [favoritesOpen, setFavoritesOpen] = useState(false)
  const [selectedFavoriteId, setSelectedFavoriteId] = useState<string | null>(null)
  const [externalDragActive, setExternalDragActive] = useState(false)
  const [question, setQuestion] = useState('')
  const [slashSkillIndex, setSlashSkillIndex] = useState(0)
  const [answerProgress, setAnswerProgress] = useState<AnswerProgress | null>(null)
  const [reasoningSteps, setReasoningSteps] = useState<ReasoningStep[]>([])
  const [isLoadingDocuments, setIsLoadingDocuments] = useState(true)
  const [isUploading, setIsUploading] = useState(false)
  const [isAsking, setIsAsking] = useState(false)
  const [askingConversationId, setAskingConversationId] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [search, setSearch] = useState('')
  const [managerSearchOpen, setManagerSearchOpen] = useState(false)
  const [editingDocument, setEditingDocument] = useState<ResearchDocument | null>(null)
  const [deletingDocument, setDeletingDocument] = useState<ResearchDocument | null>(null)
  const [previewingDocument, setPreviewingDocument] = useState<ResearchDocument | null>(null)
  const [previewPage, setPreviewPage] = useState(1)
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null)
  const [selectedQuote, setSelectedQuote] = useState<SelectedQuote | null>(null)
  const [quoteContext, setQuoteContext] = useState<string | null>(null)
  const [citationComposer, setCitationComposer] = useState<DetectedCitation | null>(null)
  const [duplicateUpload, setDuplicateUpload] = useState<DuplicateUpload | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const copy = getAppCopy(language)
  const [isMutating, setIsMutating] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const activeConversationIdRef = useRef(activeConversationId)
  const questionInputRef = useRef<HTMLTextAreaElement>(null)
  const composerDockRef = useRef<HTMLDivElement>(null)
  const bulkMoveRef = useRef<HTMLDivElement>(null)
  const externalDragDepthRef = useRef(0)
  const recentDockCloseTimerRef = useRef<number | null>(null)

  const loadDocuments = useCallback(async () => {
    if (demoMode) {
      setDocuments(demoDocuments)
      setIsLoadingDocuments(false)
      return
    }
    try {
      const response = await fetch('/api/documents?page_size=100')
      if (!response.ok) throw new Error('无法读取文档列表')
      const data = (await response.json()) as ResearchDocument[]
      setDocuments(data)
    } catch {
      // The empty library state remains available while the backend is offline.
    } finally {
      setIsLoadingDocuments(false)
    }
  }, [])

  useEffect(() => {
    void loadDocuments()
  }, [loadDocuments])

  useEffect(() => {
    if (!documents.some((document) => document.status === 'processing')) return
    const interval = window.setInterval(() => void loadDocuments(), 2500)
    return () => window.clearInterval(interval)
  }, [documents, loadDocuments])

  useEffect(() => {
    setAnswerProgress(null)
  }, [selectedIds])

  useEffect(() => {
    setConversations((current) => current.map((conversation) => {
      if (conversation.id !== activeConversationId) return conversation
      const unchanged = conversation.documentIds.length === selectedIds.length
        && conversation.documentIds.every((id, index) => id === selectedIds[index])
      return unchanged ? conversation : { ...conversation, documentIds: selectedIds, updatedAt: Date.now() }
    }))
  }, [activeConversationId, selectedIds])

  useEffect(() => {
    localStorage.setItem(conversationsStorageKey, JSON.stringify(conversations))
    localStorage.setItem(activeConversationStorageKey, activeConversationId)
  }, [activeConversationId, conversations])

  useEffect(() => localStorage.setItem(sidebarWidthStorageKey, String(sidebarWidth)), [sidebarWidth])
  useEffect(() => localStorage.setItem(favoritesWidthStorageKey, String(favoritesWidth)), [favoritesWidth])

  useEffect(() => {
    localStorage.setItem(debugModeStorageKey, String(debugMode))
    if (!debugMode && settingsPanel === 'debug') setSettingsPanel('general')
  }, [debugMode, settingsPanel])

  useEffect(() => {
    activeConversationIdRef.current = activeConversationId
  }, [activeConversationId])

  useEffect(() => {
    if (!previewTooltip) return
    const dismissWhenAnchorIsInactive = () => {
      const anchor = previewTooltip.anchorElement
      if (!anchor.isConnected || (!anchor.matches(':hover') && !anchor.matches(':focus-visible'))) {
        setPreviewTooltip(null)
      }
    }
    const timer = window.setInterval(dismissWhenAnchorIsInactive, 120)
    window.addEventListener('scroll', dismissWhenAnchorIsInactive, true)
    window.addEventListener('resize', dismissWhenAnchorIsInactive)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('scroll', dismissWhenAnchorIsInactive, true)
      window.removeEventListener('resize', dismissWhenAnchorIsInactive)
    }
  }, [previewTooltip])

  useEffect(() => {
    if (!selectedQuote) return
    const dismissSelectionAction = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Element && target.closest('.selection-followup-action')) return
      setSelectedQuote(null)
    }
    const dismissOnViewportChange = () => setSelectedQuote(null)
    document.addEventListener('pointerdown', dismissSelectionAction)
    window.addEventListener('scroll', dismissOnViewportChange, true)
    window.addEventListener('resize', dismissOnViewportChange)
    return () => {
      document.removeEventListener('pointerdown', dismissSelectionAction)
      window.removeEventListener('scroll', dismissOnViewportChange, true)
      window.removeEventListener('resize', dismissOnViewportChange)
    }
  }, [selectedQuote])

  useEffect(() => {
    localStorage.setItem(documentOrganizerStorageKey, JSON.stringify(documentOrganizer))
  }, [documentOrganizer])

  useEffect(() => {
    const existingIds = new Set(documents.map((document) => document.id))
    setManagerSelectedIds((current) => current.filter((id) => existingIds.has(id)))
  }, [documents])

  useEffect(() => {
    if (documentManagerOpen) return
    setManagerSelectedIds([])
    setManagerSearchOpen(false)
    setSearch('')
    setBulkMoveOpen(false)
    setBulkNewGroupName('')
    setBulkDeleteOpen(false)
  }, [documentManagerOpen])

  useEffect(() => {
    if (notice?.tone !== 'success') return
    const timer = window.setTimeout(() => setNotice((current) => current === notice ? null : current), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (!settingsOpen) return
    setSelectedPersonaId(draftPersonaId)
    setCustomPersona(draftCustomPersona.trim())
    localStorage.setItem(personaStorageKey, draftPersonaId)
    localStorage.setItem(customPersonaStorageKey, draftCustomPersona.trim())
  }, [draftCustomPersona, draftPersonaId, settingsOpen])

  useEffect(() => {
    localStorage.setItem(modelProfilesStorageKey, JSON.stringify(modelProfiles))
    localStorage.setItem(defaultModelProfileStorageKey, defaultModelProfileId)
  }, [defaultModelProfileId, modelProfiles])

  useEffect(() => {
    localStorage.setItem(profileNameStorageKey, profileName.trim() || 'User')
    if (profileAvatar) localStorage.setItem(profileAvatarStorageKey, profileAvatar)
    else localStorage.removeItem(profileAvatarStorageKey)
  }, [profileAvatar, profileName])

  useEffect(() => {
    localStorage.setItem(languageStorageKey, language)
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    localStorage.setItem(themeStorageKey, theme)
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme === 'paper' ? 'light' : 'dark'
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute(
      'content',
      themeOptions.find((option) => option.value === theme)?.colors[0] ?? '#080d0a',
    )
  }, [theme])

  useEffect(() => {
    localStorage.setItem(favoriteAnswersStorageKey, JSON.stringify(favoriteAnswers))
  }, [favoriteAnswers])

  useEffect(() => {
    localStorage.setItem(favoriteCitationsStorageKey, JSON.stringify(favoriteCitations))
  }, [favoriteCitations])

  useEffect(() => {
    localStorage.setItem(defaultCitationFormatStorageKey, defaultCitationFormat)
  }, [defaultCitationFormat])

  useEffect(() => {
    if (!activeConversationMenuId) return

    const closeOnOutsideInteraction = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Element && target.closest('.conversation-menu, .conversation-menu-trigger')) return
      setActiveConversationMenuId(null)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveConversationMenuId(null)
    }

    document.addEventListener('pointerdown', closeOnOutsideInteraction)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideInteraction)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [activeConversationMenuId])

  useEffect(() => {
    if (!previewingDocument) return

    const previousOverflow = document.body.style.overflow
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreviewingDocument(null)
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [previewingDocument])

  const readyDocuments = useMemo(
    () => documents.filter((document) => document.status === 'completed'),
    [documents],
  )
  const latestReadyDocument = useMemo(
    () => [...readyDocuments].sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())[0] ?? null,
    [readyDocuments],
  )

  useEffect(() => {
    if (!latestReadyDocument || !selectedIds.includes(latestReadyDocument.id)) return
    setLatestHandledDocumentId(latestReadyDocument.id)
  }, [latestReadyDocument, selectedIds])

  useEffect(() => {
    if (latestHandledDocumentId) localStorage.setItem(latestHandledDocumentStorageKey, latestHandledDocumentId)
    else localStorage.removeItem(latestHandledDocumentStorageKey)
  }, [latestHandledDocumentId])

  const activeConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === activeConversationId) ?? conversations[0],
    [activeConversationId, conversations],
  )

  const activeModelProfileId = modelProfiles.some((profile) => profile.id === activeConversation.modelProfileId)
    ? activeConversation.modelProfileId!
    : defaultModelProfileId
  const activeModelProfile = modelProfiles.find((profile) => profile.id === activeModelProfileId) ?? modelProfiles[0]
  const { apiKey, protocol: providerProtocol, baseUrl: providerBaseUrl, modelName } = activeModelProfile
  const configuredModelProfiles = useMemo(
    () => modelProfiles.filter((profile) => profile.apiKey.trim().length >= 10 && Boolean(profile.modelName.trim()) && isValidProviderUrl(profile.baseUrl)),
    [modelProfiles],
  )

  useEffect(() => {
    const input = questionInputRef.current
    if (!input) return
    input.style.height = 'auto'
    const contentHeight = input.scrollHeight
    input.style.height = `${Math.min(Math.max(contentHeight, 44), 160)}px`
    input.style.overflowY = contentHeight > 160 ? 'auto' : 'hidden'
  }, [activeConversation.id, question])

  useEffect(() => {
    if (activeConversation.messages.length === 0) return
    const frame = window.requestAnimationFrame(() => composerDockRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }))
    return () => window.cancelAnimationFrame(frame)
  }, [activeConversation.id, activeConversation.messages.length])

  useEffect(() => {
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false
    const handleDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      externalDragDepthRef.current += 1
      setExternalDragActive(true)
    }
    const handleDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
      setExternalDragActive(true)
    }
    const handleDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return
      externalDragDepthRef.current = Math.max(0, externalDragDepthRef.current - 1)
      if (externalDragDepthRef.current === 0) setExternalDragActive(false)
    }
    const handleDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      externalDragDepthRef.current = 0
      setExternalDragActive(false)
      const files = Array.from(event.dataTransfer?.files ?? [])
      const supportedFiles = files.filter(isSupportedResearchFile)
      if (supportedFiles.length === 0) {
        setNotice({ tone: 'error', message: '支持 PDF、图片、TXT/Markdown、CSV 和 JSON 文件。' })
        return
      }
      if (selectedIds.length >= 10) {
        setNotice({ tone: 'error', message: '当前会话已达到 10 篇文档上限。' })
        return
      }
      if (supportedFiles.length > 1) {
        setNotice({ tone: 'error', message: '当前一次处理一个文件，已选择第一项上传。' })
      }
      void uploadDocument(supportedFiles[0], false, true)
    }

    window.addEventListener('dragenter', handleDragEnter)
    window.addEventListener('dragover', handleDragOver)
    window.addEventListener('dragleave', handleDragLeave)
    window.addEventListener('drop', handleDrop)
    return () => {
      window.removeEventListener('dragenter', handleDragEnter)
      window.removeEventListener('dragover', handleDragOver)
      window.removeEventListener('dragleave', handleDragLeave)
      window.removeEventListener('drop', handleDrop)
    }
  }, [activeConversation.id, activeConversation.messages.length, selectedIds])

  const selectedDocuments = useMemo(
    () => selectedIds.map((id) => documents.find((document) => document.id === id)).filter((document): document is ResearchDocument => Boolean(document)),
    [documents, selectedIds],
  )

  const missingDocumentIds = useMemo(
    () => selectedIds.filter((id) => !documents.some((document) => document.id === id)),
    [documents, selectedIds],
  )

  const scopeReady = selectedIds.length > 0 && selectedIds.every((id) => documents.some((document) => document.id === id && document.status === 'completed'))
  const explicitSkillInvocation = parseSkillInvocation(question)
  const activeResearchSkill = explicitSkillInvocation?.skill ?? detectResearchSkill(question)
  const slashSkillMatch = question.match(/^\/([^\s]*)$/)
  const slashSkillQuery = slashSkillMatch?.[1].toLocaleLowerCase() ?? ''
  const slashSkillOptions = slashSkillMatch
    ? researchSkills.filter((skill) => skill.command.includes(slashSkillQuery) || skill.name.toLocaleLowerCase().includes(slashSkillQuery))
    : []
  const slashSkillMenuOpen = slashSkillOptions.length > 0
  const activeSlashSkillIndex = Math.min(slashSkillIndex, Math.max(0, slashSkillOptions.length - 1))
  const paperSearchActive = activeResearchSkill.mode === 'paper-search'
  const composerReady = paperSearchActive || scopeReady
  const hasSendableQuestion = explicitSkillInvocation ? Boolean(explicitSkillInvocation.question) : Boolean(question.trim())
  const selectedFavorite = favoriteAnswers.find((favorite) => favorite.id === selectedFavoriteId) ?? favoriteAnswers[0] ?? null
  const apiKeyConfigured = demoMode || (apiKey.trim().length >= 10 && isValidProviderUrl(providerBaseUrl) && Boolean(modelName.trim()))
  const activeProviderName = activeModelProfile.name
  const activePersonaPrompt = selectedPersonaId === 'custom'
    ? customPersona.trim()
    : researchPersonas.find((persona) => persona.id === selectedPersonaId)?.prompt ?? researchPersonas[0].prompt

  useEffect(() => {
    if (!slashSkillMenuOpen) return
    const dismissSlashMenu = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (questionInputRef.current?.contains(target)) return
      if (target instanceof Element && target.closest('.slash-skill-menu')) return
      setQuestion((current) => /^\/[^\s]*$/.test(current) ? '' : current)
      setSlashSkillIndex(0)
    }
    document.addEventListener('pointerdown', dismissSlashMenu)
    return () => document.removeEventListener('pointerdown', dismissSlashMenu)
  }, [slashSkillMenuOpen])

  useEffect(() => {
    if (!bulkMoveOpen) return
    const dismissBulkMove = (event: PointerEvent) => {
      if (!bulkMoveRef.current?.contains(event.target as Node)) setBulkMoveOpen(false)
    }
    document.addEventListener('pointerdown', dismissBulkMove)
    return () => document.removeEventListener('pointerdown', dismissBulkMove)
  }, [bulkMoveOpen])

  useEffect(() => {
    if (managerSelectedIds.length === 0) setBulkMoveOpen(false)
  }, [managerSelectedIds.length])

  const visibleDocuments = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return documents
      .filter((document) => {
        if (activeGroup !== '全部' && documentOrganizer.groupById[document.id] !== activeGroup) return false
        return !query || document.title.toLocaleLowerCase().includes(query)
      })
      .sort((a, b) => {
        const pinned = Number(b.pinned) - Number(a.pinned)
        if (pinned) return pinned
        const aOrder = documentOrganizer.order.indexOf(a.id)
        const bOrder = documentOrganizer.order.indexOf(b.id)
        if (aOrder >= 0 || bOrder >= 0) return (aOrder < 0 ? Number.MAX_SAFE_INTEGER : aOrder) - (bOrder < 0 ? Number.MAX_SAFE_INTEGER : bOrder)
        return a.title.localeCompare(b.title)
      })
  }, [activeGroup, documentOrganizer, documents, search])

  const pinnedQuickDocuments = useMemo(() => documents.filter((document) => document.pinned).slice(0, 4), [documents])
  const recentQuickDocuments = useMemo(() => documents
    .filter((document) => !document.pinned)
    .sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())
    .slice(0, 6), [documents])

  function toggleDocument(document: ResearchDocument) {
    if (document.status !== 'completed') {
      setNotice({ tone: 'error', message: '文档处理完成后才能加入问答范围。' })
      return
    }

    const nextIds = selectedIds.includes(document.id)
      ? selectedIds.filter((id) => id !== document.id)
      : [...selectedIds, document.id]

    if (nextIds.length > 10) {
      setNotice({ tone: 'error', message: '一次最多选择 10 篇文档。' })
      return
    }

    changeDocumentScope(nextIds)
  }

  function applyPresetPrompt(prompt: string) {
    setQuestion(prompt.replace(/\s*\n\s*/g, ''))
    window.requestAnimationFrame(() => questionInputRef.current?.focus())
  }

  function applySlashSkill(skill: ResearchSkill) {
    setQuestion(`/${skill.command} `)
    setSlashSkillIndex(0)
    window.requestAnimationFrame(() => questionInputRef.current?.focus())
  }

  function openRecentDock() {
    if (recentDockCloseTimerRef.current !== null) window.clearTimeout(recentDockCloseTimerRef.current)
    recentDockCloseTimerRef.current = null
    setRecentDockOpen(true)
  }

  function scheduleRecentDockClose() {
    if (recentDockCloseTimerRef.current !== null) window.clearTimeout(recentDockCloseTimerRef.current)
    recentDockCloseTimerRef.current = window.setTimeout(() => {
      setRecentDockOpen(false)
      recentDockCloseTimerRef.current = null
    }, 520)
  }

  function beginPanelResize(event: ReactPointerEvent, panel: 'sidebar' | 'favorites') {
    if (window.innerWidth <= 900) return
    event.preventDefault()
    const startX = event.clientX
    const startWidth = panel === 'sidebar' ? sidebarWidth : favoritesWidth
    document.body.classList.add('is-panel-resizing')

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (panel === 'sidebar') {
        setSidebarWidth(Math.min(480, Math.max(260, startWidth + moveEvent.clientX - startX)))
        return
      }
      const maximum = Math.max(480, Math.min(900, window.innerWidth - 24))
      setFavoritesWidth(Math.min(maximum, Math.max(480, startWidth + startX - moveEvent.clientX)))
    }
    const handlePointerUp = () => {
      document.body.classList.remove('is-panel-resizing')
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
    }
    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
  }

  async function copyAnswer(message: ConversationMessage) {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopiedMessageId(message.id)
      window.setTimeout(() => setCopiedMessageId((current) => current === message.id ? null : current), 1800)
    } catch {
      setNotice({ tone: 'error', message: '复制失败，请检查浏览器剪贴板权限。' })
    }
  }

  function toggleFavoriteAnswer(message: ConversationMessage, questionText: string) {
    const alreadyFavorite = favoriteAnswers.some((favorite) => favorite.id === message.id)
    if (alreadyFavorite) {
      setFavoriteAnswers((current) => current.filter((favorite) => favorite.id !== message.id))
      setSelectedFavoriteId((current) => current === message.id ? null : current)
      setNotice({ tone: 'success', message: '已从收藏夹移除。' })
      return
    }
    const favorite: FavoriteAnswer = {
      id: message.id,
      question: questionText || '收藏的回答',
      content: message.content,
      sources: uniquePageSources(message.sources),
      conversationTitle: activeConversation.title,
      createdAt: Date.now(),
    }
    setFavoriteAnswers((current) => [favorite, ...current])
    setNotice({ tone: 'success', message: '回答已收藏。' })
  }

  function toggleFavoriteCitation(citation: DetectedCitation, message?: ConversationMessage, questionText = '', conversationTitle = activeConversation.title) {
    const alreadyFavorite = favoriteCitations.some((favorite) => favorite.id === citation.id)
    if (alreadyFavorite) {
      setFavoriteCitations((current) => current.filter((favorite) => favorite.id !== citation.id))
      setNotice({ tone: 'success', message: '引用已从收藏夹移除。' })
      return
    }
    const favorite: FavoriteCitation = {
      ...citation,
      answerId: message?.id,
      question: questionText || '收藏的引用',
      conversationTitle,
      createdAt: Date.now(),
    }
    setFavoriteCitations((current) => [favorite, ...current])
    setNotice({ tone: 'success', message: '引用已收藏。' })
  }

  async function paraphraseCitation(citation: DetectedCitation) {
    if (demoMode) {
      return language === 'en'
        ? `The cited evidence on page ${citation.pageNumber} supports a retrieval-first approach in which claims remain traceable to their source.`
        : `第 ${citation.pageNumber} 页的证据支持“先检索、再综合”的研究路径，并使结论可以回溯到原始来源。`
    }
    const response = await fetch('/api/documents/citations/paraphrase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Model-API-Key': apiKey.trim() },
      body: JSON.stringify({
        text: citation.text,
        document_title: citation.documentTitle,
        page_number: citation.pageNumber,
        citation_format: defaultCitationFormat,
        provider_protocol: providerProtocol,
        provider_base_url: providerBaseUrl.trim(),
        model_name: modelName.trim(),
      }),
    })
    const result = (await response.json()) as { paraphrase?: string; detail?: string }
    if (!response.ok || !result.paraphrase) throw new Error(result.detail || 'AI 改写失败，请检查模型配置。')
    return result.paraphrase
  }

  function openFavorites() {
    setFavoritesOpen(true)
    setSelectedFavoriteId((current) => current && favoriteAnswers.some((favorite) => favorite.id === current)
      ? current
      : favoriteAnswers[0]?.id ?? null)
  }

  function removeFavorite(favoriteId: string) {
    setFavoriteAnswers((current) => current.filter((favorite) => favorite.id !== favoriteId))
    setSelectedFavoriteId((current) => current === favoriteId ? null : current)
  }

  function removeFavoriteCitation(citationId: string) {
    setFavoriteCitations((current) => current.filter((citation) => citation.id !== citationId))
  }

  function captureAnswerSelection(event: ReactMouseEvent<HTMLDivElement>) {
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      setSelectedQuote(null)
      return
    }
    const range = selection.getRangeAt(0)
    if (!event.currentTarget.contains(range.commonAncestorContainer)) {
      setSelectedQuote(null)
      return
    }
    const text = selection.toString().trim()
    if (!text) {
      setSelectedQuote(null)
      return
    }
    const rect = range.getBoundingClientRect()
    const actionWidth = 30
    setSelectedQuote({
      text,
      left: Math.max(12, Math.min(window.innerWidth - actionWidth - 12, rect.left + rect.width / 2 - actionWidth / 2)),
      top: rect.top > 54 ? rect.top - 42 : rect.bottom + 8,
    })
  }

  function addSelectedQuoteToQuestion() {
    if (!selectedQuote) return
    const excerpt = selectedQuote.text.length > 1200 ? `${selectedQuote.text.slice(0, 1200)}…` : selectedQuote.text
    setQuoteContext(excerpt)
    window.getSelection()?.removeAllRanges()
    setSelectedQuote(null)
    window.requestAnimationFrame(() => {
      composerDockRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
      questionInputRef.current?.focus()
    })
  }

  function addPdfQuoteToQuestion(text: string, document: ResearchDocument, page: number) {
    const excerpt = text.length > 1200 ? `${text.slice(0, 1200)}…` : text
    setQuoteContext(`${excerpt}\n— ${document.title}，第 ${page} 页`)
    setPreviewingDocument(null)
    window.requestAnimationFrame(() => {
      composerDockRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
      questionInputRef.current?.focus()
    })
  }

  function openSourcePage(source: Source) {
    const sourceDocument = documents.find((document) => document.id === source.document_id)
      ?? documents.find((document) => document.title === source.document_title)
    if (!sourceDocument?.file_path) {
      setNotice({ tone: demoMode ? 'success' : 'error', message: demoMode ? '展示版保留了引用与页码；原文 PDF 预览请在本地版体验。' : '引用文档已删除或暂时无法预览。' })
      return
    }
    setPreviewPage(Math.max(1, source.page_number || 1))
    setPreviewingDocument(sourceDocument)
  }

  function openDocumentPreview(document: ResearchDocument, page = 1) {
    if (!document.file_path) {
      setNotice({ tone: demoMode ? 'success' : 'error', message: demoMode ? '这是预置的示例文档；上传和原文预览功能请在本地版体验。' : '文档文件暂时无法预览。' })
      return
    }
    setPreviewPage(Math.max(1, page))
    setPreviewingDocument(document)
  }

  function openSettings(panel?: SettingsPanel) {
    editModelProfile(activeModelProfileId)
    setDraftPersonaId(selectedPersonaId)
    setDraftCustomPersona(customPersona)
    setShowApiKey(false)
    if (panel) setSettingsPanel(panel)
    setSettingsOpen(true)
  }

  function updateProfileAvatar(file: File) {
    if (!file.type.startsWith('image/')) {
      setNotice({ tone: 'error', message: '请选择图片作为头像。' })
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setNotice({ tone: 'error', message: '头像图片不能超过 5 MB。' })
      return
    }
    const imageUrl = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      const size = Math.min(image.naturalWidth, image.naturalHeight)
      const canvas = document.createElement('canvas')
      canvas.width = 256
      canvas.height = 256
      const context = canvas.getContext('2d')
      if (context) {
        context.drawImage(image, (image.naturalWidth - size) / 2, (image.naturalHeight - size) / 2, size, size, 0, 0, 256, 256)
        setProfileAvatar(canvas.toDataURL('image/jpeg', 0.86))
      }
      URL.revokeObjectURL(imageUrl)
      if (avatarInputRef.current) avatarInputRef.current.value = ''
    }
    image.onerror = () => {
      URL.revokeObjectURL(imageUrl)
      setNotice({ tone: 'error', message: '无法读取这张头像图片。' })
    }
    image.src = imageUrl
  }

  function editModelProfile(profileId: string) {
    const profile = modelProfiles.find((item) => item.id === profileId)
    if (!profile) return
    setEditingModelProfileId(profile.id)
    setDraftProfileName(profile.name)
    setDraftApiKey(profile.apiKey)
    setDraftProviderId(profile.providerId)
    setDraftProviderProtocol(profile.protocol)
    setDraftProviderBaseUrl(profile.baseUrl)
    setDraftModelName(profile.modelName)
    setProfileDeleteArmed(false)
  }

  function addModelProfile() {
    const provider = modelProviders[0]
    setEditingModelProfileId(crypto.randomUUID())
    setDraftProfileName(`模型配置 ${configuredModelProfiles.length + 1}`)
    setDraftProviderId(provider.id)
    setDraftProviderProtocol(provider.protocol)
    setDraftProviderBaseUrl(provider.baseUrl)
    setDraftModelName(provider.modelName)
    setDraftApiKey('')
    setModelEditorMode('create')
    setModelEditorError('')
    setProfileDeleteArmed(false)
    setShowApiKey(false)
    setModelEditorOpen(true)
  }

  function openModelProfileEditor(profileId: string) {
    editModelProfile(profileId)
    setModelEditorMode('edit')
    setModelEditorError('')
    setShowApiKey(false)
    setModelEditorOpen(true)
  }

  function closeModelProfileEditor() {
    setModelEditorOpen(false)
    setModelEditorError('')
    setProfileDeleteArmed(false)
    setShowApiKey(false)
  }

  function saveModelProfile() {
    const name = draftProfileName.trim()
    const baseUrl = draftProviderBaseUrl.trim()
    const nextModelName = draftModelName.trim()
    const nextApiKey = draftApiKey.trim()

    if (!name || !nextModelName || !isValidProviderUrl(baseUrl) || nextApiKey.length < 10) {
      setModelEditorError(copy.settings.modelConfigurationIncomplete)
      return
    }

    const profile: ModelProfile = {
      id: editingModelProfileId,
      name,
      providerId: draftProviderId,
      protocol: draftProviderProtocol,
      baseUrl,
      modelName: nextModelName,
      apiKey: nextApiKey,
    }

    setModelProfiles((current) => [
      ...current.filter((item) => item.id !== profile.id && item.apiKey.trim().length >= 10 && Boolean(item.modelName.trim()) && isValidProviderUrl(item.baseUrl)),
      profile,
    ])
    if (modelEditorMode === 'create' || configuredModelProfiles.length === 0) {
      setDefaultModelProfileId(profile.id)
    }
    closeModelProfileEditor()
  }

  function deleteEditingModelProfile() {
    if (!profileDeleteArmed) {
      setProfileDeleteArmed(true)
      return
    }
    const remaining = configuredModelProfiles.filter((profile) => profile.id !== editingModelProfileId)
    const provider = modelProviders[0]
    const fallback = remaining[0] ?? {
      id: crypto.randomUUID(),
      name: provider.name,
      providerId: provider.id,
      protocol: provider.protocol,
      baseUrl: provider.baseUrl,
      modelName: provider.modelName,
      apiKey: '',
    }
    setModelProfiles(remaining.length ? remaining : [fallback])
    setConversations((current) => current.map((conversation) => conversation.modelProfileId === editingModelProfileId
      ? { ...conversation, modelProfileId: fallback.id }
      : conversation))
    if (defaultModelProfileId === editingModelProfileId) setDefaultModelProfileId(fallback.id)
    closeModelProfileEditor()
  }

  function chooseConversationModelProfile(profileId: string) {
    if (!modelProfiles.some((profile) => profile.id === profileId)) return
    setDefaultModelProfileId(profileId)
    setConversations((current) => current.map((conversation) => conversation.id === activeConversationId
      ? { ...conversation, modelProfileId: profileId, updatedAt: Date.now() }
      : conversation))
  }

  function chooseModelProvider(nextProviderId: string) {
    const provider = modelProviders.find((item) => item.id === nextProviderId)
    if (!provider) return
    setDraftProviderId(provider.id)
    setDraftProviderProtocol(provider.protocol)
    setDraftProviderBaseUrl(provider.baseUrl)
    setDraftModelName(provider.modelName)
  }

  function changeDocumentScope(nextIds: string[]) {
    const normalizedIds = [...new Set(nextIds)].slice(0, 10)
    if (selectedIds.length > 0 && normalizedIds.length === 0) {
      setNotice({ tone: 'error', message: '当前会话至少需要保留 1 篇文档。' })
      return
    }

    setSelectedIds(normalizedIds)
    if (activeConversation.messages.length > 0) {
      setNotice({ tone: 'success', message: `当前会话的文档范围已更新为 ${normalizedIds.length} 篇。` })
    }
  }

  function startNewConversation() {
    if (isAsking) return
    if (activeConversation.messages.length === 0) {
      setNotice(null)
      window.requestAnimationFrame(() => {
        composerDockRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
        questionInputRef.current?.focus()
      })
      return
    }
    const conversation = { ...createConversation(), modelProfileId: activeModelProfileId }
    setConversations((current) => [conversation, ...current])
    setActiveConversationId(conversation.id)
    setSelectedIds([])
    setQuestion('')
    setQuoteContext(null)
    setAnswerProgress(null)
    setNotice(null)
  }

  function openConversation(conversation: Conversation) {
    if (conversation.id === activeConversationId) return
    setActiveConversationId(conversation.id)
    setSelectedIds(conversation.documentIds)
    setQuestion('')
    setQuoteContext(null)
    setAnswerProgress(null)
    setNotice(null)
    setConversations((current) => current.map((item) => item.id === conversation.id ? { ...item, unread: false } : item))
  }

  function addDocumentToConversation(document: ResearchDocument) {
    if (document.status !== 'completed') {
      setNotice({ tone: 'error', message: '文档处理完成后才能拖入会话。' })
      return
    }
    if (selectedIds.includes(document.id)) return
    if (selectedIds.length >= 10) {
      setNotice({ tone: 'error', message: '一次最多选择 10 篇文档。' })
      return
    }
    changeDocumentScope([...selectedIds, document.id])
    setDocumentManagerOpen(false)
  }

  function moveDocument(sourceId: string, targetId: string) {
    if (sourceId === targetId) return
    setDocumentOrganizer((current) => {
      const allIds = documents.map((document) => document.id)
      const order = [...current.order, ...allIds.filter((id) => !current.order.includes(id))].filter((id) => id !== sourceId)
      const targetIndex = order.indexOf(targetId)
      order.splice(targetIndex < 0 ? order.length : targetIndex, 0, sourceId)
      return { ...current, order }
    })
  }

  function createGroup() {
    const name = newGroupName.trim()
    if (!name) return
    if (documentOrganizer.groups.includes(name)) {
      setActiveGroup(name)
      setNotice({ tone: 'error', message: `分组“${name}”已经存在。` })
      return
    }
    setDocumentOrganizer((current) => ({ ...current, groups: [...current.groups, name] }))
    setActiveGroup(name)
    setNewGroupName('')
    setNotice({ tone: 'success', message: `已创建分组“${name}”。` })
  }

  function renameGroup() {
    if (!editingGroup) return
    const name = groupRenameValue.trim()
    if (!name) return
    if (name !== editingGroup && documentOrganizer.groups.includes(name)) {
      setNotice({ tone: 'error', message: `分组“${name}”已经存在。` })
      return
    }
    setDocumentOrganizer((current) => ({
      ...current,
      groups: current.groups.map((group) => group === editingGroup ? name : group),
      groupById: Object.fromEntries(Object.entries(current.groupById).map(([id, group]) => [id, group === editingGroup ? name : group])),
    }))
    if (activeGroup === editingGroup) setActiveGroup(name)
    setEditingGroup(null)
    setGroupRenameValue('')
    setNotice({ tone: 'success', message: `分组已重命名为“${name}”。` })
  }

  function openGroupDeletion(group: string) {
    setGroupToDelete(group)
    setGroupDeleteMode('dissolve')
  }

  function toggleManagerDocument(documentId: string) {
    setManagerSelectedIds((current) => current.includes(documentId)
      ? current.filter((id) => id !== documentId)
      : [...current, documentId])
  }

  function toggleVisibleManagerDocuments() {
    const visibleIds = visibleDocuments.map((document) => document.id)
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => managerSelectedIds.includes(id))
    setManagerSelectedIds((current) => allVisibleSelected
      ? current.filter((id) => !visibleIds.includes(id))
      : [...current, ...visibleIds.filter((id) => !current.includes(id))])
  }

  function moveManagerSelectionToGroup(targetGroup: string) {
    if (managerSelectedIds.length === 0) return
    const selectionCount = managerSelectedIds.length
    setDocumentOrganizer((current) => {
      const groupById = { ...current.groupById }
      managerSelectedIds.forEach((id) => {
        if (targetGroup === '__ungrouped__') delete groupById[id]
        else groupById[id] = targetGroup
      })
      return { ...current, groupById }
    })
    setManagerSelectedIds([])
    setBulkMoveOpen(false)
    setNotice({ tone: 'success', message: targetGroup === '__ungrouped__' ? `已将 ${selectionCount} 篇文档移出分组。` : `已将 ${selectionCount} 篇文档移至“${targetGroup}”。` })
  }

  function createGroupForManagerSelection() {
    const name = bulkNewGroupName.trim()
    if (!name || managerSelectedIds.length === 0) return
    const selectionCount = managerSelectedIds.length
    setDocumentOrganizer((current) => ({
      ...current,
      groups: current.groups.includes(name) ? current.groups : [...current.groups, name],
      groupById: {
        ...current.groupById,
        ...Object.fromEntries(managerSelectedIds.map((id) => [id, name])),
      },
    }))
    setActiveGroup(name)
    setBulkNewGroupName('')
    setManagerSelectedIds([])
    setBulkMoveOpen(false)
    setNotice({ tone: 'success', message: `已将 ${selectionCount} 篇文档放入“${name}”。` })
  }

  function addManagerSelectionToConversation() {
    const selectedDocuments = documents.filter((document) => managerSelectedIds.includes(document.id))
    if (selectedDocuments.length === 0 || selectedDocuments.some((document) => document.status !== 'completed')) {
      setNotice({ tone: 'error', message: '只有处理完成的文档可以加入会话，请调整当前选择。' })
      return
    }
    const readySelection = selectedDocuments.map((document) => document.id)

    const newIds = readySelection.filter((id) => !selectedIds.includes(id))
    const availableSlots = Math.max(0, 10 - selectedIds.length)
    const addedIds = newIds.slice(0, availableSlots)
    if (addedIds.length === 0) {
      setNotice({ tone: newIds.length === 0 ? 'success' : 'error', message: newIds.length === 0 ? '选中的文档已在当前会话中。' : '当前会话已达到 10 篇文档上限。' })
      setManagerSelectedIds([])
      return
    }

    changeDocumentScope([...selectedIds, ...addedIds])
    setManagerSelectedIds([])
    setNotice({
      tone: newIds.length > addedIds.length ? 'error' : 'success',
      message: newIds.length > addedIds.length
        ? `已加入 ${addedIds.length} 篇文档，当前会话最多支持 10 篇。`
        : `已将 ${addedIds.length} 篇文档加入当前会话。`,
    })
  }

  function dissolveGroup(group: string) {
    setDocumentOrganizer((current) => ({
      ...current,
      groups: current.groups.filter((item) => item !== group),
      groupById: Object.fromEntries(Object.entries(current.groupById).filter(([, assignedGroup]) => assignedGroup !== group)),
    }))
    if (activeGroup === group) setActiveGroup('全部')
    setGroupToDelete(null)
    setNotice({ tone: 'success', message: `已解散分组“${group}”，其中的文档已移至未分组。` })
  }

  async function deleteGroupWithDocuments(group: string) {
    const groupDocuments = documents.filter((document) => documentOrganizer.groupById[document.id] === group)
    if (groupDocuments.length === 0) {
      dissolveGroup(group)
      return
    }

    if (demoMode) {
      const deletedIds = groupDocuments.map((document) => document.id)
      setDocuments((current) => current.filter((document) => !deletedIds.includes(document.id)))
      setSelectedIds((current) => current.filter((id) => !deletedIds.includes(id)))
      setDocumentOrganizer((current) => ({
        ...current,
        groups: current.groups.filter((item) => item !== group),
        order: current.order.filter((id) => !deletedIds.includes(id)),
        groupById: Object.fromEntries(Object.entries(current.groupById).filter(([id]) => !deletedIds.includes(id))),
      }))
      setGroupToDelete(null)
      setNotice({ tone: 'success', message: '已在当前 Demo 会话中移除该分组及文档；刷新页面即可恢复。' })
      return
    }

    setIsMutating(true)
    try {
      const results = await Promise.allSettled(groupDocuments.map(async (document) => {
        const response = await fetch(`/api/documents/${document.id}`, { method: 'DELETE' })
        if (!response.ok) {
          const result = (await response.json().catch(() => ({}))) as { detail?: string }
          throw new Error(result.detail ?? '删除失败')
        }
        return document.id
      }))
      const deletedIds = results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : [])
      const failedCount = results.length - deletedIds.length

      setDocuments((current) => current.filter((document) => !deletedIds.includes(document.id)))
      setManagerSelectedIds((current) => current.filter((id) => !deletedIds.includes(id)))
      if (activeConversation.messages.length === 0) {
        setSelectedIds((current) => current.filter((id) => !deletedIds.includes(id)))
      }
      setDocumentOrganizer((current) => ({
        ...current,
        groups: failedCount === 0 ? current.groups.filter((item) => item !== group) : current.groups,
        order: current.order.filter((id) => !deletedIds.includes(id)),
        groupById: Object.fromEntries(Object.entries(current.groupById).filter(([id]) => !deletedIds.includes(id))),
      }))
      if (failedCount === 0 && activeGroup === group) setActiveGroup('全部')
      setGroupToDelete(null)
      setNotice(failedCount > 0
        ? { tone: 'error', message: `已删除 ${deletedIds.length} 篇，${failedCount} 篇删除失败并保留在分组中。` }
        : { tone: 'success', message: `已删除分组“${group}”及其中 ${deletedIds.length} 篇文档。` })
    } finally {
      setIsMutating(false)
    }
  }

  function confirmGroupDeletion() {
    if (!groupToDelete) return
    if (groupDeleteMode === 'dissolve') dissolveGroup(groupToDelete)
    else void deleteGroupWithDocuments(groupToDelete)
  }

  function showPreviewTooltip(document: ResearchDocument, element: HTMLElement, kind: PreviewTooltip['kind'] = 'summary') {
    const rect = element.getBoundingClientRect()
    const anchor = kind === 'first-page' ? 'left' : 'right'
    const width = Math.min(kind === 'first-page' ? 420 : 380, window.innerWidth - 32)
    const estimatedHeight = kind === 'first-page' ? 214 : 176
    const placement = kind === 'first-page'
      ? (rect.top >= estimatedHeight + 12 ? 'above' : 'below')
      : (rect.bottom + estimatedHeight + 12 <= window.innerHeight ? 'below' : 'above')
    setPreviewTooltip({
      document,
      anchorElement: element,
      left: Math.max(16, Math.min(window.innerWidth - width - 16, anchor === 'left' ? rect.left : rect.right - width + 38)),
      top: placement === 'below' ? rect.bottom + 8 : Math.max(16, rect.top - estimatedHeight - 8),
      placement,
      anchor,
      kind,
    })
  }

  function appendMessage(conversationId: string, message: ConversationMessage) {
    setConversations((current) => current.map((conversation) => conversation.id === conversationId
      ? { ...conversation, messages: [...conversation.messages, message], updatedAt: Date.now() }
      : conversation))
  }

  function updateConversation(conversationId: string, payload: Partial<Pick<Conversation, 'title' | 'pinned'>>) {
    setConversations((current) => current.map((conversation) => conversation.id === conversationId
      ? { ...conversation, ...payload, updatedAt: Date.now() }
      : conversation))
    setActiveConversationMenuId(null)
  }

  function deleteConversation(conversationId: string) {
    if (conversations.length === 1) {
      const emptyConversation = { ...createConversation(), modelProfileId: activeModelProfileId }
      setConversations([emptyConversation])
      setActiveConversationId(emptyConversation.id)
      setSelectedIds([])
      setQuestion('')
      setQuoteContext(null)
      setAnswerProgress(null)
      setReasoningSteps([])
      setDeletingConversation(null)
      setActiveConversationMenuId(null)
      setNotice(null)
      window.requestAnimationFrame(() => {
        composerDockRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
        questionInputRef.current?.focus()
      })
      return
    }

    const remaining = conversations.filter((conversation) => conversation.id !== conversationId)
    setConversations(remaining)
    if (activeConversationId === conversationId) {
      const next = [...remaining].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt)[0]
      setActiveConversationId(next.id)
      setSelectedIds(next.documentIds)
      setQuestion('')
      setQuoteContext(null)
      setAnswerProgress(null)
    }
    setDeletingConversation(null)
    setActiveConversationMenuId(null)
  }

  async function clearWorkspaceData() {
    setIsClearingData(true)
    try {
      if (demoMode) {
        setDocuments(demoDocuments)
        setConversations([demoConversation])
        setActiveConversationId(demoConversation.id)
        setSelectedIds(demoConversation.documentIds)
        setDocumentOrganizer({ groups: [], groupById: {}, order: [] })
        setFavoriteAnswers([])
        setFavoriteCitations([])
        setQuestion('')
        setQuoteContext(null)
        setClearDataConfirmOpen(false)
        setSettingsOpen(false)
        setNotice({ tone: 'success', message: 'Demo 数据已恢复为初始状态。' })
        return
      }
      const response = await fetch('/api/documents', { method: 'DELETE' })
      if (!response.ok) {
        const result = (await response.json().catch(() => ({}))) as { detail?: string }
        throw new Error(result.detail ?? copy.settings.clearDataError)
      }

      const emptyConversation = { ...createConversation(), modelProfileId: activeModelProfileId }
      setDocuments([])
      setConversations([emptyConversation])
      setActiveConversationId(emptyConversation.id)
      setSelectedIds([])
      setDocumentOrganizer({ groups: [], groupById: {}, order: [] })
      setActiveGroup('全部')
      setManagerSelectedIds([])
      setFavoriteAnswers([])
      setFavoriteCitations([])
      setSelectedFavoriteId(null)
      setLatestHandledDocumentId(null)
      setQuestion('')
      setQuoteContext(null)
      setAnswerProgress(null)
      setReasoningSteps([])
      setSelectedQuote(null)
      setCitationComposer(null)
      setPreviewingDocument(null)
      setPreviewTooltip(null)
      setRecentDockOpen(false)
      setFavoritesOpen(false)
      setDocumentManagerOpen(false)
      setClearDataConfirmOpen(false)
      setSettingsOpen(false)
      setNotice({ tone: 'success', message: copy.settings.clearDataSuccess })
      window.requestAnimationFrame(() => questionInputRef.current?.focus())
    } catch {
      setNotice({ tone: 'error', message: copy.settings.clearDataError })
    } finally {
      setIsClearingData(false)
    }
  }

  function moveConversation(sourceId: string, targetId: string) {
    if (sourceId === targetId) return
    setConversations((current) => {
      const source = current.find((conversation) => conversation.id === sourceId)
      const target = current.find((conversation) => conversation.id === targetId)
      if (!source || !target) return current
      const next = current.filter((conversation) => conversation.id !== sourceId)
      const targetIndex = next.findIndex((conversation) => conversation.id === targetId)
      next.splice(targetIndex < 0 ? next.length : targetIndex, 0, { ...source, pinned: Boolean(target.pinned) })
      return next
    })
  }

  async function uploadDocument(file: File, allowDuplicate = false, addToConversation = false) {
    if (!isSupportedResearchFile(file)) {
      setNotice({ tone: 'error', message: '请选择 PDF、图片、TXT/Markdown、CSV 或 JSON 文件。' })
      return
    }

    if (demoMode) {
      setNotice({ tone: 'success', message: '公开展示版不会上传文件。下载本地版后，文件只会保存在你自己的电脑上。' })
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }

    setIsUploading(true)
    setNotice(null)
    const body = new FormData()
    body.append('file', file)

    try {
      const response = await fetch(`/api/documents/upload${allowDuplicate ? '?allow_duplicate=true' : ''}`, { method: 'POST', body })
      const result = (await response.json()) as {
        document?: ResearchDocument
        detail?: string | {
          code: string
          message: string
          existing_document: ResearchDocument
          suggested_title: string
        }
      }

      if (response.status === 409 && typeof result.detail === 'object' && result.detail.code === 'duplicate_document') {
        setDuplicateUpload({
          file,
          existingTitle: result.detail.existing_document.title,
          suggestedTitle: result.detail.suggested_title,
          addToConversation,
        })
        return
      }

      if (!response.ok || !result.document) {
        throw new Error(typeof result.detail === 'string' ? result.detail : '上传失败')
      }
      setDocuments((current) => [result.document!, ...current.filter((item) => item.id !== result.document!.id)])
      setDuplicateUpload(null)
      if (addToConversation && result.document.status === 'completed' && !selectedIds.includes(result.document.id)) {
        changeDocumentScope([...selectedIds, result.document.id].slice(0, 10))
        setDocumentManagerOpen(false)
        setNotice({ tone: 'success', message: `“${result.document.title}”已加入当前会话。` })
      } else {
        setDocumentManagerOpen(true)
        setNotice({ tone: 'success', message: `“${result.document.title}”已上传；处理完成后可加入会话。` })
      }
      window.setTimeout(() => void loadDocuments(), 1000)
    } catch (error) {
      setNotice({ tone: 'error', message: error instanceof Error ? error.message : '上传失败，请稍后重试。' })
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function updateDocument(documentId: string, payload: { title?: string; pinned?: boolean }) {
    if (demoMode) {
      setDocuments((current) => current.map((document) => document.id === documentId ? { ...document, ...payload } : document))
      setNotice({ tone: 'success', message: '已在当前 Demo 会话中更新；刷新页面即可恢复。' })
      return true
    }
    setIsMutating(true)
    try {
      const response = await fetch(`/api/documents/${documentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = (await response.json()) as ResearchDocument & { detail?: string }
      if (!response.ok) throw new Error(result.detail ?? '更新失败')
      setDocuments((current) => current.map((document) => document.id === documentId ? result : document))
      return true
    } catch (error) {
      setNotice({ tone: 'error', message: error instanceof Error ? error.message : '更新失败，请稍后重试。' })
      return false
    } finally {
      setIsMutating(false)
    }
  }

  async function deleteDocument(document: ResearchDocument) {
    if (demoMode) {
      setDocuments((current) => current.filter((item) => item.id !== document.id))
      setSelectedIds((current) => current.filter((id) => id !== document.id))
      setDeletingDocument(null)
      setNotice({ tone: 'success', message: '已在当前 Demo 会话中移除文档；刷新页面即可恢复。' })
      return
    }
    setIsMutating(true)
    try {
      const response = await fetch(`/api/documents/${document.id}`, { method: 'DELETE' })
      if (!response.ok) {
        const result = (await response.json()) as { detail?: string }
        throw new Error(result.detail ?? '删除失败')
      }
      setDocuments((current) => current.filter((item) => item.id !== document.id))
      if (activeConversation.messages.length === 0) {
        setSelectedIds((current) => current.filter((id) => id !== document.id))
      }
      setDeletingDocument(null)
      setNotice({ tone: 'success', message: '文档已删除。' })
    } catch (error) {
      setNotice({ tone: 'error', message: error instanceof Error ? error.message : '删除失败，请稍后重试。' })
    } finally {
      setIsMutating(false)
    }
  }

  async function deleteManagerSelection() {
    const selectedDocuments = documents.filter((document) => managerSelectedIds.includes(document.id))
    if (selectedDocuments.length === 0) {
      setBulkDeleteOpen(false)
      return
    }

    if (demoMode) {
      const deletedIds = selectedDocuments.map((document) => document.id)
      setDocuments((current) => current.filter((document) => !deletedIds.includes(document.id)))
      setSelectedIds((current) => current.filter((id) => !deletedIds.includes(id)))
      setManagerSelectedIds([])
      setBulkDeleteOpen(false)
      setNotice({ tone: 'success', message: `已在当前 Demo 会话中移除 ${deletedIds.length} 篇文档；刷新页面即可恢复。` })
      return
    }

    setIsMutating(true)
    try {
      const results = await Promise.allSettled(selectedDocuments.map(async (document) => {
        const response = await fetch(`/api/documents/${document.id}`, { method: 'DELETE' })
        if (!response.ok) {
          const result = (await response.json().catch(() => ({}))) as { detail?: string }
          throw new Error(result.detail ?? `删除“${document.title}”失败`)
        }
        return document.id
      }))
      const deletedIds = results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : [])
      const failedCount = results.length - deletedIds.length

      if (deletedIds.length > 0) {
        setDocuments((current) => current.filter((document) => !deletedIds.includes(document.id)))
        setDocumentOrganizer((current) => ({
          ...current,
          order: current.order.filter((id) => !deletedIds.includes(id)),
          groupById: Object.fromEntries(Object.entries(current.groupById).filter(([id]) => !deletedIds.includes(id))),
        }))
        setManagerSelectedIds((current) => current.filter((id) => !deletedIds.includes(id)))
        if (activeConversation.messages.length === 0) {
          setSelectedIds((current) => current.filter((id) => !deletedIds.includes(id)))
        }
      }

      setBulkDeleteOpen(false)
      setNotice(failedCount > 0
        ? { tone: 'error', message: `已删除 ${deletedIds.length} 篇，另有 ${failedCount} 篇删除失败。` }
        : { tone: 'success', message: `已删除 ${deletedIds.length} 篇文档。` })
    } catch (error) {
      setNotice({ tone: 'error', message: error instanceof Error ? error.message : '批量删除失败，请稍后重试。' })
    } finally {
      setIsMutating(false)
    }
  }

  async function askQuestion() {
    const rawQuestion = question.trim()
    const attachedQuote = quoteContext?.trim() ?? ''
    const invocation = parseSkillInvocation(rawQuestion)
    const resolvedSkill = invocation?.skill ?? detectResearchSkill(rawQuestion)
    const cleanQuestion = invocation ? invocation.question : rawQuestion
    const usePaperSearch = resolvedSkill.mode === 'paper-search'
    if (isAsking) return
    if (!apiKeyConfigured) {
      setNotice({ tone: 'error', message: '请先在设置中完成模型、API Key、Base URL 和 Model Name 配置。' })
      return
    }
    if (!cleanQuestion) {
      setNotice({ tone: 'error', message: invocation ? '请在技能命令后输入问题。' : '请输入要发送的问题。' })
      return
    }
    if (!usePaperSearch && selectedIds.length === 0) {
      setNotice({ tone: 'error', message: '请先选择至少一篇可提问的文档，或使用 /find-papers 检索论文。' })
      return
    }
    if (!usePaperSearch && missingDocumentIds.length > 0) {
      setNotice({ tone: 'error', message: '当前范围包含已删除或不可用的文档，请先移除后再发送。' })
      return
    }
    if (!usePaperSearch && !scopeReady) {
      const hasFailedDocument = selectedDocuments.some((document) => document.status === 'failed')
      setNotice({ tone: 'error', message: hasFailedDocument ? '所选文档中有处理失败的文件，请移除或重新上传后再发送。' : '所选文档仍在处理中，处理完成后即可发送。' })
      return
    }

    const conversationId = activeConversationId
    const reasoningStartedAt = Date.now()
    let currentReasoningSteps: ReasoningStep[] = [{
      stage: 'queued',
      label: reasoningStageLabels.queued,
      detail: usePaperSearch ? '正在准备学术元数据检索' : `正在启用“${resolvedSkill.name}”并确认文档范围`,
      progress: 2,
    }]
    const userMessage: ConversationMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: cleanQuestion,
      createdAt: Date.now(),
    }

    appendMessage(conversationId, userMessage)
    setConversations((current) => current.map((conversation) => conversation.id === conversationId && conversation.title === '新会话'
      ? { ...conversation, title: cleanQuestion.length > 28 ? `${cleanQuestion.slice(0, 28)}…` : cleanQuestion }
      : conversation))
    setQuestion('')
    setQuoteContext(null)
    setIsAsking(true)
    setAskingConversationId(conversationId)
    setNotice(null)
    setAnswerProgress({ stage: 'queued', progress: 2, message: '正在提交问题' })
    setReasoningSteps(currentReasoningSteps)

    try {
      if (demoMode) {
        const retrievalStep: ReasoningStep = { ...demoReasoningSteps[0], progress: 48 }
        currentReasoningSteps = [retrievalStep]
        setAnswerProgress({ stage: 'retrieval', progress: 48, message: retrievalStep.detail })
        setReasoningSteps(currentReasoningSteps)
        await new Promise((resolve) => window.setTimeout(resolve, 520))

        const synthesisStep: ReasoningStep = { ...demoReasoningSteps[2], progress: 82 }
        currentReasoningSteps = [...currentReasoningSteps, synthesisStep]
        setAnswerProgress({ stage: 'generation', progress: 82, message: synthesisStep.detail })
        setReasoningSteps(currentReasoningSteps)
        await new Promise((resolve) => window.setTimeout(resolve, 620))

        const assistantMessage: ConversationMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: createDemoAnswer(cleanQuestion, language),
          sources: demoSources,
          reasoningSteps: demoReasoningSteps,
          reasoningDurationMs: Date.now() - reasoningStartedAt,
          createdAt: Date.now(),
        }
        appendMessage(conversationId, assistantMessage)
        setAnswerProgress(null)
        setReasoningSteps([])
        return
      }

      if (usePaperSearch) {
        const searchStep: ReasoningStep = {
          stage: 'retrieval',
          label: '检索学术文献',
          detail: '正在查询 Crossref 的论文、作者、期刊与 DOI 元数据',
          progress: 45,
        }
        currentReasoningSteps = [...currentReasoningSteps, searchStep]
        setAnswerProgress({ stage: 'retrieval', progress: 45, message: searchStep.detail })
        setReasoningSteps(currentReasoningSteps)
        const response = await fetch('/api/research/papers/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: cleanQuestion, limit: 8 }),
        })
        const result = (await response.json()) as Answer & { detail?: string }
        if (!response.ok) throw new Error(result.detail ?? '暂时无法检索论文')
        const assistantMessage: ConversationMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: result.answer,
          sources: [],
          reasoningSteps: currentReasoningSteps.map((step) => ({ ...step, progress: 100 })),
          reasoningDurationMs: Date.now() - reasoningStartedAt,
          createdAt: Date.now(),
        }
        setConversations((current) => current.map((conversation) => conversation.id === conversationId
          ? { ...conversation, messages: [...conversation.messages, assistantMessage], updatedAt: Date.now(), unread: activeConversationIdRef.current !== conversationId }
          : conversation))
        setAnswerProgress(null)
        setReasoningSteps([])
        return
      }

      const contextualQuestion = attachedQuote
        ? `所选文本：\n${attachedQuote}\n\n用户问题：${cleanQuestion}`
        : cleanQuestion
      const skillQuestion = resolvedSkill.instruction
        ? `${resolvedSkill.instruction}\n\n${contextualQuestion}`
        : contextualQuestion
      const response = await fetch('/api/documents/ask-multiple/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Model-API-Key': apiKey.trim() },
        body: JSON.stringify({
          question: skillQuestion,
          document_ids: selectedIds,
          persona: activePersonaPrompt,
          provider_protocol: providerProtocol,
          provider_base_url: providerBaseUrl,
          model_name: modelName,
        }),
      })

      if (!response.ok) {
        const result = (await response.json()) as { detail?: string }
        throw new Error(result.detail ?? '暂时无法生成回答')
      }
      if (!response.body) throw new Error('浏览器不支持流式响应')

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        buffer += decoder.decode(value, { stream: !done })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''

        for (const line of lines) {
          if (!line.trim()) continue
          const event = JSON.parse(line) as StreamEvent
          if (event.type === 'progress') {
            setAnswerProgress(event)
            if (event.stage !== 'completed') {
              const nextStep: ReasoningStep = {
                stage: event.stage,
                label: reasoningStageLabels[event.stage] ?? event.stage,
                detail: event.message,
                progress: event.progress,
              }
              const existingIndex = currentReasoningSteps.findIndex((step) => step.stage === event.stage)
              currentReasoningSteps = existingIndex >= 0
                ? currentReasoningSteps.map((step, index) => index === existingIndex ? nextStep : step)
                : [...currentReasoningSteps, nextStep]
              setReasoningSteps([...currentReasoningSteps])
            }
          }
          if (event.type === 'result') {
            const assistantMessage: ConversationMessage = {
              id: crypto.randomUUID(),
              role: 'assistant',
              content: event.data.answer,
              sources: event.data.sources,
              reasoningSteps: currentReasoningSteps.map((step) => ({ ...step, progress: 100 })),
              reasoningDurationMs: Date.now() - reasoningStartedAt,
              createdAt: Date.now(),
            }
            setConversations((current) => current.map((conversation) => conversation.id === conversationId
              ? {
                  ...conversation,
                  messages: [...conversation.messages, assistantMessage],
                  updatedAt: Date.now(),
                  unread: activeConversationIdRef.current !== conversationId,
                }
              : conversation))
            setAnswerProgress(null)
            setReasoningSteps([])
          }
          if (event.type === 'error') throw new Error(event.message)
        }

        if (done) break
      }
    } catch (error) {
      setAnswerProgress(null)
      setReasoningSteps([])
      setNotice({ tone: 'error', message: error instanceof Error ? error.message : '请求失败，请稍后重试。' })
    } finally {
      setIsAsking(false)
      setAskingConversationId(null)
    }
  }

  return (
    <div className="app-shell" style={{ gridTemplateColumns: `${sidebarWidth}px minmax(0, 1fr)` }}>
      <a className="skip-link" href="#main-content">跳到主要内容</a>
      {externalDragActive && (
        <div className="external-drop-overlay" role="status" aria-live="polite">
          <div>
            <span><Icon name="drop" /></span>
            <strong>松开以加入当前会话</strong>
            <p>图片或文件会立即上传并进入当前研究范围</p>
            <small>PDF · PNG/JPG/WebP · TXT/MD · CSV/JSON</small>
          </div>
        </div>
      )}
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark"><LogoMark /></span>
          <span>SciFlow</span>
          <button className="new-chat-icon" type="button" onClick={startNewConversation} disabled={isAsking} aria-label={copy.shell.newConversation}>
            <Icon name="compose" />
          </button>
        </div>

        <section className="sidebar-panel is-active">
          <div className="library-heading">
            <div><span>{copy.shell.conversationHistory}</span><strong>{conversations.length}</strong></div>
          </div>
          <nav className="conversation-list" aria-label={copy.shell.conversationList}>
            {[...conversations].sort((a, b) => Number(b.pinned) - Number(a.pinned)).map((conversation) => (
              <div
                className={`conversation-row ${conversation.id === activeConversationId ? 'is-active' : ''} ${draggingConversationId === conversation.id ? 'is-dragging' : ''}`}
                key={conversation.id}
                draggable
                onDragStart={(event) => { setDraggingConversationId(conversation.id); event.dataTransfer.setData('text/conversation-id', conversation.id); event.dataTransfer.effectAllowed = 'move' }}
                onDragEnd={() => setDraggingConversationId(null)}
                onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'move' }}
                onDrop={(event) => { event.preventDefault(); moveConversation(event.dataTransfer.getData('text/conversation-id') || draggingConversationId || '', conversation.id); setDraggingConversationId(null) }}
              >
                <button className="conversation-item" type="button" onClick={() => openConversation(conversation)}>
                  <span>
                    <strong>{conversation.pinned && <Icon name="pin" />}{conversation.title}</strong>
                    <small>{conversation.documentIds.length} 篇文档 · {Math.floor(conversation.messages.length / 2)} 轮问答</small>
                  </span>
                  {conversation.unread && <i className="unread-dot" aria-label="有未读回答" />}
                </button>
                <button className="conversation-menu-trigger" type="button" onClick={() => setActiveConversationMenuId((current) => current === conversation.id ? null : conversation.id)} aria-label={`管理会话 ${conversation.title}`}><Icon name="more" /></button>
                {activeConversationMenuId === conversation.id && (
                  <div className="conversation-menu">
                    <button type="button" onClick={() => updateConversation(conversation.id, { pinned: !conversation.pinned })}><Icon name="pin" />{conversation.pinned ? '取消置顶' : '置顶'}</button>
                    <button type="button" onClick={() => { setEditingConversation(conversation); setConversationRenameValue(conversation.title); setActiveConversationMenuId(null) }}><Icon name="edit" />重命名</button>
                    <button className="danger" type="button" onClick={() => { setDeletingConversation(conversation); setActiveConversationMenuId(null) }}><Icon name="trash" />删除</button>
                  </div>
                )}
              </div>
            ))}
          </nav>
        </section>

        <input
          ref={fileInputRef}
          className="visually-hidden"
          type="file"
          accept={acceptedResearchFileTypes}
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void uploadDocument(file)
          }}
        />

        <div className="sidebar-footer">
          <div className="sidebar-profile">
            <span className="sidebar-profile-avatar" aria-hidden="true">
              {profileAvatar ? <img src={profileAvatar} alt="" /> : (profileName.trim()[0] || 'U').toLocaleUpperCase()}
            </span>
            <strong>{profileName.trim() || 'User'}</strong>
          </div>
          <button
            className={`sidebar-settings ${apiKeyConfigured ? '' : 'needs-key'}`}
            type="button"
            onClick={() => openSettings()}
            aria-label={`${copy.shell.openSettings} · ${activeProviderName} ${modelName}`}
            title={copy.shell.settings}
          >
            <Icon name="settings" />
          </button>
        </div>
        <button
          className="sidebar-resize-handle"
          type="button"
          aria-label="拖动调整会话边栏宽度"
          title="拖动调整宽度，双击恢复默认"
          onPointerDown={(event) => beginPanelResize(event, 'sidebar')}
          onDoubleClick={() => setSidebarWidth(340)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowLeft') setSidebarWidth((width) => Math.max(260, width - 12))
            if (event.key === 'ArrowRight') setSidebarWidth((width) => Math.min(480, width + 12))
          }}
        />
      </aside>

      <main className="workspace" id="main-content" tabIndex={-1}>
        <header className="workspace-header">
          <div>
            <strong>{activeConversation.title}</strong>
            {demoMode && <span className="demo-mode-badge">演示模式 · 模拟数据</span>}
          </div>
          <div className="workspace-actions">
            {demoMode && <a className="local-edition-link" href="https://github.com/CHENG-LIANG1/SciFlow" target="_blank" rel="noreferrer">获取本地版</a>}
            <button className="favorites-button" type="button" onClick={openFavorites} aria-label={`打开收藏夹，共 ${favoriteAnswers.length + favoriteCitations.length} 条收藏`}>
              <Icon name="bookmark" /><span>{copy.shell.favorites}</span>{favoriteAnswers.length + favoriteCitations.length > 0 && <strong>{favoriteAnswers.length + favoriteCitations.length}</strong>}
            </button>
            <button className="upload-button" type="button" onClick={() => setDocumentManagerOpen(true)}>
              <Icon name="document" />{copy.shell.manageDocuments}
            </button>
          </div>
        </header>

        <section className={`research-canvas ${activeConversation.messages.length > 0 ? 'has-conversation' : ''}`}>
          {activeConversation.messages.length === 0 && (
            <div className="scope-header">
              <div>
                <p className="eyebrow">{language === 'zh-CN' ? '研究范围' : 'Research scope'}</p>
                <h1>{paperSearchActive ? '检索相关研究论文' : selectedIds.length > 1 ? `跨 ${selectedIds.length} 篇文档联合提问` : '针对文档进行提问'}</h1>
                <p>{paperSearchActive ? '按主题、作者或完整标题检索论文，并返回可核对的 DOI 与出版信息。' : '从已选文档中检索证据、重排相关片段，并生成带来源的回答。'}</p>
              </div>
              <span className="scope-count"><strong>{selectedIds.length}</strong> / 10</span>
            </div>
          )}

          <div
            className={`selected-scope ${draggingDocumentId ? 'is-drop-target' : ''}`}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              const document = documents.find((item) => item.id === (event.dataTransfer.getData('text/document-id') || draggingDocumentId))
              if (document) addDocumentToConversation(document)
              setDraggingDocumentId(null)
            }}
          >
            <div className="scope-label">
              <span className="scope-label-title">
                <Icon name="document" />
                <strong>已选文档</strong>
                <i>{selectedIds.length}</i>
              </span>
              {latestReadyDocument && latestReadyDocument.id !== latestHandledDocumentId && !selectedIds.includes(latestReadyDocument.id) && (
                <button type="button" onClick={() => addDocumentToConversation(latestReadyDocument)} title={latestReadyDocument.title}>加入最近上传的文档</button>
              )}
            </div>
            <div className="scope-documents">
              {selectedDocuments.length > 0 ? selectedDocuments.map((document) => (
                <span
                  className="scope-chip"
                  key={document.id}
                  tabIndex={0}
                  role="button"
                  aria-label={`预览 ${document.title}`}
                  title="点击预览文档"
                  onClick={() => openDocumentPreview(document)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
                    event.preventDefault()
                    openDocumentPreview(document)
                  }}
                >
                  <Icon name="document" />
                  <span className="scope-chip-copy">{document.title}{document.status !== 'completed' && <small>{document.processing_message ?? statusLabels[document.status] ?? document.status}</small>}</span>
                  <button
                    className="scope-remove-button"
                    type="button"
                    onClick={(event) => { event.stopPropagation(); changeDocumentScope(selectedIds.filter((id) => id !== document.id)) }}
                    aria-label={`从范围移除 ${document.title}`}
                  >
                    <Icon name="close" />
                  </button>
                </span>
              )) : null}
              {missingDocumentIds.map((documentId) => (
                <span className="scope-chip is-missing" key={documentId}>
                  <Icon name="document" />
                  <span className="scope-chip-copy">已删除或不可用的文档</span>
                  <button
                    className="scope-remove-button"
                    type="button"
                    onClick={() => changeDocumentScope(selectedIds.filter((id) => id !== documentId))}
                    aria-label="从范围移除不可用文档"
                  >
                    <Icon name="close" />
                  </button>
                </span>
              ))}
              {selectedIds.length === 0 && <span className="empty-scope">{paperSearchActive ? '找论文技能不要求先选择本地文档' : '打开输入框上方的最近文档，点击或拖入至少一篇资料'}</span>}
            </div>
          </div>

          {activeConversation.messages.length > 0 && (
            <div className="conversation-thread" aria-label="会话消息">
              {activeConversation.messages.map((message, messageIndex) => message.role === 'user' ? (
                <article className="user-message" key={message.id}>
                  <div><p>{message.content}</p></div>
                  <span className="user-avatar" aria-hidden="true">{profileAvatar ? <img src={profileAvatar} alt="" /> : (profileName.trim()[0] || 'U').toLocaleUpperCase()}</span>
                </article>
              ) : (
                <article className="answer-panel" key={message.id}>
                  <div className="answer-heading">
                    <span><Icon name="spark" /></span>
                    <div><small>{language === 'zh-CN' ? '研究回答' : 'SciFlow answer'}</small><h2>{language === 'zh-CN' ? '基于当前会话文档范围' : 'Based on the current document scope'}</h2></div>
                    <div className="answer-actions">
                      <button
                        className={favoriteAnswers.some((favorite) => favorite.id === message.id) ? 'answer-favorite-button is-favorite' : 'answer-favorite-button'}
                        type="button"
                        onClick={() => toggleFavoriteAnswer(message, previousUserQuestion(activeConversation.messages, messageIndex))}
                        aria-label={favoriteAnswers.some((favorite) => favorite.id === message.id) ? '取消收藏答案' : '收藏答案'}
                      >
                        <Icon name="bookmark" /><span>{favoriteAnswers.some((favorite) => favorite.id === message.id) ? '已收藏' : '收藏'}</span>
                      </button>
                      <button
                        className={copiedMessageId === message.id ? 'answer-copy-button is-copied' : 'answer-copy-button'}
                        type="button"
                        onClick={() => void copyAnswer(message)}
                        aria-label={copiedMessageId === message.id ? '已复制答案' : '复制答案'}
                      >
                        <Icon name={copiedMessageId === message.id ? 'check' : 'copy'} />
                        <span>{copiedMessageId === message.id ? '已复制' : '复制'}</span>
                      </button>
                    </div>
                  </div>
                  {message.reasoningSteps && <ReasoningTrace steps={message.reasoningSteps} durationMs={message.reasoningDurationMs} />}
                  <div className="answer-text markdown-content" onMouseUp={captureAnswerSelection}>
                    <MarkdownContent
                      content={message.content}
                      sources={message.sources}
                      favoriteCitationIds={favoriteCitations.map((citation) => citation.id)}
                      onToggleCitation={(citation) => toggleFavoriteCitation(citation, message, previousUserQuestion(activeConversation.messages, messageIndex))}
                      onGenerateCitation={setCitationComposer}
                    />
                  </div>
                  {message.sources && message.sources.length > 0 && (
                    <div className="sources">
                      <span>引用来源</span>
                      {message.sources.map((source, index) => (
                        <button className="source-chip" type="button" onClick={() => openSourcePage(source)} key={`${source.document_id}-${source.page_number}-${source.chunk_index}-${index}`}>
                          <Icon name="document" />
                          <span>{source.document_title ?? '文档'} · 第 {source.page_number} 页</span>
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}

          {notice && <div className={`notice notice-${notice.tone}`} role="status">{notice.message}</div>}

          {answerProgress && askingConversationId === activeConversationId && (
            <section className="live-reasoning-region" aria-live="polite">
              <ReasoningTrace steps={reasoningSteps} live progress={answerProgress.progress} />
            </section>
          )}

          <div className={`composer-dock ${activeConversation.messages.length > 0 ? 'is-reply-mode' : ''}`} ref={composerDockRef}>
            <div className="composer-support-row">
              {scopeReady && apiKeyConfigured && !paperSearchActive && (
                <div className="prompt-presets" aria-label={selectedIds.length > 1 ? '多文档提示词' : '单文档提示词'}>
                  <div>
                    {(selectedIds.length > 1 ? multiDocumentPrompts : singleDocumentPrompts).map((preset) => (
                      <button type="button" key={preset.label} onClick={() => applyPresetPrompt(preset.prompt)}>{preset.label}</button>
                    ))}
                  </div>
                </div>
              )}

              <div className={`recent-documents-dock ${recentDockOpen ? 'is-open' : ''}`} onMouseEnter={openRecentDock} onMouseLeave={scheduleRecentDockClose} onFocus={openRecentDock} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) scheduleRecentDockClose() }}>
                {recentDockOpen && (
                  <section className="recent-documents-popover" aria-label="最近文档">
                    {pinnedQuickDocuments.length > 0 && (
                      <div className="quick-document-section">
                        <span className="quick-section-label"><Icon name="pin" />置顶文档</span>
                        {pinnedQuickDocuments.map((document) => (
                          <button className={selectedIds.includes(document.id) ? 'is-selected' : ''} type="button" key={document.id} onClick={() => toggleDocument(document)} draggable={document.status === 'completed'} onDragStart={(event) => { setDraggingDocumentId(document.id); event.dataTransfer.setData('text/document-id', document.id); event.dataTransfer.effectAllowed = 'copy' }} onDragEnd={() => setDraggingDocumentId(null)} disabled={document.status !== 'completed'}>
                            <Icon name="document" /><span><strong>{document.title}</strong><small>{statusLabels[document.status] ?? document.status}</small></span><i>{selectedIds.includes(document.id) ? <Icon name="check" /> : <Icon name="plus" />}</i>
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="quick-document-section">
                      <span className="quick-section-label">最近文档</span>
                      {recentQuickDocuments.map((document) => (
                        <button className={selectedIds.includes(document.id) ? 'is-selected' : ''} type="button" key={document.id} onClick={() => toggleDocument(document)} draggable={document.status === 'completed'} onDragStart={(event) => { setDraggingDocumentId(document.id); event.dataTransfer.setData('text/document-id', document.id); event.dataTransfer.effectAllowed = 'copy' }} onDragEnd={() => setDraggingDocumentId(null)} disabled={document.status !== 'completed'}>
                          <Icon name="document" /><span><strong>{document.title}</strong><small>{statusLabels[document.status] ?? document.status}</small></span><i>{selectedIds.includes(document.id) ? <Icon name="check" /> : <Icon name="plus" />}</i>
                        </button>
                      ))}
                    </div>
                    {pinnedQuickDocuments.length === 0 && recentQuickDocuments.length === 0 && <p>还没有文档。</p>}
                  </section>
                )}
                <button className="document-fab" type="button" onClick={openRecentDock} aria-label="打开最近文档">
                  <Icon name="document" /><span>{copy.shell.recentDocuments}</span><strong>{pinnedQuickDocuments.length + recentQuickDocuments.length}</strong>
                </button>
              </div>
            </div>

            {quoteContext && (
              <aside className="selection-context-card" aria-label="所选文本引用">
                <span>1.</span>
                <div><small>所选文本：</small><strong>{quoteContext}</strong></div>
                <button type="button" onClick={() => setQuoteContext(null)} aria-label="移除所选文本"><Icon name="close" /></button>
              </aside>
            )}

            <form
              className={`question-composer ${activeConversation.messages.length > 0 ? 'is-reply-mode' : ''}`}
              onClick={(event) => {
                const target = event.target
                if (!(target instanceof Element)) return
                if (target.closest('button, textarea, input, select, a, [role="listbox"]')) return
                questionInputRef.current?.focus()
              }}
              onSubmit={(event) => { event.preventDefault(); void askQuestion() }}
            >
              {!apiKeyConfigured && (
                <button className="api-key-required" type="button" onClick={() => openSettings('model')}>
                  <Icon name="key" /><span><strong>需要配置模型</strong><small>填写供应商、API Key、Base URL 和 Model Name 后即可开始提问</small></span><Icon name="arrow" />
                </button>
              )}
              {slashSkillOptions.length > 0 && (
                <div className="slash-skill-menu" role="listbox" aria-label="研究技能命令">
                  <span>研究技能</span>
                  {slashSkillOptions.map((skill, index) => (
                    <button
                      className={index === activeSlashSkillIndex ? 'is-active' : ''}
                      type="button"
                      role="option"
                      aria-selected={index === activeSlashSkillIndex}
                      key={skill.id}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => applySlashSkill(skill)}
                    >
                      <code>/{skill.command}</code>
                      <span><strong>{skill.name}</strong><small>{skill.description}</small></span>
                    </button>
                  ))}
                </div>
              )}
              <div className="composer-row">
                <textarea
                  ref={questionInputRef}
                  id="research-question"
                  aria-label="消息输入框"
                  value={question}
                  onChange={(event) => { setQuestion(event.target.value); setSlashSkillIndex(0) }}
                  placeholder={!apiKeyConfigured ? '请先配置模型' : paperSearchActive ? '搜索论文、作者或 DOI…' : !scopeReady ? '选择文档，或输入 / 调用技能…' : activeConversation.messages.length > 0 ? '继续追问…' : '输入问题…'}
                  rows={1}
                  maxLength={2000}
                  disabled={!apiKeyConfigured || isAsking}
                  onKeyDown={(event) => {
                    if (slashSkillOptions.length > 0) {
                      if (event.key === 'ArrowDown') {
                        event.preventDefault()
                        setSlashSkillIndex((index) => (index + 1) % slashSkillOptions.length)
                        return
                      }
                      if (event.key === 'ArrowUp') {
                        event.preventDefault()
                        setSlashSkillIndex((index) => (index - 1 + slashSkillOptions.length) % slashSkillOptions.length)
                        return
                      }
                      if ((event.key === 'Enter' || event.key === 'Tab') && slashSkillOptions[activeSlashSkillIndex]) {
                        event.preventDefault()
                        applySlashSkill(slashSkillOptions[activeSlashSkillIndex])
                        return
                      }
                      if (event.key === 'Escape') {
                        event.preventDefault()
                        setQuestion('')
                        setSlashSkillIndex(0)
                        return
                      }
                    }
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      void askQuestion()
                    }
                  }}
                />
              </div>
              <div className="composer-footer">
                <div className="composer-footer-left">
                  {quoteContext && (
                    <button className="selection-context-chip" type="button" onClick={() => setQuoteContext(null)} aria-label="移除 1 条引用">
                      <Icon name="chat" /><span>1 条引用</span><Icon name="close" />
                    </button>
                  )}
                  {activeResearchSkill.id !== 'general' && !slashSkillMatch && (
                    <div className="detected-skill" title={activeResearchSkill.description}><Icon name="spark" /><span>使用 {activeResearchSkill.name}</span></div>
                  )}
                </div>
                <div className="composer-actions">
                  {apiKeyConfigured && (
                    <div className="composer-model-picker">
                      <CustomSelect
                        value={activeModelProfileId}
                        options={modelProfiles.map((profile) => ({
                          value: profile.id,
                          label: profile.modelName || profile.name,
                          description: profile.name,
                        }))}
                        onChange={chooseConversationModelProfile}
                        ariaLabel="当前会话模型"
                        menuHeading="模型"
                        compact
                        inlineMenu
                      />
                    </div>
                  )}
                  <button className={`ask-button ${!hasSendableQuestion || !composerReady || !apiKeyConfigured ? 'is-unavailable' : ''}`} type="submit" disabled={isAsking || !hasSendableQuestion || !composerReady || !apiKeyConfigured} aria-label={paperSearchActive ? '检索论文' : activeConversation.messages.length > 0 ? '发送回复' : '提交问题'}>
                    {isAsking ? <span className="spinner" /> : <Icon name="send" />}
                  </button>
                </div>
              </div>
            </form>
          </div>

        </section>
      </main>

      {favoritesOpen && (
        <FavoritesDrawer
          answers={favoriteAnswers}
          citations={favoriteCitations}
          selected={selectedFavorite}
          width={favoritesWidth}
          onClose={() => setFavoritesOpen(false)}
          onResizeStart={(event) => beginPanelResize(event, 'favorites')}
          onResetWidth={() => setFavoritesWidth(720)}
          onStepWidth={(direction) => setFavoritesWidth((width) => direction === 'wider' ? Math.min(900, width + 12) : Math.max(480, width - 12))}
          onSelect={setSelectedFavoriteId}
          onRemove={removeFavorite}
          onRemoveCitation={removeFavoriteCitation}
          onToggleCitation={(citation, question, conversationTitle) => toggleFavoriteCitation(citation, undefined, question, conversationTitle)}
          onGenerateCitation={setCitationComposer}
          onOpenSource={openSourcePage}
        />
      )}

      {citationComposer && (
        <CitationComposer
          key={citationComposer.id}
          citation={citationComposer}
          defaultFormat={defaultCitationFormat}
          onClose={() => setCitationComposer(null)}
          onParaphrase={paraphraseCitation}
        />
      )}

      {settingsOpen && (
        <div className="modal-backdrop settings-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false) }}>
          <section className={`settings-modal ${settingsPanel === 'debug' ? 'is-debug' : ''}`} role="dialog" aria-modal="true" aria-label={copy.settings.title}>
            <header className="settings-heading">
              <div><span>{copy.settings.eyebrow}</span><h2>{copy.settings.title}</h2><p>{copy.settings.description}</p></div>
              <button type="button" onClick={() => setSettingsOpen(false)} aria-label={copy.settings.close}><Icon name="close" /></button>
            </header>

            <div className="settings-layout">
              <nav className="settings-nav" aria-label={copy.settings.category}>
                <span>{copy.settings.category}</span>
                <button className={settingsPanel === 'profile' ? 'is-active' : ''} type="button" onClick={() => setSettingsPanel('profile')} aria-current={settingsPanel === 'profile' ? 'page' : undefined}>
                  <Icon name="profile" /><span><strong>{copy.settings.profile}</strong><small>{copy.settings.profileDescription}</small></span>
                </button>
                <button className={settingsPanel === 'general' ? 'is-active' : ''} type="button" onClick={() => setSettingsPanel('general')} aria-current={settingsPanel === 'general' ? 'page' : undefined}>
                  <Icon name="language" /><span><strong>{copy.settings.general}</strong><small>{copy.settings.generalDescription}</small></span>
                </button>
                <button className={settingsPanel === 'model' ? 'is-active' : ''} type="button" onClick={() => setSettingsPanel('model')} aria-current={settingsPanel === 'model' ? 'page' : undefined}>
                  <Icon name="key" /><span><strong>{copy.settings.model}</strong><small>{copy.settings.modelDescription}</small></span>
                </button>
                <button className={settingsPanel === 'persona' ? 'is-active' : ''} type="button" onClick={() => setSettingsPanel('persona')} aria-current={settingsPanel === 'persona' ? 'page' : undefined}>
                  <Icon name="spark" /><span><strong>{copy.settings.persona}</strong><small>{copy.settings.personaDescription}</small></span>
                </button>
                {debugMode && <button className={settingsPanel === 'debug' ? 'is-active' : ''} type="button" onClick={() => setSettingsPanel('debug')} aria-current={settingsPanel === 'debug' ? 'page' : undefined}>
                  <Icon name="reasoning" /><span><strong>{copy.settings.debug}</strong><small>{copy.settings.debugDescription}</small></span>
                </button>}
              </nav>

              <div className="settings-content">
              {settingsPanel === 'general' && <section className="settings-section general-settings">
                <div className="settings-section-title"><Icon name="language" /><div><strong>{copy.settings.language}</strong><small>{copy.settings.languageDescription}</small></div></div>
                <div className="language-options" role="radiogroup" aria-label={copy.settings.language}>
                  {([
                    { value: 'zh-CN' as const, label: copy.settings.chinese, description: copy.settings.chineseDescription },
                    { value: 'en' as const, label: copy.settings.english, description: copy.settings.englishDescription },
                  ]).map((option) => (
                    <label className={language === option.value ? 'is-selected' : ''} key={option.value}>
                      <input type="radio" name="app-language" value={option.value} checked={language === option.value} onChange={() => setLanguage(option.value)} />
                      <i aria-hidden="true" />
                      <span><strong>{option.label}</strong><small>{option.description}</small></span>
                    </label>
                  ))}
                </div>
                <p className="settings-local-note"><Icon name="check" />{copy.settings.savedLocally}</p>
                <div className="theme-setting">
                  <div className="settings-subsection-copy"><strong>{copy.settings.theme}</strong><small>{copy.settings.themeDescription}</small></div>
                  <div className="theme-options" role="radiogroup" aria-label={copy.settings.theme}>
                    {themeOptions.map((option) => (
                      <label className={theme === option.value ? 'is-selected' : ''} key={option.value}>
                        <input type="radio" name="app-theme" value={option.value} checked={theme === option.value} onChange={() => setTheme(option.value)} />
                        <span className="theme-swatches" aria-hidden="true">{option.colors.map((color) => <i key={color} style={{ background: color }} />)}</span>
                        <span><strong>{language === 'zh-CN' ? option.labelZh : option.labelEn}</strong><small>{language === 'zh-CN' ? option.descriptionZh : option.descriptionEn}</small></span>
                        <Icon name="check" />
                      </label>
                    ))}
                  </div>
                </div>
                <div className="default-citation-setting">
                  <div><strong>{copy.settings.defaultCitationFormat}</strong><small>{copy.settings.defaultCitationFormatDescription}</small></div>
                  <CustomSelect value={defaultCitationFormat} options={[...citationFormatOptions]} onChange={(value) => setDefaultCitationFormat(value as CitationFormat)} ariaLabel={copy.settings.defaultCitationFormat} compact />
                </div>
                <div className="debug-mode-setting">
                  <div><strong>{copy.settings.debugMode}</strong><small>{copy.settings.debugModeDescription}</small></div>
                  <button className={debugMode ? 'is-enabled' : ''} type="button" role="switch" aria-checked={debugMode} onClick={() => setDebugMode((current) => !current)}><i aria-hidden="true" /><span>{debugMode ? copy.settings.enabled : copy.settings.disabled}</span></button>
                </div>
                <div className="data-cache-setting">
                  <div><strong>{copy.settings.dataAndCache}</strong><small>{copy.settings.dataAndCacheDescription}</small></div>
                  <button type="button" onClick={() => setClearDataConfirmOpen(true)}><Icon name="trash" />{copy.settings.clearWorkspaceData}</button>
                </div>
              </section>}

              {settingsPanel === 'model' && <section className="settings-section model-settings">
                <div className="model-settings-heading">
                  <div className="settings-section-title"><Icon name="spark" /><div><strong>{copy.settings.model}</strong><small>{copy.settings.modelIntro}</small></div></div>
                  {configuredModelProfiles.length > 0 && <button type="button" onClick={addModelProfile}><Icon name="plus" />{copy.settings.addProfile}</button>}
                </div>

                {configuredModelProfiles.length === 0 ? <div className="model-profile-empty">
                  <Icon name="key" />
                  <strong>{copy.settings.noConfiguredModels}</strong>
                  <small>{copy.settings.noConfiguredModelsDescription}</small>
                  <button type="button" onClick={addModelProfile}><Icon name="plus" />{copy.settings.addProfile}</button>
                </div> : <div className="model-profile-list">
                  {configuredModelProfiles.map((profile) => {
                    const provider = modelProviders.find((item) => item.id === profile.providerId)
                    const isActive = profile.id === activeModelProfileId
                    return <button type="button" onClick={() => openModelProfileEditor(profile.id)} key={profile.id}>
                      <span className="model-profile-mark">{profile.name.trim().slice(0, 1).toLocaleUpperCase()}</span>
                      <span><strong>{profile.name}</strong><small>{provider?.name ?? profile.protocol} · {profile.modelName}</small></span>
                      {isActive && <em>{copy.settings.currentModel}</em>}
                      <Icon name="arrow" />
                    </button>
                  })}
                </div>}
              </section>}

              {settingsPanel === 'persona' && <section className="settings-section persona-settings">
              <div className="settings-section-title"><Icon name="spark" /><div><strong>{copy.settings.persona}</strong><small>{copy.settings.personaIntro}</small></div></div>
              <div className="persona-grid">
                {researchPersonas.map((persona) => (
                  <label className={draftPersonaId === persona.id ? 'is-selected' : ''} key={persona.id}>
                    <input type="radio" name="research-persona" value={persona.id} checked={draftPersonaId === persona.id} onChange={() => setDraftPersonaId(persona.id)} />
                    <i aria-hidden="true" />
                    <span><strong>{persona.name}</strong><small>{persona.description}</small></span>
                  </label>
                ))}
                <label className={draftPersonaId === 'custom' ? 'is-selected' : ''}>
                  <input type="radio" name="research-persona" value="custom" checked={draftPersonaId === 'custom'} onChange={() => setDraftPersonaId('custom')} />
                  <i aria-hidden="true" />
                  <span><strong>{copy.settings.customPersona}</strong><small>{copy.settings.customPersonaDescription}</small></span>
                </label>
              </div>
              {draftPersonaId === 'custom' && <textarea value={draftCustomPersona} onChange={(event) => setDraftCustomPersona(event.target.value)} maxLength={1200} rows={4} placeholder={copy.settings.customPersonaPlaceholder} aria-label={copy.settings.customPersona} />}
              </section>}

              {settingsPanel === 'profile' && <section className="settings-section profile-settings">
                <div className="settings-section-title"><Icon name="profile" /><div><strong>{copy.settings.profile}</strong><small>{copy.settings.profileIntro}</small></div></div>
                <div className="profile-avatar-editor">
                  <button type="button" onClick={() => avatarInputRef.current?.click()} aria-label={copy.settings.changeAvatar}>
                    {profileAvatar ? <img src={profileAvatar} alt={copy.settings.currentAvatar} /> : <span>{(profileName.trim()[0] || 'U').toLocaleUpperCase()}</span>}
                  </button>
                  <div className="profile-avatar-copy"><strong>{copy.settings.avatar}</strong><small>{copy.settings.avatarDescription}</small></div>
                  <span className="profile-avatar-actions"><button type="button" onClick={() => avatarInputRef.current?.click()}>{profileAvatar ? copy.settings.changeAvatar : copy.settings.uploadAvatar}</button>{profileAvatar && <button className="danger" type="button" onClick={() => setProfileAvatar('')}>{copy.settings.remove}</button>}</span>
                  <input ref={avatarInputRef} className="visually-hidden" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) updateProfileAvatar(file) }} />
                </div>
                <label className="settings-field profile-display-name">
                  <span>{copy.settings.displayName}</span>
                  <input value={profileName} maxLength={30} onChange={(event) => setProfileName(event.target.value)} onBlur={() => { if (!profileName.trim()) setProfileName('User') }} placeholder={copy.settings.displayNamePlaceholder} aria-label={copy.settings.displayName} />
                  <small>{copy.settings.displayNameDescription}</small>
                </label>
              </section>}

              {settingsPanel === 'debug' && debugMode && <DebugEvaluationPanel
                documents={documents}
                language={language}
                apiKey={apiKey}
                apiKeyConfigured={apiKeyConfigured}
                providerProtocol={providerProtocol}
                providerBaseUrl={providerBaseUrl}
                modelName={modelName}
              />}
              </div>
            </div>

          </section>
        </div>
      )}

      {settingsOpen && modelEditorOpen && (
        <div className="modal-backdrop model-editor-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModelProfileEditor() }}>
          <section className="model-editor-modal" role="dialog" aria-modal="true" aria-labelledby="model-editor-title">
            <header>
              <div><span>{copy.settings.modelEditorEyebrow}</span><h2 id="model-editor-title">{modelEditorMode === 'create' ? copy.settings.addProfile : copy.settings.editProfile}</h2><p>{copy.settings.modelEditorDescription}</p></div>
              <button type="button" onClick={closeModelProfileEditor} aria-label={copy.settings.clearDataCancel}><Icon name="close" /></button>
            </header>
            <div className="model-editor-body">
              <label className="settings-field profile-name-field">
                <span>{copy.settings.configurationName}</span>
                <input value={draftProfileName} onChange={(event) => { setDraftProfileName(event.target.value); setProfileDeleteArmed(false); setModelEditorError('') }} placeholder={copy.settings.configurationPlaceholder} aria-label={copy.settings.configurationName} />
              </label>
              <div className="settings-field provider-field">
                <span>{copy.settings.providerPreset}</span>
                <CustomSelect value={draftProviderId} options={modelProviders.map((provider) => ({ value: provider.id, label: provider.name, description: provider.description }))} onChange={(value) => { chooseModelProvider(value); setModelEditorError('') }} ariaLabel={copy.settings.providerLabel} />
              </div>
              <div className="model-config-grid">
                <div className="settings-field">
                  <span>{copy.settings.protocol}</span>
                  <CustomSelect value={draftProviderProtocol} options={[{ value: 'openai', label: 'OpenAI Compatible' }, { value: 'anthropic', label: 'Anthropic Messages' }]} onChange={(value) => { setDraftProviderProtocol(value as ProviderProtocol); setModelEditorError('') }} ariaLabel={copy.settings.protocol} compact />
                </div>
                <label className="settings-field model-name-field"><span>Model Name</span><input value={draftModelName} onChange={(event) => { setDraftModelName(event.target.value); setModelEditorError('') }} placeholder="例如 gpt-5-mini" spellCheck={false} aria-label="Model Name" /></label>
              </div>
              <label className="settings-field"><span>Base URL</span><input value={draftProviderBaseUrl} onChange={(event) => { setDraftProviderBaseUrl(event.target.value); setModelEditorError('') }} placeholder="https://api.example.com/v1" spellCheck={false} aria-label="Base URL" /></label>
              <div className="settings-section-title credential-title"><Icon name="key" /><div><strong>API Key</strong><small>{copy.settings.apiKeyDescription}</small></div></div>
              <div className="api-key-field">
                <input type={showApiKey ? 'text' : 'password'} value={draftApiKey} onChange={(event) => { setDraftApiKey(event.target.value); setModelEditorError('') }} placeholder={modelProviders.find((provider) => provider.id === draftProviderId)?.keyPlaceholder ?? copy.settings.apiKeyPlaceholder} autoComplete="off" spellCheck={false} aria-label="Model API Key" />
                <button type="button" onClick={() => setShowApiKey((current) => !current)} aria-label={showApiKey ? copy.settings.hideApiKey : copy.settings.showApiKey}><Icon name={showApiKey ? 'eyeOff' : 'preview'} /></button>
              </div>
              <div className="key-security-note"><Icon name="shield" /><span>{copy.settings.securityNote}</span></div>
              {modelEditorError && <p className="model-editor-error">{modelEditorError}</p>}
              {profileDeleteArmed && <p className="profile-delete-hint">{copy.settings.deleteProfileHint} “{draftProfileName || copy.settings.unnamedProfile}”.</p>}
            </div>
            <footer>
              {modelEditorMode === 'edit' && <button className={profileDeleteArmed ? 'danger is-armed' : 'danger'} type="button" onClick={deleteEditingModelProfile}><Icon name="trash" />{profileDeleteArmed ? copy.settings.confirmDeleteProfile : copy.settings.deleteProfile}</button>}
              <span />
              <button type="button" onClick={closeModelProfileEditor}>{copy.settings.clearDataCancel}</button>
              <button className="primary" type="button" onClick={saveModelProfile}>{copy.settings.saveModelConfiguration}</button>
            </footer>
          </section>
        </div>
      )}

      {clearDataConfirmOpen && (
        <div className="modal-backdrop cache-clear-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !isClearingData) setClearDataConfirmOpen(false) }}>
          <div className="modal cache-clear-modal" role="alertdialog" aria-modal="true" aria-labelledby="cache-clear-title">
            <div className="modal-heading">
              <div><span>{copy.settings.clearDataEyebrow}</span><h2 id="cache-clear-title">{copy.settings.clearDataTitle}</h2></div>
              <button type="button" onClick={() => setClearDataConfirmOpen(false)} disabled={isClearingData} aria-label={copy.settings.clearDataCancel}><Icon name="close" /></button>
            </div>
            <p className="modal-copy">{copy.settings.clearDataDescription}</p>
            <ul className="cache-clear-list">
              <li><Icon name="chat" /><span>{copy.settings.clearDataConversations}</span></li>
              <li><Icon name="document" /><span>{copy.settings.clearDataDocuments}</span></li>
              <li><Icon name="bookmark" /><span>{copy.settings.clearDataFavorites}</span></li>
            </ul>
            <p className="cache-clear-preserved"><Icon name="shield" />{copy.settings.clearDataPreserved}</p>
            <div className="modal-actions">
              <button type="button" onClick={() => setClearDataConfirmOpen(false)} disabled={isClearingData}>{copy.settings.clearDataCancel}</button>
              <button className="danger-solid" type="button" onClick={() => void clearWorkspaceData()} disabled={isClearingData}>{isClearingData ? copy.settings.clearingData : copy.settings.clearDataConfirm}</button>
            </div>
          </div>
        </div>
      )}

      {documentManagerOpen && (
        <div className="document-manager-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDocumentManagerOpen(false) }}>
          <section className={`document-manager ${managerSelectedIds.length > 0 ? 'has-bulk-selection' : ''}`} role="dialog" aria-modal="true" aria-label="管理文档">
            <header className="document-manager-header">
              <div><span>文档库</span><h2>管理文档</h2><p>点击文档加入当前会话，勾选后可批量管理。</p></div>
              <div>
                <button className="icon-button" type="button" onClick={() => setDocumentManagerOpen(false)} aria-label="关闭文档管理"><Icon name="close" /></button>
              </div>
            </header>

            <div className="document-manager-body">
              <aside className="group-sidebar">
                <div className="group-sidebar-heading"><span>分组</span><strong>{documentOrganizer.groups.length}</strong></div>
                <div className={`group-row is-all ${activeGroup === '全部' ? 'is-active' : ''}`}>
                  <button type="button" onClick={() => setActiveGroup('全部')}><span>全部文档</span><strong>{documents.length}</strong></button>
                </div>
                {documentOrganizer.groups.map((group) => (
                  <div className={`group-row ${activeGroup === group ? 'is-active' : ''}`} key={group}>
                    <button type="button" onClick={() => setActiveGroup(group)}>
                      <span>{group}</span>
                      <strong>{documents.filter((document) => documentOrganizer.groupById[document.id] === group).length}</strong>
                    </button>
                    <span className="group-row-actions">
                      <button type="button" onClick={() => { setEditingGroup(group); setGroupRenameValue(group) }} aria-label={`重命名分组 ${group}`}><Icon name="edit" /></button>
                      <button className="danger" type="button" onClick={() => openGroupDeletion(group)} aria-label={`删除分组 ${group}`}><Icon name="trash" /></button>
                    </span>
                  </div>
                ))}
                <form onSubmit={(event) => { event.preventDefault(); createGroup() }}>
                  <input value={newGroupName} onChange={(event) => setNewGroupName(event.target.value)} placeholder="新分组名称" maxLength={30} aria-label="新分组名称" />
                  <button type="submit" disabled={!newGroupName.trim()} aria-label="创建分组"><Icon name="plus" /></button>
                </form>
              </aside>

              <div className="manager-document-list" onScroll={() => setPreviewTooltip(null)}>
                <div className="manager-list-heading">
                  <div className="manager-heading-tools">
                    <button
                      className={`manager-search-toggle ${managerSearchOpen || search ? 'is-active' : ''}`}
                      type="button"
                      onClick={() => setManagerSearchOpen((current) => !current)}
                      aria-label={managerSearchOpen ? '收起搜索' : '搜索文档'}
                      aria-expanded={managerSearchOpen}
                    ><Icon name="search" /></button>
                    {managerSearchOpen && (
                      <label className="manager-list-search">
                        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索文档" aria-label="搜索文档" autoFocus />
                        {search && <button type="button" onClick={() => setSearch('')} aria-label="清空搜索"><Icon name="close" /></button>}
                      </label>
                    )}
                    <div className="manager-heading-copy">
                    <button
                      className={`manager-check ${visibleDocuments.length > 0 && visibleDocuments.every((document) => managerSelectedIds.includes(document.id)) ? 'is-checked' : ''}`}
                      type="button"
                      onClick={toggleVisibleManagerDocuments}
                      disabled={visibleDocuments.length === 0}
                      aria-label={visibleDocuments.length > 0 && visibleDocuments.every((document) => managerSelectedIds.includes(document.id)) ? '取消选择当前结果' : '选择当前结果'}
                    >{visibleDocuments.length > 0 && visibleDocuments.every((document) => managerSelectedIds.includes(document.id)) && <Icon name="check" />}</button>
                    <span className="manager-heading-label"><strong>{activeGroup}</strong><span>{visibleDocuments.length} 篇当前结果</span></span>
                    </div>
                  </div>
                </div>
                {isLoadingDocuments ? <div className="sidebar-placeholder">正在同步资料库…</div> : visibleDocuments.length === 0 ? <div className="sidebar-placeholder">没有符合条件的文档。</div> : visibleDocuments.map((document) => {
                  const selected = selectedIds.includes(document.id)
                  const managerSelected = managerSelectedIds.includes(document.id)
                  const statusDetail = document.status === 'completed' ? `${document.page_count} 页 · ${document.chunk_count} 个片段` : document.processing_message ?? statusLabels[document.status] ?? document.status
                  return (
                    <div
                      className={`manager-document-row ${selected ? 'is-selected' : ''} ${managerSelected ? 'is-bulk-selected' : ''}`}
                      key={document.id}
                      draggable={document.status === 'completed'}
                      onDragStart={(event) => { setDraggingDocumentId(document.id); event.dataTransfer.setData('text/document-id', document.id); event.dataTransfer.effectAllowed = 'copyMove' }}
                      onDragEnd={() => setDraggingDocumentId(null)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => { event.preventDefault(); const sourceId = event.dataTransfer.getData('text/document-id'); if (sourceId) moveDocument(sourceId, document.id) }}
                    >
                      <button className={`manager-check ${managerSelected ? 'is-checked' : ''}`} type="button" onClick={() => toggleManagerDocument(document.id)} aria-label={`${managerSelected ? '取消选择' : '选择'} ${document.title}`}>
                        {managerSelected && <Icon name="check" />}
                      </button>
                      <span className="drag-handle" aria-hidden="true">⋮⋮</span>
                      <button className="manager-document-main" type="button" onClick={() => toggleDocument(document)} disabled={document.status !== 'completed'}>
                        <span className="document-icon"><Icon name="document" /></span>
                        <span className="document-copy">
                          <span className="document-title">{document.pinned && <span className="pin-indicator"><Icon name="pin" /></span>}<strong>{document.title}</strong></span>
                          <small><i className={`status-dot status-${document.status}`} />{statusDetail}</small>
                          {document.status === 'processing' && <span className="document-progress"><i style={{ width: `${Math.max(5, document.processing_progress)}%` }} /></span>}
                          {document.status === 'failed' && document.processing_error && <span className="document-error" title={document.processing_error}>{document.processing_error}</span>}
                        </span>
                        <span className={`scope-action ${selected ? 'is-selected' : ''} ${document.status !== 'completed' ? 'is-unavailable' : ''}`}>{document.status !== 'completed' ? statusLabels[document.status] ?? '不可加入' : selected ? '已加入' : '加入会话'}</span>
                      </button>
                      <span className="select-shell manager-group-select">
                        <select
                          value={documentOrganizer.groupById[document.id] ?? ''}
                          onChange={(event) => setDocumentOrganizer((current) => ({ ...current, groupById: { ...current.groupById, [document.id]: event.target.value } }))}
                          aria-label={`设置 ${document.title} 的分组`}
                        >
                          <option value="">未分组</option>
                          {documentOrganizer.groups.map((group) => <option key={group} value={group}>{group}</option>)}
                        </select>
                        <Icon name="chevron" />
                      </span>
                      <button className={`row-action ${document.pinned ? 'is-active' : ''}`} type="button" onClick={() => void updateDocument(document.id, { pinned: !document.pinned })} aria-label={`${document.pinned ? '取消置顶' : '置顶'} ${document.title}`}><Icon name="pin" /></button>
                      <button
                        className="row-action preview-action-with-tooltip"
                        type="button"
                        onClick={() => { setPreviewPage(1); setPreviewingDocument(document) }}
                        onMouseEnter={(event) => showPreviewTooltip(document, event.currentTarget)}
                        onMouseLeave={() => setPreviewTooltip(null)}
                        onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) showPreviewTooltip(document, event.currentTarget) }}
                        onBlur={() => setPreviewTooltip(null)}
                        disabled={!document.file_path}
                        aria-label={`预览 ${document.title}`}
                      >
                        <Icon name="preview" />
                      </button>
                      <button className="row-action" type="button" onClick={() => { setEditingDocument(document); setRenameValue(document.title) }} aria-label={`重命名 ${document.title}`}><Icon name="edit" /></button>
                      <button className="row-action danger" type="button" onClick={() => setDeletingDocument(document)} aria-label={`删除 ${document.title}`}><Icon name="trash" /></button>
                    </div>
                  )
                })}
              </div>
            </div>
            <button className="manager-upload-fab" type="button" onClick={() => fileInputRef.current?.click()} disabled={isUploading}>
              <Icon name="upload" /><span>{isUploading ? '上传中…' : '上传文件'}</span>
            </button>
            {managerSelectedIds.length > 0 && (
              <div className="manager-bulk-bar" aria-label="已选文档操作">
                <div className="manager-bulk-count"><span>{managerSelectedIds.length}</span><strong>篇已选</strong></div>
                <div className="manager-bulk-actions">
                  <div className="manager-bulk-move" ref={bulkMoveRef}>
                    <button className={bulkMoveOpen ? 'is-active' : ''} type="button" onClick={() => setBulkMoveOpen((current) => !current)} aria-haspopup="menu" aria-expanded={bulkMoveOpen}>
                      <Icon name="move" />移动<Icon name="chevron" />
                    </button>
                    {bulkMoveOpen && (
                      <div className="manager-bulk-move-menu" role="menu">
                        <span>移动到</span>
                        <button type="button" role="menuitem" onClick={() => moveManagerSelectionToGroup('__ungrouped__')}>未分组</button>
                        {documentOrganizer.groups.map((group) => <button type="button" role="menuitem" key={group} onClick={() => moveManagerSelectionToGroup(group)}>{group}</button>)}
                        <form onSubmit={(event) => { event.preventDefault(); createGroupForManagerSelection() }}>
                          <input value={bulkNewGroupName} onChange={(event) => setBulkNewGroupName(event.target.value)} maxLength={30} placeholder="新建分组…" aria-label="新建并移入分组" autoFocus />
                          <button type="submit" disabled={!bulkNewGroupName.trim()} aria-label="新建分组并移入"><Icon name="plus" /></button>
                        </form>
                      </div>
                    )}
                  </div>
                  <i className="manager-bulk-divider" aria-hidden="true" />
                  <button className="manager-bulk-delete" type="button" onClick={() => setBulkDeleteOpen(true)}><Icon name="trash" />删除</button>
                  <button className="manager-bulk-join" type="button" onClick={addManagerSelectionToConversation} disabled={!managerSelectedIds.length || documents.some((document) => managerSelectedIds.includes(document.id) && document.status !== 'completed')} title={documents.some((document) => managerSelectedIds.includes(document.id) && document.status !== 'completed') ? '只有处理完成的文档可以加入会话' : undefined}><Icon name="chat" />加入对话</button>
                  <button className="manager-bulk-clear" type="button" onClick={() => setManagerSelectedIds([])} aria-label="取消选择"><Icon name="close" /></button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {previewTooltip && (
        <div
          className={`document-hover-card floating-document-tooltip is-${previewTooltip.placement} is-anchor-${previewTooltip.anchor} ${previewTooltip.kind === 'first-page' ? 'is-first-page' : ''}`}
          role="tooltip"
          style={{ left: previewTooltip.left, top: previewTooltip.top }}
        >
          <div className="floating-tooltip-heading">
            <strong>{previewTooltip.kind === 'first-page' ? '文件第一页' : '内容简介'}</strong>
            {previewTooltip.kind === 'first-page' && <small>{previewTooltip.document.title}</small>}
          </div>
          <span>{previewTooltip.kind === 'first-page'
            ? previewTooltip.document.first_page_preview || '第一页没有可提取的文本内容。'
            : previewTooltip.document.summary || (previewTooltip.document.status === 'completed' ? `已完成解析，共 ${previewTooltip.document.page_count} 页、${previewTooltip.document.chunk_count} 个检索片段。` : previewTooltip.document.processing_error || previewTooltip.document.processing_message || '正文尚未解析，暂时无法生成内容简介。')}</span>
        </div>
      )}

      {selectedQuote && !settingsOpen && !favoritesOpen && !documentManagerOpen && !previewingDocument && !citationComposer && (
        <button
          className="selection-followup-action"
          type="button"
          style={{ left: selectedQuote.left, top: selectedQuote.top }}
          onClick={addSelectedQuoteToQuestion}
        >
          <span>1</span>
        </button>
      )}

      {previewingDocument && <PdfPreview document={previewingDocument} page={previewPage} onClose={() => setPreviewingDocument(null)} onAddQuote={(text, page) => addPdfQuoteToQuestion(text, previewingDocument, page)} />}

      {duplicateUpload && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDuplicateUpload(null) }}>
          <div className="modal duplicate-modal">
            <div className="modal-heading">
              <div><span>检测到重复内容</span><h2>这份文件已经上传</h2></div>
              <button type="button" onClick={() => setDuplicateUpload(null)} aria-label="关闭重复提示"><Icon name="close" /></button>
            </div>
            <p className="modal-copy">资料库中已有“{duplicateUpload.existingTitle}”。如果仍然上传，将作为独立副本保存，不会覆盖原文档。</p>
            <div className="duplicate-name"><span>新副本名称</span><strong>{duplicateUpload.suggestedTitle}</strong></div>
            <div className="modal-actions">
              <button type="button" onClick={() => setDuplicateUpload(null)}>取消上传</button>
              <button className="primary" type="button" onClick={() => void uploadDocument(duplicateUpload.file, true, duplicateUpload.addToConversation)} disabled={isUploading}>
                {isUploading ? '上传中…' : '仍然上传'}
              </button>
            </div>
          </div>
        </div>
      )}

      {editingConversation && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingConversation(null) }}>
          <form className="modal" onSubmit={(event) => {
            event.preventDefault()
            const title = conversationRenameValue.trim()
            if (!title) return
            updateConversation(editingConversation.id, { title })
            setEditingConversation(null)
          }}>
            <div className="modal-heading"><div><span>编辑会话</span><h2>重命名</h2></div><button type="button" onClick={() => setEditingConversation(null)} aria-label="关闭"><Icon name="close" /></button></div>
            <label htmlFor="rename-conversation">会话名称</label>
            <input id="rename-conversation" value={conversationRenameValue} onChange={(event) => setConversationRenameValue(event.target.value)} maxLength={80} autoFocus />
            <div className="modal-actions"><button type="button" onClick={() => setEditingConversation(null)}>取消</button><button className="primary" type="submit" disabled={!conversationRenameValue.trim()}>保存名称</button></div>
          </form>
        </div>
      )}

      {deletingConversation && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeletingConversation(null) }}>
          <div className="modal">
            <div className="modal-heading"><div><span>{conversations.length === 1 ? '清空会话' : '删除会话'}</span><h2>{conversations.length === 1 ? '清空为新会话？' : '确认删除？'}</h2></div><button type="button" onClick={() => setDeletingConversation(null)} aria-label="关闭"><Icon name="close" /></button></div>
            <p className="modal-copy">{conversations.length === 1
              ? `“${deletingConversation.title}”是最后一个会话。其聊天记录和文档范围会被清空，然后回到一个空白新会话；文档资料不会被删除。`
              : `“${deletingConversation.title}”及其聊天记录会从本机删除，文档资料不会受到影响。`}</p>
            <div className="modal-actions"><button type="button" onClick={() => setDeletingConversation(null)}>取消</button><button className="danger-solid" type="button" onClick={() => deleteConversation(deletingConversation.id)}>{conversations.length === 1 ? '清空会话' : '确认删除'}</button></div>
          </div>
        </div>
      )}

      {editingDocument && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingDocument(null) }}>
          <form className="modal" onSubmit={async (event) => {
            event.preventDefault()
            const cleanTitle = renameValue.trim()
            if (!cleanTitle) return
            if (await updateDocument(editingDocument.id, { title: cleanTitle })) setEditingDocument(null)
          }}>
            <div className="modal-heading"><div><span>编辑文档</span><h2>重命名</h2></div><button type="button" onClick={() => setEditingDocument(null)} aria-label="关闭"><Icon name="close" /></button></div>
            <label htmlFor="rename-document">文档名称</label>
            <input id="rename-document" value={renameValue} onChange={(event) => setRenameValue(event.target.value)} maxLength={200} autoFocus />
            <div className="modal-actions"><button type="button" onClick={() => setEditingDocument(null)}>取消</button><button className="primary" type="submit" disabled={!renameValue.trim() || isMutating}>保存名称</button></div>
          </form>
        </div>
      )}

      {editingGroup && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingGroup(null) }}>
          <form className="modal" onSubmit={(event) => { event.preventDefault(); renameGroup() }}>
            <div className="modal-heading"><div><span>管理分组</span><h2>重命名分组</h2></div><button type="button" onClick={() => setEditingGroup(null)} aria-label="关闭"><Icon name="close" /></button></div>
            <label htmlFor="rename-group">分组名称</label>
            <input id="rename-group" value={groupRenameValue} onChange={(event) => setGroupRenameValue(event.target.value)} maxLength={30} autoFocus />
            <div className="modal-actions"><button type="button" onClick={() => setEditingGroup(null)}>取消</button><button className="primary" type="submit" disabled={!groupRenameValue.trim()}>保存名称</button></div>
          </form>
        </div>
      )}

      {groupToDelete && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !isMutating) setGroupToDelete(null) }}>
          <div className="modal group-delete-modal" role="alertdialog" aria-modal="true" aria-labelledby="group-delete-title">
            <div className="modal-heading"><div><span>删除分组</span><h2 id="group-delete-title">如何处理“{groupToDelete}”？</h2></div><button type="button" onClick={() => setGroupToDelete(null)} disabled={isMutating} aria-label="关闭"><Icon name="close" /></button></div>
            <p className="modal-copy">该分组包含 {documents.filter((document) => documentOrganizer.groupById[document.id] === groupToDelete).length} 篇文档。请选择删除分组后的处理方式。</p>
            <div className="group-delete-options" role="radiogroup" aria-label="分组删除方式">
              <label className={groupDeleteMode === 'dissolve' ? 'is-selected' : ''}>
                <input type="radio" name="group-delete-mode" value="dissolve" checked={groupDeleteMode === 'dissolve'} onChange={() => setGroupDeleteMode('dissolve')} />
                <i aria-hidden="true" />
                <span><strong>仅解散分组</strong><small>文档全部保留，并变为未分组状态。</small></span>
              </label>
              <label className={`is-danger ${groupDeleteMode === 'documents' ? 'is-selected' : ''}`}>
                <input type="radio" name="group-delete-mode" value="documents" checked={groupDeleteMode === 'documents'} onChange={() => setGroupDeleteMode('documents')} />
                <i aria-hidden="true" />
                <span><strong>连同文档一起删除</strong><small>永久删除原始文件、页面内容和索引，无法撤销。</small></span>
              </label>
            </div>
            <div className="modal-actions"><button type="button" onClick={() => setGroupToDelete(null)} disabled={isMutating}>取消</button><button className={groupDeleteMode === 'documents' ? 'danger-solid' : 'primary'} type="button" onClick={confirmGroupDeletion} disabled={isMutating}>{isMutating ? '处理中…' : groupDeleteMode === 'documents' ? '删除分组和文档' : '解散分组'}</button></div>
          </div>
        </div>
      )}

      {deletingDocument && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeletingDocument(null) }}>
          <div className="modal">
            <div className="modal-heading"><div><span>删除文档</span><h2>确认永久删除？</h2></div><button type="button" onClick={() => setDeletingDocument(null)} aria-label="关闭"><Icon name="close" /></button></div>
            <p className="modal-copy">“{deletingDocument.title}”及其页面、索引片段和原始文件都将被删除，此操作无法撤销。</p>
            <div className="modal-actions"><button type="button" onClick={() => setDeletingDocument(null)}>取消</button><button className="danger-solid" type="button" onClick={() => void deleteDocument(deletingDocument)} disabled={isMutating}>{isMutating ? '删除中…' : '确认删除'}</button></div>
          </div>
        </div>
      )}

      {bulkDeleteOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !isMutating) setBulkDeleteOpen(false) }}>
          <div className="modal bulk-delete-modal" role="alertdialog" aria-modal="true" aria-labelledby="bulk-delete-title">
            <div className="modal-heading"><div><span>批量删除</span><h2 id="bulk-delete-title">删除 {managerSelectedIds.length} 篇文档？</h2></div><button type="button" onClick={() => setBulkDeleteOpen(false)} disabled={isMutating} aria-label="关闭"><Icon name="close" /></button></div>
            <p className="modal-copy">原始文件、页面内容和索引片段都会永久删除。会话中的历史回答仍会保留，但已删除的来源无法再次预览。</p>
            <div className="bulk-delete-preview">
              {documents.filter((document) => managerSelectedIds.includes(document.id)).slice(0, 4).map((document) => <span key={document.id}><Icon name="document" />{document.title}</span>)}
              {managerSelectedIds.length > 4 && <small>另有 {managerSelectedIds.length - 4} 篇</small>}
            </div>
            <div className="modal-actions"><button type="button" onClick={() => setBulkDeleteOpen(false)} disabled={isMutating}>取消</button><button className="danger-solid" type="button" onClick={() => void deleteManagerSelection()} disabled={isMutating}>{isMutating ? '删除中…' : `确认删除 ${managerSelectedIds.length} 篇`}</button></div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
