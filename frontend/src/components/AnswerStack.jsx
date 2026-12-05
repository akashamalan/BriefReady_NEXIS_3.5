// A client's answers for the designer: a small stack of what they tapped, and "View" for the full page.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Mark, Option } from '@/components/AnswerChoices'
import Wireframe from '@/components/Wireframe'
import { readInbox, saveNotes } from '@/lib/api'
import { inboxId } from '@/lib/inbox'
import { sketchFor } from '@/lib/sketches'

function drawings(item) {
  const question = { gap: item.gap, options: item.options ?? [], looks: item.looks ?? [], sketches: item.sketches ?? [] }
  const sketches = question.options.map((option, i) => sketchFor(question, option, i))
  return { sketches, visual: sketches.filter(Boolean).length >= 2 }
}

// Answers sent before the choices were stored only have the text.
function written(item) {
  return item.options?.length || item.note ? item.note : item.answer
}

function Preview({ entry }) {
  const thumbs = []
  const words = []
  entry.answers.forEach((item) => {
    const { sketches, visual } = drawings(item)
    const picked = item.picked ?? []
    picked.forEach((option) => {
      const sketch = visual && sketches[item.options.indexOf(option)]
      if (sketch) thumbs.push(sketch)
      else words.push(option)
    })
    if (!picked.length && item.answer) words.push(item.answer)
  })
  return (
    <>
      {thumbs.length > 0 && (
        <span className="stack-thumbs" aria-hidden="true">
          {thumbs.slice(0, 3).map((sketch, i) => <Wireframe key={i} blocks={sketch.blocks} look={sketch.look} name={entry.business} />)}
        </span>
      )}
      {words.length > 0 && (
        <span className="stack-chips">
          {words.slice(0, 3).map((word, i) => <span key={i}>{word}</span>)}
        </span>
      )}
    </>
  )
}

export function AnsweredCard({ item, index, total, business, children }) {
  const { sketches, visual } = drawings(item)
  const options = item.options ?? []
  const picked = item.picked ?? []
  const text = written(item)
  const answered = Boolean(item.answer)
  return (
    <li className={`card answer-card${answered ? ' is-answered' : ''}`} style={{ '--i': index }}>
      <div className="answer-top">
        <span className="answer-count">
          {String(index + 1).padStart(2, '0')}
          <small>/{String(total).padStart(2, '0')}</small>
        </span>
        {answered ? <span className="answer-done"><Mark /> Answered</span> : <span className="answer-help">Not answered</span>}
      </div>
      <h2>{item.question}</h2>
      {options.length > 0 && (
        <div className={visual ? 'answer-pictures' : 'answer-options'} role={item.multi ? 'group' : 'radiogroup'} aria-label={item.question}>
          {options.map((option, i) => (
            <Option
              key={option}
              readOnly
              picture={visual}
              sketch={sketches[i]}
              multi={item.multi}
              selected={picked.includes(option)}
              suggested={i === item.suggested}
              business={business}
            >
              {option}
            </Option>
          ))}
        </div>
      )}
      {text && (
        <p className="answer-written">
          <small>Client wrote</small>
          {text}
        </p>
      )}
      {children}
    </li>
  )
}

// The designer's own notes, one per question. The client's answers are never changed.
function useNotes(entry, editable) {
  const [notes, setNotes] = useState(() => entry.answers.map((_, i) => entry.notes?.[i] ?? ''))
  const [status, setStatus] = useState('')
  const changed = useRef(false)
  const latest = useRef(notes)

  // The inbox keeps an older copy in this browser, so ask the server for the newest notes.
  useEffect(() => {
    if (!editable) return
    readInbox(inboxId())
      .then((entries) => {
        const found = entries.find((each) => each.id === entry.id)
        if (!found || changed.current) return
        latest.current = entry.answers.map((_, i) => found.notes?.[i] ?? '')
        setNotes(latest.current)
      })
      .catch(() => {})
  }, [entry, editable])

  const change = (index, value) => {
    changed.current = true
    latest.current = latest.current.map((note, i) => (i === index ? value : note))
    setNotes(latest.current)
    setStatus('')
  }

  const save = useCallback(() => {
    if (!changed.current) return
    changed.current = false
    setStatus('Saving…')
    saveNotes(inboxId(), entry.id, latest.current)
      .then(() => setStatus('Notes saved'))
      .catch(() => {
        changed.current = true
        setStatus('Could not save your notes. Check your internet.')
      })
  }, [entry.id])

  // Also save a moment after typing stops, in case the box never loses focus.
  useEffect(() => {
    const timer = setTimeout(save, 1200)
    return () => clearTimeout(timer)
  }, [notes, save])

  return { notes, status, change, save }
}

function AnswerView({ entry, editable, onClose }) {
  const closeRef = useRef(null)
  const { notes, status, change, save } = useNotes(entry, editable)
  const close = useCallback(() => {
    save()
    onClose()
  }, [save, onClose])

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    // Capture, so Escape closes only this page and not the drawer under it.
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [close])

  return createPortal(
    <div className="answer-view" role="dialog" aria-modal="true" aria-label="Client’s answers" data-lenis-prevent>
      <div className="answer-view-inner">
        <header className="answer-view-head">
          <div>
            <h2>{entry.business || 'Your client'}</h2>
            <p>Exactly what they chose and wrote.</p>
            <p role="status">{status}</p>
          </div>
          <button ref={closeRef} type="button" className="send-quiet" onClick={close}>Close</button>
        </header>
        <ol className="answer-list">
          {entry.answers.map((item, i) => (
            <AnsweredCard key={i} item={item} index={i} total={entry.answers.length} business={entry.business}>
              {editable ? (
                <label className="own-note">
                  Your note
                  <textarea rows={2} maxLength={500} value={notes[i]} placeholder="Only you see this" onChange={(event) => change(i, event.target.value)} onBlur={save} />
                </label>
              ) : (
                notes[i] && (
                  <p className="own-note">
                    Your note
                    <span>{notes[i]}</span>
                  </p>
                )
              )}
            </AnsweredCard>
          ))}
        </ol>
      </div>
    </div>,
    document.body,
  )
}

export default function AnswerStack({ entry, editable = false }) {
  const [open, setOpen] = useState(false)
  const hide = useCallback(() => setOpen(false), [])
  const answered = entry.answers.filter((item) => item.answer).length
  return (
    <div className="answer-stack">
      <button type="button" className="stack-cards" onClick={() => setOpen(true)}>
        <span className="stack-top">
          <Preview entry={entry} />
          <span className="stack-open">
            {answered} of {entry.answers.length} answered
            <b>View all</b>
          </span>
        </span>
      </button>
      {open && <AnswerView entry={entry} editable={editable} onClose={hide} />}
    </div>
  )
}
