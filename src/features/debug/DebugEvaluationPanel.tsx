import { useEffect, useMemo, useRef, useState } from 'react'

import { MarkdownContent } from '../../components/research/MarkdownContent'
import { CustomSelect } from '../../components/ui/CustomSelect'
import { Icon } from '../../components/ui/Icon'
import type {
  EvaluationCase,
  EvaluationReport,
  EvaluationReportSummary,
  ProviderProtocol,
  ResearchDocument,
} from '../../types'


type Props = {
  documents: ResearchDocument[]
  language: 'zh-CN' | 'en'
  apiKey: string
  apiKeyConfigured: boolean
  providerProtocol: ProviderProtocol
  providerBaseUrl: string
  modelName: string
}

const text = {
  'zh-CN': {
    title: 'RAG 评测', description: '运行可复现题集，定位检索、回答和引用失败。',
    dataset: '评测题集', builtin: '项目内置题集', upload: '上传 JSON', cases: '道题',
    config: '运行配置', document: '目标文档', pipeline: '检索管线', run: '开始评测', running: '正在评测…',
    noDocuments: '没有已完成处理的文档', modelRequired: '请先在模型供应商中完成配置。',
    results: '评测结果', history: '历史报告', load: '读取报告', passRate: '通过率', hit: 'Hit@K', mrr: 'MRR', duration: '总耗时',
    analyze: 'AI 分析结果', analyzing: '正在分析…', exportJson: '导出 JSON', exportMarkdown: '导出报告',
    empty: '运行评测或读取历史报告后，在这里查看结果。', failedCases: '逐题结果',
    editJson: '预览 / 编辑 JSON', closeJson: '收起 JSON', formatJson: '格式化', datasetJson: '评测题 JSON', reportJson: '评测报告 JSON',
    jsonValid: 'JSON 有效，修改已同步。', invalidDatasetJson: '题集 JSON 必须包含至少一道具有 id 和 question 的题目。',
    invalidReportJson: '报告 JSON 必须包含 config、summary 和 cases。',
  },
  en: {
    title: 'RAG evaluation', description: 'Run reproducible cases and isolate retrieval, answer, and citation failures.',
    dataset: 'Evaluation dataset', builtin: 'Project dataset', upload: 'Upload JSON', cases: 'cases',
    config: 'Run configuration', document: 'Target document', pipeline: 'Retrieval pipeline', run: 'Run evaluation', running: 'Evaluating…',
    noDocuments: 'No processed documents available', modelRequired: 'Configure a model provider first.',
    results: 'Evaluation results', history: 'Saved reports', load: 'Load report', passRate: 'Pass rate', hit: 'Hit@K', mrr: 'MRR', duration: 'Duration',
    analyze: 'Analyze with AI', analyzing: 'Analyzing…', exportJson: 'Export JSON', exportMarkdown: 'Export report',
    empty: 'Run an evaluation or load a saved report to inspect results.', failedCases: 'Case results',
    editJson: 'Preview / edit JSON', closeJson: 'Close JSON', formatJson: 'Format', datasetJson: 'Dataset JSON', reportJson: 'Report JSON',
    jsonValid: 'Valid JSON. Changes are synced.', invalidDatasetJson: 'Dataset JSON must contain at least one case with id and question.',
    invalidReportJson: 'Report JSON must contain config, summary, and cases.',
  },
} as const


function downloadFile(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}


function extractCases(value: unknown): EvaluationCase[] | null {
  const candidate = Array.isArray(value)
    ? value
    : value && typeof value === 'object' && 'cases' in value
      ? (value as { cases?: unknown }).cases
      : null
  if (!Array.isArray(candidate) || !candidate.length) return null
  return candidate.every((item) => (
    item && typeof item === 'object'
    && typeof (item as EvaluationCase).id === 'string'
    && Boolean((item as EvaluationCase).id.trim())
    && typeof (item as EvaluationCase).question === 'string'
    && Boolean((item as EvaluationCase).question.trim())
  )) ? candidate as EvaluationCase[] : null
}


function extractReport(value: unknown): EvaluationReport | null {
  if (!value || typeof value !== 'object') return null
  const candidate = value as Partial<EvaluationReport>
  return candidate.config && typeof candidate.config === 'object'
    && candidate.summary && typeof candidate.summary === 'object'
    && Array.isArray(candidate.cases)
    ? candidate as EvaluationReport
    : null
}


