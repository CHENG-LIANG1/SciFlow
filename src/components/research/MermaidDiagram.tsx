import { useEffect, useId, useState } from 'react'

export function MermaidDiagram({ chart }: { chart: string }) {
  const reactId = useId()
  const [svg, setSvg] = useState('')
  const [error, setError] = useState(false)
  const [appTheme, setAppTheme] = useState(() => document.documentElement.dataset.theme ?? 'vue')

  useEffect(() => {
    const observer = new MutationObserver(() => setAppTheme(document.documentElement.dataset.theme ?? 'vue'))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let cancelled = false
    const renderDiagram = async () => {
      try {
        const { default: mermaid } = await import('mermaid')
        const rootStyle = getComputedStyle(document.documentElement)
        const token = (name: string) => rootStyle.getPropertyValue(name).trim()
        const themeColors = {
          background: token('--paper'),
          primary: token('--surface-selected'),
          text: token('--ink'),
          border: token('--accent'),
          secondary: token('--surface-muted'),
          line: token('--muted'),
        }
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'base',
          themeVariables: {
            background: themeColors.background, primaryColor: themeColors.primary, primaryTextColor: themeColors.text,
            primaryBorderColor: themeColors.border, secondaryColor: themeColors.secondary, tertiaryColor: themeColors.background,
            lineColor: themeColors.line, textColor: themeColors.text, fontFamily: 'JetBrains Mono Variable, PingFang SC, monospace',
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
