import { useEffect, useState } from 'react'
import wordmark from '@/assets/briefready-wordmark.svg'
import Background from '@/components/Background'
import Wireframe from '@/components/Wireframe'
import { sketchFor } from '@/lib/sketches'
import { answerPairs, answersMessage, readAnswerLink } from '@/lib/answerLink'
import { sendAnswers } from '@/lib/api'

function Mark({ box }) {
  return (
    <span className={`answer-mark${box ? ' is-box' : ''}`} aria-hidden="true">
      <svg width="10" height="10" viewBox="0 0 10 10">
        <path d="M2 5.2L4.2 7.4L8 3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

function Option({ picture, selected, multi, suggested, sketch, business, onClick, children }) {
  const role = multi ? 'checkbox' : 'radio'
  if (!picture) {
    return (
      <button type="button" role={role} aria-checked={selected} className={`answer-chip${selected ? ' is-picked' : ''}`} onClick={onClick}>
        <Mark box={multi} />
        <span>{children}</span>
        {suggested && <small className="answer-tip">Suggested</small>}
      </button>
    )
  }
  return (
    <button type="button" role={role} aria-checked={selected} className={`answer-picture${selected ? ' is-picked' : ''}`} onClick={onClick}>
      {sketch ? (
        <Wireframe blocks={sketch.blocks} look={sketch.look} name={business} />
      ) : (
        <span className="answer-picture-blank" aria-hidden="true">
          {/not sure|example/i.test(children) ? 'We will show you examples' : 'Tell us in a note'}
        </span>
      )}
      <span className="answer-picture-label">
        <Mark box={multi} />
        <span>{children}</span>
      </span>
      {suggested && <small className="answer-tip is-over">Suggested</small>}
    </button>
  )
}

function QuestionCard({ index, total, question, answer, business, onChange }) {
  const picked = answer.picked ?? []
  const [noteOpen, setNoteOpen] = useState(Boolean(answer.note))
  const sketches = question.options.map((option, i) => sketchFor(question, option, i))
  const visual = sketches.filter(Boolean).length >= 2
  const answered = picked.length > 0 || Boolean(answer.note?.trim())
  const suggestion = question.options[question.suggested]

  function toggle(option) {
    if (question.multi) {
      onChange({ ...answer, picked: picked.includes(option) ? picked.filter((item) => item !== option) : [...picked, option] })
    } else {
      onChange({ ...answer, picked: picked[0] === option ? [] : [option] })
    }
  }

  return (
    <li className={`card answer-card${answered ? ' is-answered' : ''}`} style={{ '--i': index }}>
      <div className="answer-top">
        <span className="answer-count">
          {String(index + 1).padStart(2, '0')}
          <small>/{String(total).padStart(2, '0')}</small>
        </span>
        {answered && <span className="answer-done"><Mark /> Answered</span>}
      </div>
      <h2 id={`q-${index}`}>{question.text}</h2>
      {(question.multi || visual) && (
        <p className="answer-help">
          {question.multi ? 'Pick all that fit.' : 'Pick the one closest to what you want.'}
          {visual && ' The drawings are rough ideas, not the final design.'}
        </p>
      )}
      {question.options.length > 0 && (
        <div className={visual ? 'answer-pictures' : 'answer-options'} role={question.multi ? 'group' : 'radiogroup'} aria-labelledby={`q-${index}`}>
          {question.options.map((option, i) => (
            <Option
              key={option}
              picture={visual}
              sketch={sketches[i]}
              multi={question.multi}
              selected={picked.includes(option)}
              suggested={i === question.suggested}
              business={business}
              onClick={() => toggle(option)}
            >
              {option}
            </Option>
          ))}
        </div>
      )}
      {suggestion && question.why && (
        <p className="answer-why">
          <b>Why “{suggestion}”?</b> {question.why}
        </p>
      )}
      {noteOpen || !question.options.length ? (
        <textarea
          className="answer-note"
          rows={2}
          maxLength={500}
          value={answer.note ?? ''}
          onChange={(event) => onChange({ ...answer, note: event.target.value })}
          placeholder="Write it in your own words…"
          aria-label={`Your own answer to question ${index + 1}`}
        />
      ) : (
        <button type="button" className="answer-add-note" onClick={() => setNoteOpen(true)}>Add a note in your own words</button>
      )}
    </li>
  )
}

function Shell({ children }) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return (
    <>
      <Background color1="#3D4FCF" color2="#B8D3FA" speed={still ? 0 : 0.6} />
      <main className="answer-page">{children}</main>
    </>
  )
}

export default function AnswerPage() {
  const [state, setState] = useState({ status: 'loading' })
  const [answers, setAnswers] = useState([])
  const [copied, setCopied] = useState('')
  const [sending, setSending] = useState('idle')
  const [sheet, setSheet] = useState(false)

  useEffect(() => {
    if (!sheet) return undefined
    const onKey = (event) => event.key === 'Escape' && setSheet(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [sheet])

  useEffect(() => {
    readAnswerLink()
      .then((data) => {
        document.title = data.business ? `Questions for ${data.business}` : 'A few questions about your website'
        setAnswers(data.questions.map(() => ({ picked: [], note: '' })))
        setState({ status: 'ready', ...data })
      })
      .catch(() => setState({ status: 'broken' }))
  }, [])

  if (state.status === 'loading') return <Shell />

  if (state.status === 'broken') {
    return (
      <Shell>
        <header className="answer-head">
          <img className="answer-wordmark" src={wordmark} width="438" height="56" alt="BriefReady" />
          <h1>This link is not complete</h1>
          <p>Part of it may have been cut off. Ask the person who sent it to send it again.</p>
        </header>
      </Shell>
    )
  }

  const { business, questions, inbox } = state
  const done = answers.filter((answer) => answer.picked.length || answer.note.trim()).length
  const allDone = done === questions.length
  const message = answersMessage(business, questions, answers)
  const minutes = Math.max(1, Math.round(questions.length / 4))

  async function send() {
    if (!done || sending === 'sending') return
    setSending('sending')
    try {
      await sendAnswers(inbox, business, answerPairs(questions, answers))
      setSheet(false)
      setSending('sent')
    } catch {
      setSending('failed')
    }
  }

  const mail = `mailto:?subject=${encodeURIComponent(business ? `Answers for ${business}` : 'My answers')}&body=${encodeURIComponent(message)}`
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(message)}`

  if (sending === 'sent') {
    return (
      <Shell>
        <section className="card answer-thanks">
          <span className="answer-thanks-mark" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 26 26"><path d="M7 13.5l4 4L19.5 9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          <h1>Sent. Thank you!</h1>
          <p>Your answers are with your web designer now. They will be in touch soon.</p>
          <button type="button" className="answer-secondary" onClick={() => setSending('idle')}>Change my answers</button>
        </section>
      </Shell>
    )
  }

  async function copy(text, what) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(what)
      setTimeout(() => setCopied(''), 2400)
    } catch {
      setCopied('')
    }
  }

  return (
    <Shell>
      <header className="answer-head">
        <img className="answer-wordmark" src={wordmark} width="438" height="56" alt="BriefReady" />
        <p className="answer-for">{business ? `For ${business}` : 'For your new website'}</p>
        <h1>A few quick questions before your website is built</h1>
        <p>Tap what fits. There are no wrong answers, and “Not sure” is fine.</p>
        <ul className="answer-facts">
          <li>{questions.length} questions</li>
          <li>About {minutes} {minutes === 1 ? 'minute' : 'minutes'}</li>
          <li>Nothing is saved until you send it</li>
        </ul>
      </header>

      <ol className="answer-list">
        {questions.map((question, i) => (
          <QuestionCard
            key={i}
            index={i}
            total={questions.length}
            question={question}
            business={business}
            answer={answers[i]}
            onChange={(next) => setAnswers((current) => current.map((answer, j) => (j === i ? next : answer)))}
          />
        ))}
      </ol>

      <p className="answer-share">
        Want someone else to answer?
        <button type="button" onClick={() => copy(location.href, 'link')}>{copied === 'link' ? 'Link copied' : 'Copy this page’s link'}</button>
      </p>

      <div className={`answer-send${allDone ? ' is-done' : ''}`}>
        <div className="answer-progress" aria-live="polite">
          <span>{allDone ? 'All done. Thank you!' : `${done} of ${questions.length} answered`}</span>
          <span className="answer-bar"><span style={{ width: `${(done / questions.length) * 100}%` }} /></span>
        </div>
        <button type="button" className="answer-primary" onClick={() => setSheet(true)} disabled={!done}>
          {done ? 'Send my answers' : 'Answer a question to send'}
          {done > 0 && (
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
          )}
        </button>
      </div>

      {sheet && (
        <div className="send-sheet-layer">
          <div className="send-sheet-backdrop" onClick={() => setSheet(false)} />
          <section className="send-sheet" role="dialog" aria-modal="true" aria-labelledby="send-sheet-title">
            <span className="send-sheet-grip" aria-hidden="true" />
            <h2 id="send-sheet-title">How do you want to send them?</h2>
            <p>{done === questions.length ? 'All' : `${done} of ${questions.length}`} answers are ready.</p>
            <div className="send-options">
              {inbox && (
                <button type="button" className="send-option is-direct" onClick={send} disabled={sending === 'sending'}>
                  <span className="send-icon is-direct" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24"><path d="M21 3L10 14M21 3l-7 18-4-7-7-4 18-7Z" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                  <span>
                    <strong>{sending === 'sending' ? 'Sending…' : 'Send to your designer'}</strong>
                    <small>Arrives straight away. Nothing else to do.</small>
                  </span>
                </button>
              )}
              <a className="send-option" href={whatsapp} target="_blank" rel="noreferrer">
                <span className="send-icon is-whatsapp" aria-hidden="true">
                  <svg width="22" height="22" viewBox="0 0 24 24">
                    <path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4a.5.5 0 0 0 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.7 11.7 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.4-.3Z" />
                  </svg>
                </span>
                <span>
                  <strong>WhatsApp</strong>
                  <small>Opens WhatsApp with your answers typed in.</small>
                </span>
              </a>
              <a className="send-option" href={mail}>
                <span className="send-icon is-mail" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24"><rect x="2.5" y="4.5" width="19" height="15" rx="3" fill="none" stroke="currentColor" strokeWidth="1.9" /><path d="M3.5 6.5l8.5 6.5 8.5-6.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </span>
                <span>
                  <strong>Email</strong>
                  <small>Opens your email app with your answers.</small>
                </span>
              </a>
              <button type="button" className="send-option" onClick={() => copy(message, 'answers')}>
                <span className="send-icon is-copy" aria-hidden="true">
                  <svg width="19" height="19" viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="3" fill="none" stroke="currentColor" strokeWidth="1.9" /><path d="M16 5.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /></svg>
                </span>
                <span>
                  <strong>{copied === 'answers' ? 'Copied' : 'Copy'}</strong>
                  <small>Paste them anywhere you like.</small>
                </span>
              </button>
            </div>
            {sending === 'failed' && <p className="answer-error" role="alert">Could not send. Check your internet, or pick WhatsApp or Email.</p>}
            <button type="button" className="send-sheet-close" onClick={() => setSheet(false)}>Not yet, keep answering</button>
          </section>
        </div>
      )}
    </Shell>
  )
}
