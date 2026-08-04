import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { DetectedCitation } from '../../types'
import { Icon } from '../ui/Icon'

type CitationPassageProps = {
  citation: DetectedCitation
  tone: number
  favorite: boolean
  children: ReactNode
  onToggleFavorite: (citation: DetectedCitation) => void
  onGenerate: (citation: DetectedCitation) => void
}

export function CitationPassage({ citation, tone, favorite, children, onToggleFavorite, onGenerate }: CitationPassageProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const dismiss = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    globalThis.document.addEventListener('pointerdown', dismiss)
    return () => globalThis.document.removeEventListener('pointerdown', dismiss)
  }, [menuOpen])

  return (
    <div className={`citation-passage tone-${tone}`} ref={rootRef}>
      <p>{children}</p>
      <button className="citation-menu-trigger" type="button" onClick={() => setMenuOpen((current) => !current)} aria-label="引用操作" aria-expanded={menuOpen}><Icon name="more" /></button>
      {menuOpen && (
        <div className="citation-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => { onToggleFavorite(citation); setMenuOpen(false) }}><Icon name="bookmark" />{favorite ? '取消收藏' : '收藏引用'}</button>
          <button type="button" role="menuitem" onClick={() => { onGenerate(citation); setMenuOpen(false) }}><Icon name="spark" />生成引用</button>
        </div>
      )}
    </div>
  )
}
