import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import AnswerStack from '@/components/AnswerStack'
import { deleteSaved, readInbox, readSaved, saveReview } from '@/lib/api'
import { inboxId, removedIds, privateLink } from '@/lib/inbox'
import { forgetSaved, keepOnlySaved, newSaved, SAVED_CHANGE, seenSaved } from '@/lib/savedNotice'
import { holdPageScroll } from '@/lib/smoothScroll'

function useCopy() {
  const [copied, setCopied] = useState('')
  async function copy(text, what) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(what)
    } catch {
      setCopied(`failed-${what}`)
    }
    setTimeout(() => setCopied(''), 2000)
  }
  const label = (what, text) => (copied === what ? 'Copied' : copied === `failed-${what}` ? 'Could not copy' : text)
  return { copy, label }
}

function EditReview({ review, onDone, onCancel }) {
  const [business, setBusiness] = useState(review.business)
  const [brief, setBrief] = useState(review.brief)
  const [questions, setQuestions] = useState(review.questions.join('\n'))
  const [status, setStatus] = useState('')

  async function save(event) {
    event.preventDefault()
    if (status === 'saving') return
    setStatus('saving')
    try {
      await saveReview({
        inbox: inboxId(),
        id: review.id,
        business: business.trim(),
        message: review.message,
        brief,
        questions: questions.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 20),
      })
      onDone()
    } catch {
      setStatus('failed')
    }
  }

  return (
    <form className="saved-edit" onSubmit={save}>
      <label>
        Name
        <input value={business} maxLength={120} onChange={(event) => setBusiness(event.target.value)} />
      </label>
      <label>
        Brief
        <textarea rows={10} maxLength={20000} value={brief} onChange={(event) => setBrief(event.target.value)} />
      </label>
      <label>
        Questions, one on each line (up to 20)
        <textarea rows={8} value={questions} onChange={(event) => setQuestions(event.target.value)} />
      </label>
      {status === 'failed' && <p className="answer-error" role="alert">Could not save. Check your internet and try again.</p>}
      <div className="inbox-actions">
        <button type="submit" disabled={status === 'saving'}>{status === 'saving' ? 'Saving…' : 'Save changes'}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

function Review({ review, onDelete, onChanged }) {
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState(false)
  const { copy, label } = useCopy()
  return (
    <li className="inbox-item">
      <span className="inbox-dot" aria-hidden="true" />
      <div>
        <strong>{review.business || review.message.slice(0, 40) || 'Review'}</strong>
        <p>{review.questions.length} questions</p>
        {editing ? (
          <EditReview
            review={review}
            onCancel={() => setEditing(false)}
            onDone={() => {
              setEditing(false)
              onChanged()
            }}
          />
        ) : (
        <div className="inbox-actions">
          <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open}>{open ? 'Hide' : 'Show'}</button>
          <button type="button" onClick={() => copy(review.brief, 'brief')}>{label('brief', 'Copy brief')}</button>
          <button type="button" onClick={() => setEditing(true)}>Edit</button>
          <button type="button" onClick={() => onDelete(review.id)}>Delete</button>
        </div>
        )}
        {open && !editing && <pre className="saved-brief">{review.brief}</pre>}
      </div>
      <time>{new Date(review.updated * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</time>
    </li>
  )
}

export default function Saved() {
  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [fresh, setFresh] = useState(newSaved)
  const [reviews, setReviews] = useState(null)
  const [answers, setAnswers] = useState([])
  const [failed, setFailed] = useState(false)
  const closeRef = useRef(null)
  const { copy, label } = useCopy()

  const load = useCallback(() => {
    readSaved(inboxId())
      .then((list) => {
        setReviews(list)
        setFailed(false)
      })
      .catch(() => setFailed(true))
    readInbox(inboxId())
      .then((list) => {
        // Answers removed in the Inbox stay hidden here too.
        const removed = new Set(removedIds())
        setAnswers(list.filter((entry) => !removed.has(entry.id)))
      })
      .catch(() => setFailed(true))
  }, [])

  useEffect(() => {
    const sync = () => setFresh(newSaved())
    window.addEventListener(SAVED_CHANGE, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(SAVED_CHANGE, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  // On page load, drop "new" marks for reviews that were deleted, for example from another device.
  useEffect(() => {
    if (!newSaved()) return
    readSaved(inboxId())
      .then((list) => keepOnlySaved(list.map((review) => review.id)))
      .catch(() => {})
  }, [])

  function show() {
    setOpen(true)
    seenSaved()
    load()
  }

  function close() {
    setClosing(true)
    setTimeout(() => {
      setOpen(false)
      setClosing(false)
    }, 280)
  }

  useEffect(() => {
    if (!open) return undefined
    holdPageScroll(true)
    closeRef.current?.focus({ preventScroll: true })
    const onKey = (event) => event.key === 'Escape' && close()
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      holdPageScroll(false)
    }
  }, [open])

  async function remove(id) {
    if (!window.confirm('Delete this saved review? This cannot be undone.')) return
    try {
      await deleteSaved(inboxId(), id)
      forgetSaved(id)
      load()
    } catch {
      setFailed(true)
    }
  }

  return (
    <>
      <button
        type="button"
        className={`inbox-bell${fresh ? ' has-new' : ''}`}
        onClick={() => (open ? close() : show())}
        aria-label={fresh ? `Saved reviews, ${fresh} new` : 'Saved reviews'}
        title="Saved reviews"
        aria-expanded={open}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
        {fresh > 0 && <span className="inbox-count">{fresh > 9 ? '9+' : fresh}</span>}
      </button>
      {open &&
        createPortal(
          <div className={`inbox-layer${closing ? ' is-closing' : ''}`}>
            <div className="inbox-backdrop" onClick={close} />
            <aside className="inbox-drawer" role="dialog" aria-modal="true" aria-label="Saved">
              <header className="inbox-head">
                <div>
                  <h2>Saved</h2>
                  <p>Client choices and your reviews. Kept for 30 days.</p>
                </div>
                <button ref={closeRef} type="button" className="inbox-close" onClick={close} aria-label="Close saved">
                  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
                </button>
              </header>
              <div className="private-link">
                <button type="button" className="send-quiet" onClick={() => copy(privateLink(), 'link')}>{label('link', 'Copy link for another device')}</button>
                <small>Anyone who has that link can read your reviews and answers.</small>
              </div>
              {failed && <p className="maps-message is-error" role="alert">Could not reach the server. Close this and try again.</p>}
              {!reviews && !failed && <p className="maps-message">Loading…</p>}
              {answers.length > 0 && (
                <>
                  <h3 className="saved-heading">What your clients chose</h3>
                  <ul className="inbox-list">
                    {answers.map((entry) => (
                      <li key={entry.id} className="saved-answer">
                        <strong>{entry.business || 'Your client'}</strong>
                        <AnswerStack entry={entry} editable />
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {reviews?.length > 0 && <h3 className="saved-heading">Your reviews</h3>}
              {reviews?.length === 0 && (
                <div className="inbox-empty">
                  <strong>No saved reviews yet</strong>
                  <p>Run a review and it is saved here on its own.</p>
                </div>
              )}
              {reviews?.length > 0 && (
                <ul className="inbox-list">
                  {reviews.map((review) => <Review key={review.id} review={review} onDelete={remove} onChanged={load} />)}
                </ul>
              )}
            </aside>
          </div>,
          document.body,
        )}
    </>
  )
}
