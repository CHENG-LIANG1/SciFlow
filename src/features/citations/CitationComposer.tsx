import { useMemo, useState } from 'react'
import type { CitationFormat, DetectedCitation } from '../../types'
import { citationFormatOptions, formatCitationText } from '../../lib/citations'
import { CustomSelect } from '../../components/ui/CustomSelect'
import { Icon } from '../../components/ui/Icon'

type CitationComposerProps = {
  citation: DetectedCitation
  defaultFormat: CitationFormat
  onClose: () => void
  onParaphrase: (citation: DetectedCitation) => Promise<string>
}

export function CitationComposer({ citation, defaultFormat, onClose, onParaphrase }: CitationComposerProps) {
  const [format, setFormat] = useState<CitationFormat>(defaultFormat)
  const [text, setText] = useState(citation.text)
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const formattedCitation = useMemo(() => formatCitationText(citation, format, text), [citation, format, text])

  async function refreshParaphrase() {
    setLoading(true)
    setError('')
    try {
      setText(await onParaphrase({ ...citation, text }))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '改写失败，请稍后重试。')
    } finally {
      setLoading(false)
    }
  }

  async function copyCitation() {
    try {
      await navigator.clipboard.writeText(formattedCitation)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setError('复制失败，请检查浏览器剪贴板权限。')
    }
  }

  return (
    <div className="modal-backdrop citation-composer-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="citation-composer" role="dialog" aria-modal="true" aria-label="生成引用">
        <header>
          <div><span>CITATION STUDIO</span><h2>生成引用</h2><p>{citation.documentTitle || '未命名文档'} · 第 {citation.pageNumber} 页</p></div>
          <button type="button" onClick={onClose} aria-label="关闭引用生成"><Icon name="close" /></button>
        </header>
        <div className="citation-composer-body">
          <div className="citation-text-heading"><span>引用文本</span><button type="button" onClick={() => void refreshParaphrase()} disabled={loading}><Icon name="refresh" />{loading ? '正在改写…' : '刷新改写'}</button></div>
          <textarea value={text} onChange={(event) => setText(event.target.value)} rows={7} aria-label="引用文本" />
          <div className="citation-format-row">
            <label><span>引用格式</span><CustomSelect value={format} options={[...citationFormatOptions]} onChange={(value) => setFormat(value as CitationFormat)} ariaLabel="引用格式" compact /></label>
          </div>
          <div className="citation-output"><span>生成结果</span><p>{formattedCitation}</p></div>
          {error && <p className="citation-composer-error" role="alert">{error}</p>}
        </div>
        <footer><button type="button" onClick={onClose}>取消</button><button className="primary" type="button" onClick={() => void copyCitation()}><Icon name={copied ? 'check' : 'copy'} />{copied ? '已复制' : '复制引用'}</button></footer>
      </section>
    </div>
  )
}
