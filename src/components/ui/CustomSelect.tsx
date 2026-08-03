import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'

export type SelectOption = { value: string; label: string; description?: string }

type CustomSelectProps = {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  ariaLabel: string
  compact?: boolean
  menuHeading?: string
}

export function CustomSelect({ value, options, onChange, ariaLabel, compact = false, menuHeading }: CustomSelectProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const activeOption = options.find((option) => option.value === value) ?? options[0]

  useEffect(() => {
    if (!open) return
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsidePress)
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress)
  }, [open])

  const moveSelection = (direction: 1 | -1) => {
    const currentIndex = Math.max(0, options.findIndex((option) => option.value === value))
    const nextIndex = (currentIndex + direction + options.length) % options.length
    onChange(options[nextIndex].value)
  }

  return (
    <div className={`custom-select ${compact ? 'is-compact' : ''} ${open ? 'is-open' : ''}`} ref={rootRef}>
      <button
        type="button"
        className="custom-select-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            moveSelection(event.key === 'ArrowDown' ? 1 : -1)
            setOpen(true)
          } else if (event.key === 'Escape') setOpen(false)
        }}
      >
        <span><strong>{activeOption.label}</strong>{activeOption.description && <small>{activeOption.description}</small>}</span>
        <Icon name="chevron" />
      </button>
      {open && (
        <div className="custom-select-menu" role="listbox" aria-label={ariaLabel}>
          {menuHeading && <span className="custom-select-menu-heading">{menuHeading}</span>}
          {options.map((option) => {
            const selected = option.value === value
            return (
              <button type="button" role="option" aria-selected={selected} className={selected ? 'is-selected' : ''} key={option.value} onClick={() => { onChange(option.value); setOpen(false) }}>
                <span><strong>{option.label}</strong>{option.description && <small>{option.description}</small>}</span>
                {selected && <Icon name="check" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