function reportToMarkdown(
  report: EvaluationReport,
  copy: { passRate: string; hit: string; mrr: string },
) {
  const summary = report.summary
  const hitKey = Object.keys(summary).find((key) => key.startsWith('hit_at_'))
  const lines = [
    '# SciFlow RAG Evaluation Report',
    '',
    `- Pipeline: ${String(report.config.pipeline ?? 'unknown')}`,
    `- Model: ${String(report.config.model_name ?? 'unknown')}`,
    `- Total: ${summary.total ?? 0}`,
    `- ${copy.passRate}: ${((summary.pass_rate ?? 0) * 100).toFixed(1)}%`,
    `- ${copy.hit}: ${((hitKey ? summary[hitKey] : 0) * 100).toFixed(1)}%`,
    `- ${copy.mrr}: ${(summary.mrr ?? 0).toFixed(3)}`,
    '',
  ]
  if (report.analysis) lines.push('## AI Analysis', '', report.analysis, '')
  lines.push('## Cases', '')
  report.cases.forEach((item) => {
    lines.push(`### ${item.status} · ${item.id}`, '', item.question)
    if (item.failures?.length) lines.push('', ...item.failures.map((failure) => `- ${failure}`))
    lines.push('')
  })
  return lines.join('\n')
}


export function DebugEvaluationPanel({
  documents,
  language,
  apiKey,
  apiKeyConfigured,
  providerProtocol,
  providerBaseUrl,
  modelName,
}: Props) {
  const copy = text[language]
  const fileInputRef = useRef<HTMLInputElement>(null)
  const readyDocuments = useMemo(
    () => documents.filter((document) => document.status === 'completed'),
    [documents],
  )
  const [cases, setCases] = useState<EvaluationCase[]>([])
  const [datasetName, setDatasetName] = useState('evals/rag_cases.json')
  const [documentId, setDocumentId] = useState('')
  const [pipeline, setPipeline] = useState<'baseline' | 'advanced'>('advanced')
  const [reports, setReports] = useState<EvaluationReportSummary[]>([])
  const [selectedReport, setSelectedReport] = useState('')
  const [report, setReport] = useState<EvaluationReport | null>(null)
  const [analysis, setAnalysis] = useState('')
  const [datasetJson, setDatasetJson] = useState('[]')
  const [datasetJsonError, setDatasetJsonError] = useState('')
  const [reportJson, setReportJson] = useState('')
  const [reportJsonError, setReportJsonError] = useState('')
  const [showDatasetJson, setShowDatasetJson] = useState(false)
  const [showReportJson, setShowReportJson] = useState(false)
  const [isRunning, setIsRunning] = useState(false)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!documentId && readyDocuments[0]) setDocumentId(readyDocuments[0].id)
  }, [documentId, readyDocuments])

  async function loadBuiltinCases() {
    setError('')
    try {
      const response = await fetch('/api/evaluations/cases/default')
      if (!response.ok) throw new Error('Unable to load evals/rag_cases.json')
      const payload = await response.json() as { source: string; cases: EvaluationCase[] }
      setCases(payload.cases)
      setDatasetJson(JSON.stringify(payload.cases, null, 2))
      setDatasetJsonError('')
      setDatasetName(payload.source)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load dataset')
    }
  }

  async function refreshReports() {
    try {
      const response = await fetch('/api/evaluations/reports')
      if (!response.ok) return
      const payload = await response.json() as EvaluationReportSummary[]
      setReports(payload)
      setSelectedReport((current) => current || payload[0]?.filename || '')
    } catch {
      // Report history is optional while the backend is offline.
    }
  }

  useEffect(() => {
    void loadBuiltinCases()
    void refreshReports()
  }, [])

  async function uploadCases(file: File) {
    setError('')
    try {
      const parsed = JSON.parse(await file.text()) as unknown
      const uploadedCases = extractCases(parsed)
      if (!uploadedCases) {
        throw new Error('JSON must contain cases with id and question')
      }
      setCases(uploadedCases)
      setDatasetJson(JSON.stringify(parsed, null, 2))
      setDatasetJsonError('')
      setShowDatasetJson(true)
      setDatasetName(file.name)
      setReport(null)
      setAnalysis('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Invalid evaluation dataset')
    }
  }

  function editDatasetJson(value: string) {
    setDatasetJson(value)
    try {
      const editedCases = extractCases(JSON.parse(value) as unknown)
      if (!editedCases) throw new Error(copy.invalidDatasetJson)
      setCases(editedCases)
      setDatasetJsonError('')
      setReport(null)
      setAnalysis('')
    } catch (reason) {
      setDatasetJsonError(reason instanceof SyntaxError ? reason.message : copy.invalidDatasetJson)
    }
  }

  function editReportJson(value: string) {
    setReportJson(value)
    try {
      const editedReport = extractReport(JSON.parse(value) as unknown)
      if (!editedReport) throw new Error(copy.invalidReportJson)
      setReport(editedReport)
      setAnalysis(editedReport.analysis ?? '')
      setReportJsonError('')
    } catch (reason) {
      setReportJsonError(reason instanceof SyntaxError ? reason.message : copy.invalidReportJson)
    }
  }

  async function runEvaluation() {
    if (!documentId || !cases.length || !apiKeyConfigured) return
    setIsRunning(true)
    setError('')
    setAnalysis('')
    try {
      const response = await fetch('/api/evaluations/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Model-API-Key': apiKey },
        body: JSON.stringify({
          document_id: documentId,
          cases,
          pipeline,
          retrieval_limit: 5,
          provider_protocol: providerProtocol,
          provider_base_url: providerBaseUrl,
          model_name: modelName,
        }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.detail ?? 'Evaluation failed')
      const nextReport = payload as EvaluationReport
      setReport(nextReport)
      setReportJson(JSON.stringify(nextReport, null, 2))
      setReportJsonError('')
      await refreshReports()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Evaluation failed')
    } finally {
      setIsRunning(false)
    }
  }

  async function loadSelectedReport() {
    if (!selectedReport) return
    setError('')
    try {
      const response = await fetch(`/api/evaluations/reports/${encodeURIComponent(selectedReport)}`)
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.detail ?? 'Unable to load report')
      const loaded = payload as EvaluationReport
      setReport(loaded)
      setReportJson(JSON.stringify(loaded, null, 2))
      setReportJsonError('')
      setAnalysis(loaded.analysis ?? '')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load report')
    }
  }

  async function analyzeCurrentReport() {
    if (!report || !apiKeyConfigured) return
    setIsAnalyzing(true)
    setError('')
    try {
      const response = await fetch('/api/evaluations/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Model-API-Key': apiKey },
        body: JSON.stringify({
          report,
          provider_protocol: providerProtocol,
          provider_base_url: providerBaseUrl,
          model_name: modelName,
        }),
      })
      const payload = await response.json() as { analysis?: string; detail?: string }
      if (!response.ok) throw new Error(payload.detail ?? 'Analysis failed')
      setAnalysis(payload.analysis ?? '')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Analysis failed')
    } finally {
      setIsAnalyzing(false)
    }
  }

  const hitKey = report && Object.keys(report.summary).find((key) => key.startsWith('hit_at_'))
  const exportableReport = report ? { ...report, analysis: analysis || undefined } : null
  const totalDurationMs = report?.summary.duration_ms
    ?? report?.cases.reduce((total, item) => total + (item.duration_ms || 0), 0)
    ?? 0

  return (
    <section className="settings-section debug-evaluation">
      <div className="settings-section-title"><Icon name="reasoning" /><div><strong>{copy.title}</strong><small>{copy.description}</small></div></div>

      <div className="debug-toolbar">
        <div><span>{copy.dataset}</span><strong>{datasetName}</strong><small>{cases.length} {copy.cases}</small></div>
        <button type="button" onClick={() => void loadBuiltinCases()}><Icon name="refresh" />{copy.builtin}</button>
        <button type="button" onClick={() => fileInputRef.current?.click()}><Icon name="upload" />{copy.upload}</button>
        <button type="button" disabled={!cases.length} onClick={() => setShowDatasetJson((current) => !current)}><Icon name="edit" />{showDatasetJson ? copy.closeJson : copy.editJson}</button>
        <input ref={fileInputRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadCases(file); event.currentTarget.value = '' }} />
      </div>

      {showDatasetJson && <div className="debug-json-editor">
        <div><span>{copy.datasetJson}</span><button type="button" disabled={Boolean(datasetJsonError)} onClick={() => setDatasetJson(JSON.stringify(JSON.parse(datasetJson), null, 2))}>{copy.formatJson}</button></div>
        <textarea value={datasetJson} onChange={(event) => editDatasetJson(event.target.value)} spellCheck={false} aria-label={copy.datasetJson} />
        <small className={datasetJsonError ? 'is-error' : ''}>{datasetJsonError || copy.jsonValid}</small>
      </div>}

      <div className="debug-config-row">
        <label className="settings-field"><span>{copy.document}</span><CustomSelect compact value={documentId} options={readyDocuments.length ? readyDocuments.map((document) => ({ value: document.id, label: document.title })) : [{ value: '', label: copy.noDocuments }]} onChange={setDocumentId} ariaLabel={copy.document} /></label>
        <label className="settings-field"><span>{copy.pipeline}</span><CustomSelect compact value={pipeline} options={[{ value: 'advanced', label: 'Advanced RAG' }, { value: 'baseline', label: 'Baseline RAG' }]} onChange={(value) => setPipeline(value as 'baseline' | 'advanced')} ariaLabel={copy.pipeline} /></label>
        <button className="debug-run-button" type="button" disabled={isRunning || !documentId || !cases.length || !apiKeyConfigured || Boolean(datasetJsonError)} onClick={() => void runEvaluation()}>{isRunning ? <Icon name="stepActive" /> : <Icon name="arrow" />}{isRunning ? copy.running : copy.run}</button>
      </div>
      {!readyDocuments.length && <p className="debug-hint">{copy.noDocuments}</p>}
      {!apiKeyConfigured && <p className="debug-hint is-error">{copy.modelRequired}</p>}
      {error && <p className="debug-hint is-error">{error}</p>}

      <div className="debug-history">
        <span>{copy.history}</span>
        <CustomSelect compact value={selectedReport} options={reports.length ? reports.map((item) => ({ value: item.filename, label: item.filename, description: `${String(item.config.pipeline ?? '')} · ${Math.round((item.summary.pass_rate ?? 0) * 100)}%` })) : [{ value: '', label: copy.empty }]} onChange={setSelectedReport} ariaLabel={copy.history} />
        <button type="button" disabled={!selectedReport} onClick={() => void loadSelectedReport()}>{copy.load}</button>
      </div>

      {!report && <div className="debug-empty"><Icon name="reasoning" /><p>{copy.empty}</p></div>}

      {report && <div className="debug-results">
        <div className="debug-results-heading"><div><span>{copy.results}</span><strong>{report.filename ?? report.finished_at ?? 'Current run'}</strong></div><div>
          <button type="button" onClick={() => void analyzeCurrentReport()} disabled={isAnalyzing || !apiKeyConfigured}>{isAnalyzing ? copy.analyzing : copy.analyze}</button>
          <button type="button" onClick={() => setShowReportJson((current) => !current)}><Icon name="edit" />{showReportJson ? copy.closeJson : copy.editJson}</button>
          <button type="button" onClick={() => exportableReport && downloadFile('sciflow-evaluation.json', JSON.stringify(exportableReport, null, 2), 'application/json')}><Icon name="download" />{copy.exportJson}</button>
          <button type="button" onClick={() => exportableReport && downloadFile('sciflow-evaluation.md', reportToMarkdown(exportableReport, copy), 'text/markdown')}><Icon name="download" />{copy.exportMarkdown}</button>
        </div></div>
        {showReportJson && <div className="debug-json-editor">
          <div><span>{copy.reportJson}</span><button type="button" disabled={Boolean(reportJsonError)} onClick={() => setReportJson(JSON.stringify(JSON.parse(reportJson), null, 2))}>{copy.formatJson}</button></div>
          <textarea value={reportJson} onChange={(event) => editReportJson(event.target.value)} spellCheck={false} aria-label={copy.reportJson} />
          <small className={reportJsonError ? 'is-error' : ''}>{reportJsonError || copy.jsonValid}</small>
        </div>}
        <div className="debug-metrics">
          <div><span>{copy.passRate}</span><strong>{((report.summary.pass_rate ?? 0) * 100).toFixed(1)}%</strong></div>
          <div><span>{copy.hit}</span><strong>{((hitKey ? report.summary[hitKey] : 0) * 100).toFixed(1)}%</strong></div>
          <div><span>{copy.mrr}</span><strong>{(report.summary.mrr ?? 0).toFixed(3)}</strong></div>
          <div><span>{copy.duration}</span><strong>{(totalDurationMs / 1000).toFixed(1)}s</strong></div>
        </div>
        {analysis && <div className="debug-analysis"><span>AI ANALYSIS</span><MarkdownContent content={analysis} /></div>}
        <div className="debug-case-list"><span>{copy.failedCases}</span>{report.cases.map((item) => <div className={item.status === 'PASS' ? 'is-pass' : 'is-fail'} key={item.id}><i>{item.status}</i><span><strong>{item.id}</strong><small>{item.question}</small>{item.failures?.map((failure) => <em key={failure}>{failure}</em>)}</span><time>{Math.round(item.duration_ms)} ms</time></div>)}</div>
      </div>}
    </section>
  )
}
