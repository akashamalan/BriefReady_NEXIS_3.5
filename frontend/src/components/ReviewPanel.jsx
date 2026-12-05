import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { EXAMPLE_REVIEW } from '@/lib/exampleReview'
import { useToast } from '@/lib/toast'
import { createAnswerLink } from '@/lib/answerLink'

const GROW_MS = 460
const SHRINK_MS = 340
const EASE = 'cubic-bezier(0.3, 0.8, 0.3, 1)'

function highlight(text, words) {
  if (!words.length) return text
  const escaped = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const parts = text.split(new RegExp(`(?<!\\w)(${escaped.join('|')})(?!\\w)`, 'gi'))
  return parts.map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))
}

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// Keyframes that make the full view start as the small card and grow into place.
// The content is clipped, never stretched, so it reads as one panel opening up.
function growFrames(card, full) {
  const from = card.getBoundingClientRect()
  const to = full.getBoundingClientRect()
  const right = Math.max(0, to.width - from.width)
  const bottom = Math.max(0, to.height - from.height)
  return [
    { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)`, clipPath: `inset(0 ${right}px ${bottom}px 0 round 24px)` },
    { transform: 'none', clipPath: 'inset(0 0 0 0 round 24px)' },
  ]
}

function draftMessage(questions) {
  const lines = questions.map((question, i) => `${i + 1}. ${question.text}`)
  return ['Hi! Before I start, a few quick questions so I build exactly what you need:', '', ...lines, '', 'Thanks!'].join('\n')
}

function Group({ tone, title, count, children }) {
  return (
    <section className={`review-group tone-${tone}`}>
      <header>
        <span className="group-dot" aria-hidden="true" />
        <h3>{title}</h3>
        <span className="group-count">{count}</span>
      </header>
      {children}
    </section>
  )
}

function ItemList({ items }) {
  return (
    <ul className="review-items">
      {items.map((item, i) => (
        <li key={`${i}-${item.decision}`}>
          <span>{item.point}</span>
          <q>{item.quote}</q>
        </li>
      ))}
    </ul>
  )
}

function WindowButton({ label, onClick, children, buttonRef }) {
  return (
    <button ref={buttonRef} type="button" className="window-button" aria-label={label} title={label} onClick={onClick}>
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  )
}

const EXPAND_ICON = <path d="M2 5.5V2h3.5M12 5.5V2H8.5M2 8.5V12h3.5M12 8.5V12H8.5" />
const SHRINK_ICON = <path d="M5.5 2v3.5H2M8.5 2v3.5H12M5.5 12V8.5H2M8.5 12V8.5H12" />

export default function ReviewPanel({ review, loading }) {
  const [minimised, setMinimised] = useState(false)
  const [full, setFull] = useState(null)
  const [showQuestions, setShowQuestions] = useState(false)
  const [link, setLink] = useState('')
  const cardRef = useRef(null)
  const fullRef = useRef(null)
  const closeRef = useRef(null)
  const drawerRef = useRef(null)
  const toast = useToast()

  const isExample = !review && !loading
  const { message, result } = review ?? EXAMPLE_REVIEW
  const confirmed = result.items.filter((item) => item.status === 'confirmed')
  const unclear = result.items.filter((item) => item.status === 'unclear')
  const draft = draftMessage(result.questions)

  function openFull(withQuestions = false) {
    setShowQuestions(withQuestions)
    setFull({ closing: false, toQuestions: withQuestions })
  }

  function closeFull() {
    if (!full || full.closing) return
    const panel = fullRef.current
    if (!panel || reducedMotion()) {
      setFull(null)
      return
    }
    setFull({ ...full, closing: true })
    const frames = growFrames(cardRef.current, panel).reverse()
    const animation = panel.animate(frames, { duration: SHRINK_MS, easing: EASE, fill: 'forwards' })
    animation.onfinish = () => setFull((current) => (current?.closing ? null : current))
  }

  useLayoutEffect(() => {
    if (!full || full.closing) return
    const panel = fullRef.current
    closeRef.current?.focus({ preventScroll: true })
    if (reducedMotion()) {
      if (full.toQuestions) drawerRef.current?.scrollIntoView({ block: 'start' })
      return
    }
    const animation = panel.animate(growFrames(cardRef.current, panel), { duration: GROW_MS, easing: EASE })
    if (full.toQuestions) {
      animation.onfinish = () => drawerRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    }
    // Only when the full view first opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(full)])

  useEffect(() => {
    if (!full) return
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') closeFull()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  })

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(draft)
      toast({ tone: 'success', title: 'Questions copied.', description: 'Paste them into your chat with the client.' })
    } catch {
      toast({ tone: 'error', title: 'Could not copy.', description: 'Select the text and copy it by hand.' })
    }
  }

  async function copyText(text, success) {
    try {
      await navigator.clipboard.writeText(text)
      toast({ tone: 'success', ...success })
    } catch {
      toast({ tone: 'error', title: 'Could not copy.', description: 'Select the text and copy it by hand.' })
    }
  }

  async function makeLink() {
    try {
      const made = link || (await createAnswerLink({ business: review?.business, questions: result.questions }))
      setLink(made)
      await copyText(made, {
        title: 'Link copied.',
        description: 'Send it to your client. Their answers come back as a message you can paste here.',
      })
    } catch {
      toast({ tone: 'error', title: 'Could not make the link.', description: 'Copy the questions as a message instead.' })
    }
  }

  function renderBody(inFull) {
    if (loading) {
      return (
        <div className="review-skeleton" aria-label="Reviewing the message">
          <span /><span /><span /><span /><span />
        </div>
      )
    }
    const questionsOpen = inFull && showQuestions
    return (
      <div className="review-body">
        {result.about && (
          <div className="review-about">
            <small>About this business · from Maps and their website</small>
            <p>{result.about}</p>
          </div>
        )}

        <div className="review-quote">
          <small>Client’s message</small>
          <p>“{highlight(message, result.vague_words.map((vague) => vague.word))}”</p>
        </div>

        <div className="review-columns">
          <div>
            <Group tone="confirmed" title="Confirmed" count={confirmed.length}>
              {confirmed.length ? <ItemList items={confirmed} /> : <p className="review-none">Nothing is confirmed yet.</p>}
            </Group>
            <Group tone="unclear" title="Unclear" count={unclear.length}>
              {unclear.length ? <ItemList items={unclear} /> : <p className="review-none">Nothing unclear.</p>}
            </Group>
            <Group tone="missing" title="Missing" count={result.missing.length}>
              <p className="review-missing">{result.missing.join(' · ') || 'Nothing missing.'}</p>
            </Group>
            {result.dropped_count > 0 && (
              <p className="review-none">{result.dropped_count} point left out because its quote was not in the message.</p>
            )}
          </div>

          {inFull && (
            <div className="review-extra">
              <section>
                <h3>Vague words</h3>
                {result.vague_words.length ? (
                  <ul className="review-list">
                    {result.vague_words.map((vague) => (
                      <li key={vague.word}><mark>{vague.word}</mark> {vague.question}</li>
                    ))}
                  </ul>
                ) : <p className="review-none">None found.</p>}
              </section>
              <section>
                <h3>Brief so far</h3>
                <ul className="review-list">
                  {result.brief.confirmed.map((line) => <li key={line}>{line}</li>)}
                </ul>
                <p className="review-none">To be confirmed: {result.brief.to_be_confirmed.join(', ') || 'nothing'}.</p>
              </section>
              <section>
                <h3>Deliverables</h3>
                <p className="review-missing">{result.deliverables.join(' · ') || 'None confirmed yet.'}</p>
              </section>
            </div>
          )}
        </div>

        <div ref={inFull ? drawerRef : null} className={`questions-drawer${questionsOpen ? ' is-open' : ''}`}>
          <button
            type="button"
            className="questions-toggle"
            aria-expanded={questionsOpen}
            onClick={() => (inFull ? setShowQuestions((open) => !open) : openFull(true))}
          >
            <span>{questionsOpen ? 'Hide questions' : `Write ${result.questions.length} questions to send`}</span>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              {inFull
                ? <path d="M3 4.5L6 7.5L9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                : <path d="M2 5V2h3M10 5V2H7M2 7v3h3M10 7v3H7" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />}
            </svg>
          </button>
          {inFull && (
            <div className="questions-content">
              <div>
                <ol className="question-list">
                  {result.questions.map((question, i) => (
                    <li key={`${i}-${question.gap}`} style={{ '--i': i }}>
                      <span className={`question-tag tag-${question.tag.replace(' ', '-').toLowerCase()}`}>{question.tag}</span>
                      <strong>{question.text}</strong>
                      <p>{question.reason}</p>
                    </li>
                  ))}
                </ol>
                {!isExample && (
                  <div className="question-actions">
                    <button type="button" className="copy-button" onClick={makeLink}>
                      {link ? 'Copy the link again' : 'Create a link for your client'}
                    </button>
                    <button type="button" className="copy-button is-quiet" onClick={copyDraft}>Copy as a message</button>
                  </div>
                )}
                {!isExample && link && (
                  <div className="answer-link">
                    <input readOnly value={link} aria-label="Link for your client" onFocus={(event) => event.target.select()} />
                    <a href={link} target="_blank" rel="noreferrer">Preview</a>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {isExample && <p className="review-foot">An example only. Your review uses your client’s actual words.</p>}
      </div>
    )
  }

  const title = isExample ? 'Example review' : loading ? 'Reviewing…' : 'Your review'

  return (
    <>
      <section
        ref={cardRef}
        className={`card review-panel${minimised ? ' is-min' : ''}${full ? ' is-lifted' : ''}${loading ? ' is-loading' : ''}`}
        aria-labelledby="review-title"
        aria-busy={loading}
      >
        <header className="review-head">
          <h2 id="review-title" className="card-title">{title}</h2>
          {isExample && <span className="review-badge">Illustrative</span>}
          <div className="window-controls">
            <WindowButton label={minimised ? 'Expand' : 'Minimise'} onClick={() => setMinimised((min) => !min)}>
              {minimised ? <path d="M3 5.5L7 9.5L11 5.5" /> : <path d="M3 7h8" />}
            </WindowButton>
            <WindowButton label="Full view" onClick={() => openFull()}>{EXPAND_ICON}</WindowButton>
          </div>
        </header>

        <div className={`review-fold${minimised ? ' is-open' : ''}`} aria-hidden={!minimised}>
          <div>
            <p className="review-summary">
              <span className="tone-confirmed">{confirmed.length} confirmed</span>
              <span className="tone-unclear">{unclear.length} unclear</span>
              <span className="tone-missing">{result.missing.length} missing</span>
            </p>
          </div>
        </div>

        <div className={`review-fold${minimised ? '' : ' is-open'}`} inert={minimised}>
          <div>{renderBody(false)}</div>
        </div>
      </section>

      {full && (
        <>
          <div className={`review-backdrop${full.closing ? ' is-closing' : ''}`} onClick={closeFull} aria-hidden="true" />
          <section ref={fullRef} className="card review-panel is-max" role="dialog" aria-modal="true" aria-label={title}>
            <header className="review-head">
              <h2 className="card-title">{title}</h2>
              {isExample && <span className="review-badge">Illustrative</span>}
              <div className="window-controls">
                <WindowButton buttonRef={closeRef} label="Exit full view" onClick={closeFull}>{SHRINK_ICON}</WindowButton>
              </div>
            </header>
            {renderBody(true)}
          </section>
        </>
      )}
    </>
  )
}
