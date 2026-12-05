import { useEffect, useState } from 'react'
import wordmark from '@/assets/briefready-wordmark.svg'
import { answersMessage, readAnswerLink } from '@/lib/answerLink'

function OptionChip({ selected, multi, onClick, children }) {
  return (
    <button type="button" role={multi ? 'checkbox' : 'radio'} aria-checked={selected} className={`answer-chip${selected ? ' is-picked' : ''}`} onClick={onClick}>
      <span className={`answer-mark${multi ? ' is-box' : ''}`} aria-hidden="true">
        {selected && (
          <svg width="10" height="10" viewBox="0 0 10 10">
            <path d="M2 5.2L4.2 7.4L8 3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      {children}
    </button>
  )
}

function QuestionCard({ index, question, answer, onChange }) {
  const picked = answer.picked ?? []
  const [noteOpen, setNoteOpen] = useState(Boolean(answer.note))

  function toggle(option) {
    if (question.multi) {
      onChange({ ...answer, picked: picked.includes(option) ? picked.filter((item) => item !== option) : [...picked, option] })
    } else {
      onChange({ ...answer, picked: picked[0] === option ? [] : [option] })
    }
  }

  const answered = picked.length > 0 || Boolean(answer.note?.trim())

  return (
    <li className={`answer-card${answered ? ' is-answered' : ''}`}>
      <p className="answer-number">Question {index + 1}</p>
      <h2 id={`q-${index}`}>{question.text}</h2>
      {question.multi && <p className="answer-help">Pick all that fit.</p>}
      {question.options.length > 0 && (
        <div className="answer-options" role={question.multi ? 'group' : 'radiogroup'} aria-labelledby={`q-${index}`}>
          {question.options.map((option) => (
            <OptionChip key={option} multi={question.multi} selected={picked.includes(option)} onClick={() => toggle(option)}>
              {option}
            </OptionChip>
          ))}
        </div>
      )}
      {noteOpen || !question.options.length ? (
        <textarea
          className="answer-note"
          rows={2}
          maxLength={500}
          value={answer.note ?? ''}
          onChange={(event) => onChange({ ...answer, note: event.target.value })}
          placeholder="Write your answer in your own words…"
          aria-label={`Your own answer to question ${index + 1}`}
        />
      ) : (
        <button type="button" className="answer-add-note" onClick={() => setNoteOpen(true)}>+ Add something in your own words</button>
      )}
    </li>
  )
}

export default function AnswerPage() {
  const [state, setState] = useState({ status: 'loading' })
  const [answers, setAnswers] = useState([])
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    readAnswerLink()
      .then((data) => {
        document.title = data.business ? `Questions for ${data.business}` : 'A few questions about your website'
        setAnswers(data.questions.map(() => ({ picked: [], note: '' })))
        setState({ status: 'ready', ...data })
      })
      .catch(() => setState({ status: 'broken' }))
  }, [])

  if (state.status === 'loading') return <main className="answer-page" aria-busy="true" />

  if (state.status === 'broken') {
    return (
      <main className="answer-page">
        <div className="answer-intro">
          <img className="answer-logo" src={wordmark} width="146" height="19" alt="BriefReady" />
          <h1>This link is not complete.</h1>
          <p>Part of it may have been cut off. Ask the person who sent it to send it again.</p>
        </div>
      </main>
    )
  }

  const { business, questions } = state
  const done = answers.filter((answer) => answer.picked.length || answer.note.trim()).length
  const message = answersMessage(business, questions, answers)

  async function copyAnswers() {
    try {
      await navigator.clipboard.writeText(message)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <main className="answer-page">
      <div className="answer-intro">
        <img className="answer-logo" src={wordmark} width="146" height="19" alt="BriefReady" />
        <h1>{business ? `A few quick questions about the ${business} website` : 'A few quick questions about your website'}</h1>
        <p>Tap the answers that fit. There are no wrong answers, and “Not sure” is fine. It takes about two minutes.</p>
      </div>

      <ol className="answer-list">
        {questions.map((question, i) => (
          <QuestionCard
            key={i}
            index={i}
            question={question}
            answer={answers[i]}
            onChange={(next) => setAnswers((current) => current.map((answer, j) => (j === i ? next : answer)))}
          />
        ))}
      </ol>

      <div className="answer-send">
        <div className="answer-progress" aria-live="polite">
          <span>{done} of {questions.length} answered</span>
          <span className="answer-bar"><span style={{ width: `${(done / questions.length) * 100}%` }} /></span>
        </div>
        <div className="answer-buttons">
          <a className="answer-primary" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
            Send on WhatsApp
          </a>
          <button type="button" className="answer-secondary" onClick={copyAnswers}>
            {copied ? 'Copied. Paste it in your chat.' : 'Copy my answers'}
          </button>
        </div>
        <p className="answer-privacy">Your answers stay on this phone until you send them. Nothing is saved on any website.</p>
      </div>
    </main>
  )
}
