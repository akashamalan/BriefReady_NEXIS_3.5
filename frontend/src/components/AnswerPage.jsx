import { useEffect, useRef, useState } from 'react'
import wordmark from '@/assets/briefready-wordmark.svg'
import { AnsweredCard } from '@/components/AnswerStack'
import Background from '@/components/Background'
import { Mark, Option } from '@/components/AnswerChoices'
import { sketchFor } from '@/lib/sketches'
import { answerPairs, answersMessage, linkKey, readAnswerLink } from '@/lib/answerLink'
import { sendAnswers } from '@/lib/api'

const isDone = (answer) => Boolean(answer.skipped || answer.picked.length || answer.note.trim())

// What this device remembers for a link: the answers so far, and what was last sent.
function remembered(count) {
  try {
    const saved = JSON.parse(localStorage.getItem(`briefready-answer-${linkKey()}`))
    if (saved?.answers?.length === count) return saved
  } catch {
    // Storage is blocked or damaged: start fresh.
  }
  return null
}

function remember(value) {
  try {
    localStorage.setItem(`briefready-answer-${linkKey()}`, JSON.stringify(value))
  } catch {
    // The page still works; it just will not remember.
  }
}

function QuestionCard({ index, total, question, answer, business, missing, onChange }) {
  const picked = answer.picked ?? []
  const [noteOpen, setNoteOpen] = useState(Boolean(answer.note))
  const sketches = question.options.map((option, i) => sketchFor(question, option, i))
  const visual = sketches.filter(Boolean).length >= 2
  const answered = picked.length > 0 || Boolean(answer.note?.trim())
  const rule = !question.options.length ? 'Write your answer' : question.multi ? 'Pick all that apply' : 'Pick one only'
  const suggestion = question.options[question.suggested]

  function toggle(option) {
    if (question.multi) {
      onChange({ ...answer, skipped: false, picked: picked.includes(option) ? picked.filter((item) => item !== option) : [...picked, option] })
    } else {
      onChange({ ...answer, skipped: false, picked: picked[0] === option ? [] : [option] })
    }
  }

  return (
    <li id={`card-${index}`} className={`card answer-card${answered ? ' is-answered' : ''}${missing ? ' is-missing' : ''}`} style={{ '--i': index }}>
      <div className="answer-top">
        <span className="answer-count">
          {String(index + 1).padStart(2, '0')}
          <small>/{String(total).padStart(2, '0')}</small>
        </span>
        {answered && <span className="answer-done"><Mark /> Answered</span>}
        {answer.skipped && <span className="answer-help">Skipped</span>}
      </div>
      {question.source === 'example' && <p className="example-tag">From the example you gave{question.example ? ` · ${question.example}` : ''}</p>}
      <h2 id={`q-${index}`}>{question.text}</h2>
      <p className="answer-help">
        <b className="answer-rule">{rule}</b>
        {visual && ' The drawings are rough ideas, not the final design.'}
      </p>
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
          onChange={(event) => onChange({ ...answer, skipped: false, note: event.target.value })}
          placeholder="Write it in your own words…"
          aria-label={`Your own answer to question ${index + 1}`}
        />
      ) : (
        <button type="button" className="answer-add-note" onClick={() => setNoteOpen(true)}>Add a note in your own words</button>
      )}
      <button
        type="button"
        className="answer-skip"
        aria-pressed={Boolean(answer.skipped)}
        onClick={() => onChange(answer.skipped ? { ...answer, skipped: false } : { picked: [], note: '', skipped: true })}
      >
        {answer.skipped ? 'Undo skip' : 'Skip this question'}
      </button>
      {missing && <p className="answer-error is-left" role="alert">Pick an option, write a note, or press Skip.</p>}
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
  const sendingNow = useRef(false)
  const [sheet, setSheet] = useState(false)
  const [sent, setSent] = useState(null)
  const [checked, setChecked] = useState(false)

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
        const saved = remembered(data.questions.length)
        setAnswers(saved?.answers ?? data.questions.map(() => ({ picked: [], note: '' })))
        if (saved?.sent) {
          setSent(saved.sent)
          setSending('sent')
        }
        setState({ status: 'ready', ...data })
      })
      .catch(() => setState({ status: 'broken' }))
  }, [])

  useEffect(() => {
    if (answers.length) remember({ answers, sent })
  }, [answers, sent])

  if (state.status === 'loading') return <Shell />

  if (state.status === 'broken') {
    return (
      <Shell>
        <header className="answer-head">
          <img className="answer-wordmark" src={wordmark} width="438" height="56" alt="BriefReady" />
          <h1>This link does not open</h1>
          <p>It may be cut off or older than 30 days. Check your internet and reload, or ask for a new link.</p>
        </header>
      </Shell>
    )
  }

  const { business, questions, inbox } = state
  const done = answers.filter(isDone).length
  const allDone = done === questions.length
  const left = questions.length - done
  const message = answersMessage(business, questions, answers)
  const minutes = Math.max(1, Math.round(questions.length / 4))

  function trySend() {
    if (allDone) {
      setSheet(true)
      return
    }
    setChecked(true)
    const first = answers.findIndex((answer) => !isDone(answer))
    document.getElementById(`card-${first}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  async function send() {
    // The ref stops a double tap sending the answers twice before the page redraws.
    if (!allDone || sending === 'sending' || sendingNow.current) return
    sendingNow.current = true
    setSending('sending')
    try {
      const pairs = answerPairs(questions, answers)
      await sendAnswers(inbox, business, pairs)
      setSent(pairs)
      setSheet(false)
      setSending('sent')
    } catch {
      setSending('failed')
    } finally {
      sendingNow.current = false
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
          <h1>Finished. Thank you!</h1>
          <p>Your answers are with your web designer. You can close this page.</p>
          <button
            type="button"
            className="answer-secondary"
            onClick={() => {
              setSent(null)
              setSending('idle')
            }}
          >
            Change my answers
          </button>
        </section>
        {sent && (
          <>
            <h2 className="answer-sent-title">What you sent</h2>
            <ol className="answer-list is-sent">
              {sent.map((item, i) => <AnsweredCard key={i} item={item} index={i} total={sent.length} business={business} forClient />)}
            </ol>
          </>
        )}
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
          <li>Nothing is sent until you press Send</li>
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
            missing={checked && !isDone(answers[i])}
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
          <span>{allDone ? 'All done. Thank you!' : `${done} of ${questions.length} done`}</span>
          <span className="answer-bar"><span style={{ width: `${(done / questions.length) * 100}%` }} /></span>
        </div>
        <button type="button" className="answer-primary" onClick={trySend}>
          {allDone ? 'Send my answers' : `${left} ${left === 1 ? 'question' : 'questions'} left: show me`}
          {allDone && (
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
            <p>Your answers are ready.</p>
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
