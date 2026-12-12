// A client's answers for the designer: a small stack of what they tapped, and "View" for the full page.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Mark, Option } from '@/components/AnswerChoices'
import Mockup, { GenerateButton, MockupPreview } from '@/components/Mockup'
import Wireframe from '@/components/Wireframe'
import { readInbox, saveNotes } from '@/lib/api'
import { inboxId } from '@/lib/inbox'
import { useMockup, useSavedMockup } from '@/lib/mockup'
import { sketchFor } from '@/lib/sketches'
import { pickedDesign } from '@/lib/designs'

function drawings(item) {
  const question = { gap: item.gap, options: item.options ?? [], looks: item.looks ?? [], designs: item.designs ?? [], sketches: item.sketches ?? [] }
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
          {thumbs.slice(0, 3).map((sketch, i) => <Wireframe key={i} blocks={sketch.blocks} look={sketch.look} design={sketch.design} name={entry.business} />)}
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

export function AnsweredCard({ item, index, total, business, forClient = false, children }) {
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
      {item.source === 'example' && <p className="example-tag">From the example {forClient ? 'you' : 'they'} gave{item.example ? ` · ${item.example}` : ''}</p>}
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

// A yes/no question as the trait it confirms: "That site has X. Do you want both?" becomes "That site has X".
function asTrait(question) {
  const meaning = question.match(/^Is this what you mean by ([^:]+):\s*(.+?)\?$/i)
  if (meaning) return `"${meaning[1].trim()}" means: ${meaning[2].trim()}`
  return question.replace(/\s*(Do|Would|Should|Is|Are|Want)\b[^.?]*\?$/i, '').replace(/[.?]$/, '').trim() || question
}

// What the client said about the website they pointed at. A trait counts only once they say yes.
function ExampleAnswers({ entry }) {
  const [copied, setCopied] = useState(false)
  const asked = entry.answers.filter((item) => item.source === 'example')
  if (!asked.length) return null
  const isYesNo = (item) => (item.options ?? []).includes('Yes')
  const said = (word) => asked.filter((item) => isYesNo(item) && (item.picked ?? []).includes(word))
  const yes = said('Yes')
  const no = said('No')
  const open = asked.filter((item) => isYesNo(item) && !yes.includes(item) && !no.includes(item))
  const kind = asked.find((item) => !isYesNo(item) && (item.picked ?? []).length)
  const sites = [...new Set(asked.map((item) => item.example).filter(Boolean))]

  async function copy() {
    const lines = [`Style from the client's example (${sites.join(', ')}), confirmed by the client:`, ...yes.map((item) => `- ${asTrait(item.question)}`)]
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section className="example-answers">
      <header>
        <strong>From the example they gave</strong>
        <small>{sites.join(', ')}{kind ? ` · ${kind.picked[0]}` : ''}</small>
      </header>
      <p>Only what they said yes to goes into the brief.</p>
      {yes.length > 0 && (
        <ul className="is-yes">{yes.map((item) => <li key={item.question}><b>Yes</b>{item.question}</li>)}</ul>
      )}
      {no.length > 0 && (
        <ul className="is-no">{no.map((item) => <li key={item.question}><b>No</b>{item.question}</li>)}</ul>
      )}
      {open.length > 0 && (
        <ul className="is-open">{open.map((item) => <li key={item.question}><b>{(item.picked ?? [])[0] || 'No answer'}</b>{item.question}</li>)}</ul>
      )}
      {yes.length > 0 && <button type="button" className="send-quiet" onClick={copy}>{copied ? 'Copied' : 'Copy the confirmed traits for the brief'}</button>}
    </section>
  )
}

function AnswerView({ entry, editable, onClose, start = 'answers' }) {
  const closeRef = useRef(null)
  const [mode, setMode] = useState(start)
  const mockup = useMockup(entry)
  const { notes, status, change, save } = useNotes(entry, editable)
  const close = useCallback(() => {
    save()
    onClose()
  }, [save, onClose])

  function showMockup() {
    setMode('mockup')
    mockup.generate()
  }

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
    // Opened from the card's button: make one straight away unless this browser already has it.
    if (start === 'mockup' && !mockup.plan) mockup.generate()
    // Only on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    // Capture, so Escape closes only this pop-up and not the drawer under it.
    const onKey = (event) => {
      // The project document sits on top and closes first.
      if (event.key !== 'Escape' || document.querySelector('.pdoc-layer')) return
      event.stopPropagation()
      close()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [close])

  const wide = mode === 'mockup'
  return createPortal(
    <div className="answer-view" role="dialog" aria-modal="true" aria-label="Client’s answers" data-lenis-prevent onClick={(event) => event.target === event.currentTarget && close()}>
      <div className={`answer-view-inner${wide ? ' is-wide' : ''}`}>
        <header className="answer-view-head">
          <div>
            {wide && (
              <button type="button" className="answer-back" onClick={() => setMode('answers')}>
                <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                Back to the answers
              </button>
            )}
            <h2>{entry.business || (wide && mockup.plan?.brand) || 'Your client'}</h2>
            <p>{wide ? (pickedDesign(entry.answers) ? 'The website they described, in the look they picked, for you to build from.' : 'The website they described, as a grey layout for you to build from.') : 'Exactly what they chose and wrote.'}</p>
            <p role="status">{status}</p>
          </div>
          <div className="answer-view-actions">
            <GenerateButton
              busy={mockup.status === 'loading' || mockup.status === 'checked'}
              label={wide ? (mockup.plan ? 'Generate again' : 'Generate mockup') : mockup.plan ? 'View mockup' : 'Generate mockup'}
              onClick={wide || !mockup.plan ? showMockup : () => setMode('mockup')}
            />
            <button ref={closeRef} type="button" className="answer-close" onClick={close} aria-label="Close">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            </button>
          </div>
        </header>
        {wide ? (
          <Mockup entry={entry} plan={mockup.plan} status={mockup.status} error={mockup.error} onRetry={mockup.generate} />
        ) : (
          <>
          <ExampleAnswers entry={entry} />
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
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}

export default function AnswerStack({ entry, editable = false }) {
  const [open, setOpen] = useState('')
  const hide = useCallback(() => setOpen(''), [])
  const answered = entry.answers.filter((item) => item.answer).length
  const saved = useSavedMockup(entry)
  return (
    <div className="answer-stack">
      <button type="button" className="stack-cards" onClick={() => setOpen('answers')}>
        <span className="stack-top">
          <Preview entry={entry} />
          <span className="stack-open">
            {answered} of {entry.answers.length} answered
            <b>View all</b>
          </span>
        </span>
      </button>
      {saved ? <MockupPreview entry={entry} plan={saved} onOpen={() => setOpen('mockup')} /> : <GenerateButton small onClick={() => setOpen('mockup')} />}
      {open && <AnswerView entry={entry} editable={editable} onClose={hide} start={open} />}
    </div>
  )
}
