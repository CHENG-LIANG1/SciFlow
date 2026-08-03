import { useEffect, useId, useState } from 'react'

export function MermaidDiagram({ chart }: { chart: string }) {
  const reactId = useId()
  const [svg, setSvg] = useState('')
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    const renderDiagram = async () => {
      try {
        const { default: mermaid } = await import('mermaid')
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'base',
          themeVariables: {
            background: '#fffdf9', primaryColor: '#f2e7e0', primaryTextColor: '#3d3530',
            primaryBorderColor: '#c97b5f', secondaryColor: '#eee9e3', tertiaryColor: '#f8f5f0',
            lineColor: '#8d766c', fontFamily: 'Source Sans 3, PingFang SC, sans-serif',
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
  }, [chart, reactId])

  if (error) return <details className="mermaid-error"><summary>关系图暂时无法渲染，查看原始内容</summary><code>{chart}</code></details>
  return <div className="mermaid-diagram" role="img" aria-label="跨文档观点关系图">{svg ? <div dangerouslySetInnerHTML={{ __html: svg }} /> : <span className="mermaid-loading">正在绘制观点关系图…</span>}</div>
}
