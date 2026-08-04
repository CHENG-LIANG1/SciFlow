import type { ConversationMessage, Source } from '../types'

export function isValidProviderUrl(value: string) {
  try {
    const url = new URL(value)
    return (url.protocol === 'https:' || url.protocol === 'http:') && Boolean(url.host) && !url.username && !url.password
  } catch {
    return false
  }
}

export function uniquePageSources(sources: Source[] = []) {
  const unique = new Map<string, Source>()
  sources.forEach((source) => {
    const documentKey = source.document_id ?? source.document_title ?? 'document'
    const key = `${documentKey}:${source.page_number}`
    if (!unique.has(key)) unique.set(key, source)
  })
  return [...unique.values()]
}

export function previousUserQuestion(messages: ConversationMessage[], answerIndex: number) {
  for (let index = answerIndex - 1; index >= 0; index -= 1) {
    if (messages[index].role === 'user') return messages[index].content
  }
  return ''
}
