import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import type { FavoriteAnswer, Source } from '../../types'
import { MarkdownContent } from '../../components/research/MarkdownContent'
import { Icon } from '../../components/ui/Icon'

type FavoritesDrawerProps = {
  answers: FavoriteAnswer[]
  selected: FavoriteAnswer | null
  width: number
  onClose: () => void
  onResizeStart: (event: ReactPointerEvent<HTMLButtonElement>) => void
  onResetWidth: () => void
  onStepWidth: (direction: 'wider' | 'narrower') => void
  onSelect: (id: string) => void
  onRemove: (id: string) => void
  onOpenSource: (source: Source) => void
}

export function FavoritesDrawer({ answers, selected, width, onClose, onResizeStart, onResetWidth, onStepWidth, onSelect, onRemove, onOpenSource }: FavoritesDrawerProps) {
  return (
    <div className="favorites-backdrop" role="presentation" style={{ '--favorites-width': `${width}px` } as CSSProperties} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="favorites-drawer" role="dialog" aria-modal="true" aria-label="收藏夹">
        <button
          className="favorites-resize-handle"
          type="button"
          aria-label="拖动调整收藏夹宽度"
          title="拖动调整宽度，双击恢复默认"
          onPointerDown={onResizeStart}
          onDoubleClick={onResetWidth}
          onKeyDown={(event) => {
            if (event.key === 'ArrowLeft') onStepWidth('wider')
            if (event.key === 'ArrowRight') onStepWidth('narrower')
          }}
        />
        <header className="favorites-heading">
          <div><span>FAVORITES</span><h2>收藏夹</h2><p>{answers.length} 条研究回答</p></div>
          <button type="button" onClick={onClose} aria-label="关闭收藏夹"><Icon name="close" /></button>
        </header>
        {answers.length === 0 ? (
          <div className="favorites-empty"><Icon name="bookmark" /><strong>还没有收藏</strong><p>在模型回答右上角点击“收藏”，答案和引用页会保存在这里。</p></div>
        ) : (
          <div className="favorites-layout">
            <nav className="favorites-list" aria-label="收藏的回答">
              {answers.map((favorite) => (
                <div className={selected?.id === favorite.id ? 'is-active' : ''} key={favorite.id}>
                  <button type="button" onClick={() => onSelect(favorite.id)}>
                    <strong>{favorite.question}</strong>
                    <small>{favorite.conversationTitle} · {new Date(favorite.createdAt).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })}</small>
                    <span>{favorite.sources.length} 个引用页</span>
                  </button>
                  <button type="button" onClick={() => onRemove(favorite.id)} aria-label={`取消收藏 ${favorite.question}`}><Icon name="bookmark" /></button>
                </div>
              ))}
            </nav>
            {selected && (
              <article className="favorite-reader">
                <header><span>COLLECTED ANSWER</span><h3>{selected.question}</h3><p>{selected.conversationTitle}</p></header>
                <div className="favorite-markdown markdown-content"><MarkdownContent content={selected.content} /></div>
                <div className="favorite-pages">
                  <span>引用页 · 已去重</span>
                  {selected.sources.length > 0 ? selected.sources.map((source) => (
                    <button type="button" onClick={() => onOpenSource(source)} key={`${source.document_id ?? source.document_title}-${source.page_number}`}>
                      <Icon name="document" /><span><strong>{source.document_title ?? '文档'}</strong><small>第 {source.page_number} 页</small></span><Icon name="preview" />
                    </button>
                  )) : <p>这条回答没有本地 PDF 引用页。</p>}
                </div>
              </article>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
