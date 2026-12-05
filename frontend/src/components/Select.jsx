import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

export default function Select({ label, value, options, placeholder, onChange, auto = false }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const rootRef = useRef(null)
  const buttonRef = useRef(null)
  const listRef = useRef(null)
  const [highlight, setHighlight] = useState(null)

  useEffect(() => {
    if (!open) return
    const closeOnOutsideClick = (event) => {
      if (!rootRef.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [open])

  useLayoutEffect(() => {
    if (!open) return
    const item = listRef.current?.querySelectorAll('[role="option"]')[active]
    if (!item) return
    item.scrollIntoView({ block: 'nearest' })
    setHighlight({ top: item.offsetTop, height: item.offsetHeight })
  }, [open, active])

  function openList() {
    setActive(Math.max(0, options.indexOf(value)))
    setOpen(true)
  }

  function choose(option) {
    onChange(option)
    setOpen(false)
    buttonRef.current.focus()
  }

  function handleKeyDown(event) {
    const last = options.length - 1
    const moves = {
      ArrowDown: () => (open ? setActive((i) => Math.min(last, i + 1)) : openList()),
      ArrowUp: () => (open ? setActive((i) => Math.max(0, i - 1)) : openList()),
      Home: () => open && setActive(0),
      End: () => open && setActive(last),
      Enter: () => (open ? choose(options[active]) : openList()),
      ' ': () => (open ? choose(options[active]) : openList()),
      Escape: () => setOpen(false),
      Tab: () => setOpen(false),
    }
    if (moves[event.key]) {
      if (event.key !== 'Tab') event.preventDefault()
      moves[event.key]()
      return
    }
    if (event.key.length === 1) {
      const letter = event.key.toLowerCase()
      const match = options.findIndex((option) => option.toLowerCase().startsWith(letter))
      if (match >= 0) {
        if (!open) openList()
        setActive(match)
      }
    }
  }

  return (
    <div className="field" ref={rootRef}>
      <span className="field-label" id={`${id}-label`}>
        {label}
        {auto && value && <small className="field-auto">From Maps</small>}
      </span>
      <button
        ref={buttonRef}
        type="button"
        className={`select-button${open ? ' is-open' : ''}${auto && value ? ' is-auto' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        aria-controls={`${id}-list`}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={handleKeyDown}
      >
        <span id={`${id}-value`} className={value ? '' : 'is-placeholder'}>{value || placeholder}</span>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3 4.5L6 7.5L9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <ul className="select-list" role="listbox" id={`${id}-list`} aria-labelledby={`${id}-label`} ref={listRef}>
          {highlight && (
            <li className="select-highlight" role="presentation" aria-hidden="true" style={{ transform: `translateY(${highlight.top}px)`, height: highlight.height }} />
          )}
          {options.map((option, i) => (
            <li
              key={option}
              id={`${id}-${i}`}
              role="option"
              aria-selected={option === value}
              className={i === active ? 'is-active' : undefined}
              onPointerEnter={() => setActive(i)}
              onClick={() => choose(option)}
            >
              <span>{option}</span>
              {option === value && (
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                  <path d="M3 7.5L6 10.5L11.5 4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
