import type { ResearchDocument } from '../../types'
import { Icon } from '../../components/ui/Icon'

type PdfPreviewProps = { document: ResearchDocument; page: number; onClose: () => void }

export function PdfPreview({ document, page, onClose }: PdfPreviewProps) {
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
        <div className="pdf-frame-wrap">
          <iframe title={`预览 ${document.title}`} src={`/api/documents/${document.id}/file#page=${page}&view=FitH`} />
        </div>
      </section>
    </div>
  )
}
