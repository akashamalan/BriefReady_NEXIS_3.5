import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import AnswerStack from '@/components/AnswerStack'
import { deleteSaved, readInbox, readSaved } from '@/lib/api'
import { inboxId, privateLink } from '@/lib/inbox'
import { newSaved, SAVED_CHANGE, seenSaved } from '@/lib/savedNotice'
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

function Review({ review, onDelete }) {
  const [open, setOpen] = useState(false)
  const { copy, label } = useCopy()
  return (
    <li className="inbox-item">
      <span className="inbox-dot" aria-hidden="true" />
      <div>
        <strong>{review.business || review.message.slice(0, 40) || 'Review'}</strong>
        <p>{review.questions.length} questions</p>
        <div className="inbox-actions">
          <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open}>{open ? 'Hide' : 'Show'}</button>
          <button type="button" onClick={() => copy(review.brief, 'brief')}>{label('brief', 'Copy brief')}</button>
          <button type="button" onClick={() => onDelete(review.id)}>Delete</button>
        </div>
        {open && <pre className="saved-brief">{review.brief}</pre>}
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
      .then(setAnswers)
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
                        <AnswerStack entry={entry} />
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
                  {reviews.map((review) => <Review key={review.id} review={review} onDelete={remove} />)}
                </ul>
              )}
            </aside>
          </div>,
          document.body,
        )}
    </>
  )
}
