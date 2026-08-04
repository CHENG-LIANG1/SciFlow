import type { DetectedCitation, Source } from '../types'

export const citationFormatOptions = [
  { value: 'apa7', label: 'APA 7th', description: 'Author–date' },
  { value: 'harvard', label: 'Harvard', description: 'Author–date' },
  { value: 'mla9', label: 'MLA 9th', description: 'Author–page' },
  { value: 'chicago', label: 'Chicago', description: 'Notes and bibliography' },
  { value: 'ieee', label: 'IEEE', description: 'Numeric citation' },
  { value: 'vancouver', label: 'Vancouver', description: 'Numeric biomedical style' },
] as const

function stableCitationId(text: string, page: number, documentId?: string | null) {
  const input = `${documentId ?? ''}|${page}|${text.replace(/\s+/g, ' ').trim().toLocaleLowerCase()}`
  let hash = 2166136261
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `citation-${(hash >>> 0).toString(36)}`
}

export function detectCitation(text: string, sources: Source[] = []): DetectedCitation | null {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (normalized.length < 12) return null
  const match = normalized.match(/(?:\b(?:page|pg\.?|p\.)\s*(\d+)\b|第\s*(\d+)\s*页)/i)
  const pageNumber = Number(match?.[1] ?? match?.[2])
  if (!Number.isFinite(pageNumber) || pageNumber < 1) return null
  const source = sources.find((item) => item.page_number === pageNumber && item.document_title && normalized.toLocaleLowerCase().includes(item.document_title.toLocaleLowerCase()))
    ?? sources.find((item) => item.page_number === pageNumber)
  return {
    id: stableCitationId(normalized, pageNumber, source?.document_id),
    text: normalized,
    pageNumber,
    documentId: source?.document_id,
    documentTitle: source?.document_title,
  }
}

export function formatCitationText(citation: DetectedCitation, format: string, paraphrasedText?: string) {
  const text = (paraphrasedText || citation.text)
    .trim()
    .replace(/\s*[（(](?:page|pg\.?|p\.?)\s*\d+[^)）]*[)）]\s*$/i, '')
    .replace(/\s*[（(]第\s*\d+\s*页[^)）]*[)）]\s*$/, '')
    .replace(/[.。]$/, '')
  const title = citation.documentTitle || 'Untitled source'
  const page = citation.pageNumber
  switch (format) {
    case 'harvard': return `‘${text}’ (${title}, no date, p. ${page}).`
    case 'mla9': return `“${text}” (${title} ${page}).`
    case 'chicago': return `“${text}.” ${title}, ${page}.`
    case 'ieee': return `“${text},” ${title}, p. ${page}.`
    case 'vancouver': return `“${text}.” ${title}. p. ${page}.`
    default: return `“${text}” (${title}, n.d., p. ${page}).`
  }
}
