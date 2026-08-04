import { useState } from 'react'
import type { ReasoningStep } from '../../types'
import { Icon } from '../ui/Icon'

type ReasoningTraceProps = { steps: ReasoningStep[]; live?: boolean; progress?: number; durationMs?: number }

export function ReasoningTrace({ steps, live = false, progress = 100, durationMs }: ReasoningTraceProps) {
  const [expanded, setExpanded] = useState(live)
  if (steps.length === 0) return null
  const durationLabel = durationMs ? `${Math.max(0.1, durationMs / 1000).toFixed(1)} 秒` : null

  return (
    <details className={`reasoning-trace ${live ? 'is-live' : ''}`} open={expanded} onToggle={(event) => setExpanded(event.currentTarget.open)}>
      <summary>
        <span className="reasoning-summary-icon"><Icon name="reasoning" /></span>
        <span><strong>{live ? '正在思考' : '思考过程'}</strong><small>{live ? steps[steps.length - 1].label : `${steps.length} 个处理步骤`}</small></span>
        <em>{live ? `${progress}%` : durationLabel}</em>
        <Icon name="chevron" />
      </summary>
      <div className="reasoning-body">
        <ol>{steps.map((step, index) => {
          const active = live && index === steps.length - 1
          return <li className={active ? 'is-active' : 'is-done'} key={step.stage}><i>{active ? <Icon name="stepActive" /> : <Icon name="stepDone" />}</i><div><strong>{step.label}</strong><p>{step.detail}</p></div></li>
        })}</ol>
        <p className="reasoning-note">这里展示可核验的处理轨迹，不包含模型私有思维链。</p>
      </div>
    </details>
  )
}
