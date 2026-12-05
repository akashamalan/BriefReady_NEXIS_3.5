// A client's answers for the designer: a small stack of what they tapped, and "View" for the full page.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Mark, Option } from '@/components/AnswerChoices'
import Wireframe from '@/components/Wireframe'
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

export function AnsweredCard({ item, index, total, business }) {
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
    </li>
  )
}

function AnswerView({ entry, onClose }) {
  const closeRef = useRef(null)

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
    // Capture, so Escape closes only this page and not the drawer under it.
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return createPortal(
    <div className="answer-view" role="dialog" aria-modal="true" aria-label="Client’s answers" data-lenis-prevent>
      <div className="answer-view-inner">
        <header className="answer-view-head">
          <div>
            <h2>{entry.business || 'Your client'}</h2>
            <p>Exactly what they chose and wrote.</p>
          </div>
          <button ref={closeRef} type="button" className="send-quiet" onClick={onClose}>Close</button>
        </header>
        <ol className="answer-list">
          {entry.answers.map((item, i) => (
            <AnsweredCard key={i} item={item} index={i} total={entry.answers.length} business={entry.business} />
          ))}
        </ol>
      </div>
    </div>,
    document.body,
  )
}

export default function AnswerStack({ entry }) {
  const [open, setOpen] = useState(false)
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
      {open && <AnswerView entry={entry} onClose={() => setOpen(false)} />}
    </div>
  )
}
