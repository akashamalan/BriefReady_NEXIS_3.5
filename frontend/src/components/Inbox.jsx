import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { privateLink, useInbox } from '@/lib/inbox'
import { holdPageScroll } from '@/lib/smoothScroll'

function timeAgo(time) {
  const minutes = Math.round((Date.now() - time) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

function BellIcon({ off = false }) {
  return (
    <svg className={`bell-icon${off ? ' is-off' : ''}`} width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <g className="bell-body">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <path className="bell-clapper" d="M10.3 21a1.94 1.94 0 0 0 3.4 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <path className="bell-slash" d="M3 3l18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function answersText(item) {
  const lines = [item.business ? `Answers from ${item.business}:` : 'Answers from your client:', '']
  item.answers.forEach((pair, i) => lines.push(`${i + 1}. ${pair.question}`, `   ${pair.answer || 'Not answered'}`, ''))
  return lines.join('\n').trim()
}

function PrivateLink() {
  const [state, setState] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(privateLink())
      setState('Copied')
    } catch {
      setState('Could not copy')
    }
    setTimeout(() => setState(''), 2000)
  }
  return (
    <div className="private-link">
      <div className="send-actions">
        <a className="send-primary" href={privateLink()} target="_blank" rel="noreferrer">Open saved reviews</a>
        <button type="button" className="send-quiet" onClick={copy}>{state || 'Copy private link'}</button>
      </div>
      <small>The link opens your reviews and answers on any device. Anyone who has it can read them.</small>
    </div>
  )
}

function Item({ item, onRemove }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  if (item.kind === 'link') {
    return (
      <li className={`inbox-item is-link${item.read ? '' : ' is-new'}`}>
        <span className="inbox-dot" aria-hidden="true" />
        <div>
          <strong>Link sent{item.business ? ` for ${item.business}` : ''}</strong>
          <p>{item.count} questions · waiting for answers</p>
          <div className="inbox-actions">
            <button type="button" onClick={() => copy(item.link)}>{copied ? 'Copied' : 'Copy link again'}</button>
            <button type="button" onClick={() => onRemove(item.id)}>Remove</button>
          </div>
        </div>
        <time>{timeAgo(item.time)}</time>
      </li>
    )
  }

  const answered = item.answers.filter((pair) => pair.answer).length
  return (
    <li className={`inbox-item is-answers${item.read ? '' : ' is-new'}`}>
      <span className="inbox-dot" aria-hidden="true" />
      <div>
        <strong>{item.business || 'Your client'} answered</strong>
        <p>{answered} of {item.answers.length} questions answered</p>
        <div className="inbox-actions">
          <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open}>{open ? 'Hide answers' : 'Show answers'}</button>
          <button type="button" onClick={() => copy(answersText(item))}>{copied ? 'Copied' : 'Copy answers'}</button>
          <button type="button" onClick={() => onRemove(item.id)}>Remove</button>
        </div>
        {open && (
          <ol className="inbox-answers">
            {item.answers.map((pair, i) => (
              <li key={i}>
                <span>{pair.question}</span>
                <b className={pair.answer ? '' : 'is-empty'}>{pair.answer || 'Not answered'}</b>
              </li>
            ))}
          </ol>
        )}
      </div>
      <time>{timeAgo(item.time)}</time>
    </li>
  )
}

export default function Inbox() {
  const { items, unread, notify, setNotify, markAllRead, remove } = useInbox()
  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [ring, setRing] = useState(0)
  const lastUnread = useRef(unread)
  const closeRef = useRef(null)

  useEffect(() => {
    if (unread > lastUnread.current) setRing((value) => value + 1)
    lastUnread.current = unread
  }, [unread])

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  function close() {
    setClosing(true)
    markAllRead()
    setTimeout(() => {
      setOpen(false)
      setClosing(false)
    }, 280)
  }

  return (
    <>
      <button
        type="button"
        className={`inbox-bell${unread ? ' has-new' : ''}`}
        onClick={() => (open ? close() : setOpen(true))}
        aria-label={unread ? `Inbox, ${unread} new` : 'Inbox'}
        aria-expanded={open}
      >
        <span key={ring} className={ring ? 'is-ringing' : ''}><BellIcon /></span>
        {unread > 0 && <span className="inbox-count">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open &&
        createPortal(
          <div className={`inbox-layer${closing ? ' is-closing' : ''}`}>
            <div className="inbox-backdrop" onClick={close} />
            <aside className="inbox-drawer" role="dialog" aria-modal="true" aria-label="Inbox">
              <header className="inbox-head">
                <div>
                  <h2>Inbox</h2>
                  <p>Answers from your clients land here. No sign-in needed.</p>
                </div>
                <button ref={closeRef} type="button" className="inbox-close" onClick={close} aria-label="Close inbox">
                  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
                </button>
              </header>
              <PrivateLink />
              <label className="notify-row">
                <span>
                  Pop-up when a client answers
                  <small>{notify ? 'On for this browser' : 'Works even when this tab is in the background'}</small>
                </span>
                <input type="checkbox" role="switch" className="notify-switch" checked={notify} onChange={(event) => setNotify(event.target.checked)} />
              </label>
              {items.length ? (
                <ul className="inbox-list">
                  {items.map((item) => (
                    <Item key={item.id} item={item} onRemove={remove} />
                  ))}
                </ul>
              ) : (
                <div className="inbox-empty">
                  <strong>Nothing here yet</strong>
                  <p>Make a client link from a review. When your client presses Send, their answers show up here.</p>
                </div>
              )}
            </aside>
          </div>,
          document.body,
        )}
    </>
  )
}
