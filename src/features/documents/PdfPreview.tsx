import { useEffect, useState, type MouseEvent as ReactMouseEvent } from 'react'
import type { ResearchDocument } from '../../types'
import { Icon } from '../../components/ui/Icon'

type PdfPreviewProps = {
  document: ResearchDocument
  page: number
  onClose: () => void
  onAddQuote: (text: string, page: number) => void
}

type DocumentPage = { page_number: number; text: string }
type SelectionAction = { text: string; left: number; top: number }

export function PdfPreview({ document, page, onClose, onAddQuote }: PdfPreviewProps) {
  const [pageText, setPageText] = useState('')
  const [loadingText, setLoadingText] = useState(true)
  const [selectionAction, setSelectionAction] = useState<SelectionAction | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setLoadingText(true)
    setPageText('')
    setSelectionAction(null)
    void fetch(`/api/documents/${document.id}/pages?page_number=${page}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('无法读取页面文本')
        return response.json() as Promise<DocumentPage[]>
      })
      .then((pages) => setPageText(pages.find((item) => item.page_number === page)?.text?.trim() ?? ''))
      .catch((error) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setPageText('')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingText(false)
      })
    return () => controller.abort()
  }, [document.id, page])

  useEffect(() => {
    if (!selectionAction) return
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.pdf-selection-action')) return
      setSelectionAction(null)
    }
    globalThis.document.addEventListener('pointerdown', dismiss)
    return () => globalThis.document.removeEventListener('pointerdown', dismiss)
  }, [selectionAction])

  function captureSelection(event: ReactMouseEvent<HTMLElement>) {
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      setSelectionAction(null)
      return
    }
    const range = selection.getRangeAt(0)
    if (!event.currentTarget.contains(range.commonAncestorContainer)) {
      setSelectionAction(null)
      return
    }
    const text = selection.toString().replace(/\s+/g, ' ').trim()
    if (!text) {
      setSelectionAction(null)
      return
    }
    const rect = range.getBoundingClientRect()
    const width = 112
    setSelectionAction({
      text,
      left: Math.max(12, Math.min(window.innerWidth - width - 12, rect.left + rect.width / 2 - width / 2)),
      top: rect.top > 54 ? rect.top - 42 : rect.bottom + 8,
    })
  }

  return (
    <div className="pdf-preview-backdrop" role="dialog" aria-modal="true" aria-label={`预览 ${document.title}`} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="pdf-preview-shell">
        <header className="pdf-preview-header">
          <div><span>DOCUMENT PREVIEW</span><strong>{document.title}</strong></div>
          <div className="pdf-preview-actions">
            <a href={`/api/documents/${document.id}/file`} download={document.title}><Icon name="download" />下载</a>
            <button type="button" onClick={onClose} aria-label="关闭文件预览"><Icon name="close" /></button>
          </div>
        </header>
        <div className="pdf-preview-body">
          <div className="pdf-frame-wrap">
            <iframe title={`预览 ${document.title}`} src={`/api/documents/${document.id}/file#page=${page}&view=FitH`} />
          </div>
          <aside className="pdf-page-text-panel">
            <header><span>页面文本</span><strong>第 {page} 页</strong></header>
            <p className="pdf-text-hint">选择下方文字，可将原文和页码加入对话。</p>
            <article onMouseUp={captureSelection}>
              {loadingText ? <span className="pdf-text-placeholder">正在读取页面文本…</span> : pageText || <span className="pdf-text-placeholder">当前页面没有可选择的文本。</span>}
            </article>
          </aside>
        </div>
        {selectionAction && (
          <button
            className="pdf-selection-action"
            type="button"
            style={{ left: selectionAction.left, top: selectionAction.top }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onAddQuote(selectionAction.text, page)
              window.getSelection()?.removeAllRanges()
              setSelectionAction(null)
            }}
          ><Icon name="chat" />加入对话</button>
        )}
      </section>
    </div>
  )
}
