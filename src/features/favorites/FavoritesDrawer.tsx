import { useEffect, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import type { DetectedCitation, FavoriteAnswer, FavoriteCitation, Source } from '../../types'
import { MarkdownContent } from '../../components/research/MarkdownContent'
import { Icon } from '../../components/ui/Icon'

type FavoritesDrawerProps = {
  answers: FavoriteAnswer[]
  citations: FavoriteCitation[]
  selected: FavoriteAnswer | null
  width: number
  onClose: () => void
  onResizeStart: (event: ReactPointerEvent<HTMLButtonElement>) => void
  onResetWidth: () => void
  onStepWidth: (direction: 'wider' | 'narrower') => void
  onSelect: (id: string) => void
  onRemove: (id: string) => void
  onRemoveCitation: (id: string) => void
  onToggleCitation: (citation: DetectedCitation, question: string, conversationTitle: string) => void
  onGenerateCitation: (citation: DetectedCitation) => void
  onOpenSource: (source: Source) => void
}

export function FavoritesDrawer({ answers, citations, selected, width, onClose, onResizeStart, onResetWidth, onStepWidth, onSelect, onRemove, onRemoveCitation, onToggleCitation, onGenerateCitation, onOpenSource }: FavoritesDrawerProps) {
  const [tab, setTab] = useState<'answers' | 'citations'>(answers.length > 0 ? 'answers' : 'citations')
  const [selectedCitationId, setSelectedCitationId] = useState<string | null>(citations[0]?.id ?? null)
  const selectedCitation = citations.find((citation) => citation.id === selectedCitationId) ?? citations[0] ?? null

  useEffect(() => {
    if (selectedCitationId && citations.some((citation) => citation.id === selectedCitationId)) return
    setSelectedCitationId(citations[0]?.id ?? null)
  }, [citations, selectedCitationId])

  return (
    <div className="favorites-backdrop" role="presentation" style={{ '--favorites-width': `${width}px` } as CSSProperties} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="favorites-drawer" role="dialog" aria-modal="true" aria-label="收藏夹">
        <button className="favorites-resize-handle" type="button" aria-label="拖动调整收藏夹宽度" title="拖动调整宽度，双击恢复默认" onPointerDown={onResizeStart} onDoubleClick={onResetWidth} onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') onStepWidth('wider')
          if (event.key === 'ArrowRight') onStepWidth('narrower')
        }} />
        <header className="favorites-heading">
          <div><span>FAVORITES</span><h2>收藏夹</h2><p>{answers.length + citations.length} 条收藏内容</p></div>
          <button type="button" onClick={onClose} aria-label="关闭收藏夹"><Icon name="close" /></button>
        </header>
        <div className="favorites-tabs" role="tablist" aria-label="收藏类型">
          <button className={tab === 'answers' ? 'is-active' : ''} type="button" role="tab" aria-selected={tab === 'answers'} onClick={() => setTab('answers')}>回答 <span>{answers.length}</span></button>
          <button className={tab === 'citations' ? 'is-active' : ''} type="button" role="tab" aria-selected={tab === 'citations'} onClick={() => setTab('citations')}>引用 <span>{citations.length}</span></button>
        </div>

        {tab === 'answers' && (answers.length === 0 ? (
          <div className="favorites-empty"><Icon name="bookmark" /><strong>还没有收藏回答</strong><p>在模型回答右上角点击“收藏”，完整答案和引用页会保存在这里。</p></div>
        ) : (
          <div className="favorites-layout">
            <nav className="favorites-list" aria-label="收藏的回答">
              {answers.map((favorite) => (
                <div className={selected?.id === favorite.id ? 'is-active' : ''} key={favorite.id}>
                  <button type="button" onClick={() => onSelect(favorite.id)}><strong>{favorite.question}</strong><small>{favorite.conversationTitle} · {new Date(favorite.createdAt).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })}</small><span>{favorite.sources.length} 个引用页</span></button>
                  <button type="button" onClick={() => onRemove(favorite.id)} aria-label={`取消收藏 ${favorite.question}`}><Icon name="bookmark" /></button>
                </div>
              ))}
            </nav>
            {selected && (
              <article className="favorite-reader">
                <header><span>COLLECTED ANSWER</span><h3>{selected.question}</h3><p>{selected.conversationTitle}</p></header>
                <div className="favorite-markdown markdown-content"><MarkdownContent content={selected.content} sources={selected.sources} favoriteCitationIds={citations.map((citation) => citation.id)} onToggleCitation={(citation) => onToggleCitation(citation, selected.question, selected.conversationTitle)} onGenerateCitation={onGenerateCitation} /></div>
                <div className="favorite-pages"><span>引用页 · 已去重</span>{selected.sources.length > 0 ? selected.sources.map((source) => (
                  <button type="button" onClick={() => onOpenSource(source)} key={`${source.document_id ?? source.document_title}-${source.page_number}`}><Icon name="document" /><span><strong>{source.document_title ?? '文档'}</strong><small>第 {source.page_number} 页</small></span><Icon name="preview" /></button>
                )) : <p>这条回答没有本地 PDF 引用页。</p>}</div>
              </article>
            )}
          </div>
        ))}

        {tab === 'citations' && (citations.length === 0 ? (
          <div className="favorites-empty"><Icon name="bookmark" /><strong>还没有收藏引用</strong><p>回答中带页码的引用段右侧可以单独收藏。</p></div>
        ) : (
          <div className="favorites-layout citation-favorites-layout">
            <nav className="favorites-list citation-favorites-list" aria-label="收藏的引用">
              {citations.map((citation) => (
                <div className={selectedCitation?.id === citation.id ? 'is-active' : ''} key={citation.id}>
                  <button type="button" onClick={() => setSelectedCitationId(citation.id)}><strong>{citation.text}</strong><small>{citation.documentTitle || '未命名文档'} · 第 {citation.pageNumber} 页</small><span>{citation.conversationTitle}</span></button>
                </div>
              ))}
            </nav>
            {selectedCitation && (
              <article className="favorite-reader citation-favorite-reader">
                <header><span>COLLECTED CITATION</span><h3>{selectedCitation.question}</h3><p>{selectedCitation.documentTitle || '未命名文档'} · 第 {selectedCitation.pageNumber} 页</p></header>
                <div className="favorite-markdown markdown-content"><MarkdownContent content={selectedCitation.text} sources={[{ page_number: selectedCitation.pageNumber, chunk_index: 0, document_id: selectedCitation.documentId, document_title: selectedCitation.documentTitle }]} favoriteCitationIds={[selectedCitation.id]} onToggleCitation={() => onRemoveCitation(selectedCitation.id)} onGenerateCitation={onGenerateCitation} /></div>
                {selectedCitation.documentId && <div className="favorite-pages"><button type="button" onClick={() => onOpenSource({ page_number: selectedCitation.pageNumber, chunk_index: 0, document_id: selectedCitation.documentId, document_title: selectedCitation.documentTitle })}><Icon name="document" /><span><strong>{selectedCitation.documentTitle || '文档'}</strong><small>第 {selectedCitation.pageNumber} 页</small></span><Icon name="preview" /></button></div>}
              </article>
            )}
          </div>
        ))}
      </section>
    </div>
  )
}
