import { Children, isValidElement, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { DetectedCitation, Source } from '../../types'
import { detectCitation } from '../../lib/citations'
import { CitationPassage } from './CitationPassage'
import { MermaidDiagram } from './MermaidDiagram'

type MarkdownContentProps = {
  content: string
  sources?: Source[]
  favoriteCitationIds?: string[]
  onToggleCitation?: (citation: DetectedCitation) => void
  onGenerateCitation?: (citation: DetectedCitation) => void
}

function extractText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (!node) return ''
  if (Array.isArray(node)) return node.map(extractText).join('')
  if (isValidElement<{ children?: ReactNode }>(node)) return extractText(node.props.children)
  return Children.toArray(node).map(extractText).join('')
}

function containsCitationPassage(node: ReactNode): boolean {
  if (!node) return false
  if (Array.isArray(node)) return node.some(containsCitationPassage)
  if (isValidElement<{ children?: ReactNode }>(node)) return node.type === CitationPassage || containsCitationPassage(node.props.children)
  return false
}

export function MarkdownContent({ content, sources = [], favoriteCitationIds = [], onToggleCitation, onGenerateCitation }: MarkdownContentProps) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        code({ className, children }) {
          const language = /language-([\w-]+)/.exec(className ?? '')?.[1]
          if (language === 'mermaid') return <MermaidDiagram chart={String(children).replace(/\n$/, '')} />
          return <code className={className}>{children}</code>
        },
        p({ children }) {
          const citation = detectCitation(extractText(children), sources)
          if (!citation || !onToggleCitation || !onGenerateCitation) return <p>{children}</p>
          return (
            <CitationPassage
              citation={citation}
              tone={citation.pageNumber % 4}
              favorite={favoriteCitationIds.includes(citation.id)}
              onToggleFavorite={onToggleCitation}
              onGenerate={onGenerateCitation}
            >{children}</CitationPassage>
          )
        },
        li({ children }) {
          if (containsCitationPassage(children)) return <li>{children}</li>
          const citation = detectCitation(extractText(children), sources)
          if (!citation || !onToggleCitation || !onGenerateCitation) return <li>{children}</li>
          return <li><CitationPassage citation={citation} tone={citation.pageNumber % 4} favorite={favoriteCitationIds.includes(citation.id)} onToggleFavorite={onToggleCitation} onGenerate={onGenerateCitation}>{children}</CitationPassage></li>
        },
      }}
    >
      {content}
    </ReactMarkdown>
  )
}
