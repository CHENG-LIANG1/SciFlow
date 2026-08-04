import { useEffect, useId, useState } from 'react'

export function MermaidDiagram({ chart }: { chart: string }) {
  const reactId = useId()
  const [svg, setSvg] = useState('')
  const [error, setError] = useState(false)
  const [appTheme, setAppTheme] = useState(() => document.documentElement.dataset.theme ?? 'codex')

  useEffect(() => {
    const observer = new MutationObserver(() => setAppTheme(document.documentElement.dataset.theme ?? 'codex'))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let cancelled = false
    const renderDiagram = async () => {
      try {
        const { default: mermaid } = await import('mermaid')
        const themeColors = appTheme === 'github'
          ? { background: '#0d1117', primary: '#1b3049', text: '#e6edf3', border: '#58a6ff', secondary: '#21262d', line: '#8b949e' }
          : appTheme === 'vue'
            ? { background: '#0f1715', primary: '#203b31', text: '#e7f0ec', border: '#42b883', secondary: '#1e2b27', line: '#93a59e' }
            : appTheme === 'vercel'
              ? { background: '#050505', primary: '#292929', text: '#ededed', border: '#ededed', secondary: '#171717', line: '#a1a1aa' }
              : { background: '#171615', primary: '#3a2d27', text: '#f1f1f1', border: '#f97316', secondary: '#292624', line: '#a4a4a4' }
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'base',
          themeVariables: {
            background: themeColors.background, primaryColor: themeColors.primary, primaryTextColor: themeColors.text,
            primaryBorderColor: themeColors.border, secondaryColor: themeColors.secondary, tertiaryColor: themeColors.background,
            lineColor: themeColors.line, textColor: themeColors.text, fontFamily: 'Source Sans 3, PingFang SC, sans-serif',
          },
          flowchart: { htmlLabels: false, curve: 'basis', padding: 16 },
        })
        const { svg: renderedSvg } = await mermaid.render(`sciflow-map-${reactId.replace(/:/g, '')}`, chart)
        if (!cancelled) { setSvg(renderedSvg); setError(false) }
      } catch {
        if (!cancelled) setError(true)
      }
    }
    void renderDiagram()
    return () => { cancelled = true }
  }, [appTheme, chart, reactId])

  if (error) return <details className="mermaid-error"><summary>关系图暂时无法渲染，查看原始内容</summary><code>{chart}</code></details>
  return <div className="mermaid-diagram" role="img" aria-label="跨文档观点关系图">{svg ? <div dangerouslySetInnerHTML={{ __html: svg }} /> : <span className="mermaid-loading">正在绘制观点关系图…</span>}</div>
}
