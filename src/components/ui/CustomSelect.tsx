import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'

export type SelectOption = { value: string; label: string; description?: string }

type CustomSelectProps = {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  ariaLabel: string
  compact?: boolean
  menuHeading?: string
  inlineMenu?: boolean
}

export function CustomSelect({ value, options, onChange, ariaLabel, compact = false, menuHeading, inlineMenu = false }: CustomSelectProps) {
  const [open, setOpen] = useState(false)
  const [portalStyle, setPortalStyle] = useState<CSSProperties>({})
  const rootRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const activeOption = options.find((option) => option.value === value) ?? options[0]

  useEffect(() => {
    if (!open) return
    const closeOnOutsidePress = (event: PointerEvent) => {
      const target = event.target as Node
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsidePress)
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress)
  }, [open])

  useLayoutEffect(() => {
    if (!open || inlineMenu || !rootRef.current) return
    const updatePlacement = () => {
      const rect = rootRef.current!.getBoundingClientRect()
      const boundary = rootRef.current!.closest<HTMLElement>('.settings-modal, .modal, .citation-composer, .document-manager, .favorites-drawer, .pdf-preview-shell')?.getBoundingClientRect()
      const viewportTop = Math.max(12, boundary ? boundary.top + 12 : 12)
      const viewportBottom = Math.min(window.innerHeight - 12, boundary ? boundary.bottom - 12 : window.innerHeight - 12)
      const spaceBelow = Math.max(0, viewportBottom - rect.bottom - 6)
      const spaceAbove = Math.max(0, rect.top - viewportTop - 6)
      const desiredHeight = Math.min(326, options.length * 44 + (menuHeading ? 38 : 10))
      const openAbove = spaceBelow < desiredHeight && spaceAbove > spaceBelow
      const availableHeight = openAbove ? spaceAbove : spaceBelow
      const maxHeight = Math.max(112, Math.min(326, availableHeight))
      setPortalStyle({
        position: 'fixed',
        left: rect.left,
        top: openAbove ? 'auto' : rect.bottom + 6,
        bottom: openAbove ? window.innerHeight - rect.top + 6 : 'auto',
        width: rect.width,
        maxHeight,
        transformOrigin: openAbove ? 'bottom center' : 'top center',
      })
    }
    updatePlacement()
    window.addEventListener('resize', updatePlacement)
    window.addEventListener('scroll', updatePlacement, true)
    return () => {
      window.removeEventListener('resize', updatePlacement)
      window.removeEventListener('scroll', updatePlacement, true)
    }
  }, [inlineMenu, menuHeading, open, options.length])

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
      {open && (inlineMenu ? (
        <div className="custom-select-menu" ref={menuRef} role="listbox" aria-label={ariaLabel}>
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
      ) : createPortal(
        <div className="custom-select-menu is-portal" ref={menuRef} role="listbox" aria-label={ariaLabel} style={portalStyle}>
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
        </div>,
        document.body,
      ))}
    </div>
  )
}
