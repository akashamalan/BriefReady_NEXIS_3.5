import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import BriefEditor, { EditLine, RemoveButton } from '@/components/BriefEditor'
import { briefText, downloadText, startBrief } from '@/lib/brief'
import { EXAMPLE_REVIEW } from '@/lib/exampleReview'
import { useToast } from '@/lib/toast'
import { createAnswerLink } from '@/lib/answerLink'
import { businessKind } from '@/lib/sketches'
import { addInboxItem, dropId, inboxId } from '@/lib/inbox'
import { saveReview } from '@/lib/api'
import { keepDraft, readDraft } from '@/lib/draft'
import { myVote, vote as rate } from '@/lib/ratings'
import { noteSaved } from '@/lib/savedNotice'
import { holdPageScroll, startBoxScroll } from '@/lib/smoothScroll'

const GROW_MS = 460
const SHRINK_MS = 340
const EASE = 'cubic-bezier(0.3, 0.8, 0.3, 1)'

// The client's own words, marked like the key on the start screen: a solid line under what they
// said plainly, a wavy line under what could mean many things.
function markQuote(text, result) {
  const tones = new Map()
  for (const item of result.items) {
    const quote = item.quote?.trim().toLowerCase()
    if (quote && quote.length > 2 && (item.status === 'unclear' || !tones.has(quote))) tones.set(quote, item.status === 'unclear' ? 'unclear' : 'confirmed')
  }
  for (const vague of result.vague_words) tones.set(vague.word.toLowerCase(), 'unclear')
  if (!tones.size) return text
  const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = (words) => new RegExp(`(?<!\\w)(${[...words].sort((a, b) => b.length - a.length).map(escape).join('|')})(?!\\w)`, 'gi')
  const vague = result.vague_words.map((item) => item.word.toLowerCase())
  // A vague word inside a clear quote keeps its circle, for example "modern" in "modern website".
  const circleVague = (part) => {
    if (!vague.length) return part
    return part.split(pattern(vague)).map((piece, i) => (i % 2 ? <mark key={i} className="quote-unclear">{piece}</mark> : piece))
  }
  const parts = text.split(pattern(tones.keys()))
  return parts.map((part, i) => {
    if (i % 2 === 0) return part
    const tone = tones.get(part.toLowerCase())
    return <mark key={i} className={`quote-${tone}`}>{tone === 'confirmed' ? circleVague(part) : part}</mark>
  })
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

function shareMessage(link, count) {
  const questions = count === 1 ? '1 quick question' : `${count} quick questions`
  return [
    `Hi! Before I start building your website, I have ${questions} for you.`,
    '',
    'The link below opens a short page. Just tap your answers, for example which pages you need and what style you like. You can skip any you are not sure about. No sign-up is needed, and your answers come straight back to me.',
    '',
    `Tap here to answer: ${link}`,
    '',
    'Thank you!',
  ].join('\n')
}

function RateQuestion({ question, label }) {
  const [mine, setMine] = useState(() => myVote(question.key))
  const [failed, setFailed] = useState(false)
  const choose = async (value) => {
    setFailed(false)
    try {
      setMine(await rate({ key: question.key, label, text: question.text, value }))
    } catch {
      setFailed(true)
    }
  }
  return (
    <p className="question-rate">
      Was this question useful?
      <button type="button" aria-pressed={mine === 1} onClick={() => choose(1)}>Useful</button>
      <button type="button" aria-pressed={mine === -1} onClick={() => choose(-1)}>Not useful</button>
      {failed && <span role="alert"> Could not save. Try again.</span>}
    </p>
  )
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

function InsightList({ title, items, tone }) {
  if (!items?.length) return null
  return (
    <div className={`insight-list tone-${tone}`}>
      <h4>{title}</h4>
      <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </div>
  )
}

const INTRO_STEPS = [
  ['Paste the message', 'Type it, paste it, or add screenshots of the chat.'],
  ['Add the business', 'Optional. Find it on Google Maps so the review knows who they are.'],
  ['Press Review', 'See what is clear, what is vague and what is missing.'],
  ['Send the questions', 'Your client gets a link with simple choices and drawings.'],
]

function ReviewIntro() {
  return (
    <aside className="card review-panel review-intro" aria-label="How the review works">
      <p className="intro-kicker">Your review shows up here</p>
      <h2>Know what to ask before you start building</h2>
      <ol className="intro-steps">
        {INTRO_STEPS.map(([title, text], i) => (
          <li key={title} style={{ '--i': i }}>
            <span aria-hidden="true">{i + 1}</span>
            <div>
              <strong>{title}</strong>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <figure className="intro-note" aria-label="An example of how the review marks a message">
        <blockquote>
          “Hi! We need a site with our <mark className="pen-clear">menu</mark> and online <mark className="pen-clear">orders</mark>.
          Make it <mark className="pen-vague">modern</mark> please.”
        </blockquote>
        <figcaption>
          <dl className="note-key">
            <div><dt className="is-clear">Clear</dt><dd>menu, orders</dd></div>
            <div><dt className="is-unclear">Unclear</dt><dd>modern</dd></div>
            <div><dt className="is-missing">Missing</dt><dd>deadline, budget</dd></div>
          </dl>
        </figcaption>
      </figure>
    </aside>
  )
}

function BusinessInsight({ insight, full }) {
  return (
    <section className={`insight${full ? ' is-full' : ''}`} aria-label="About this business">
      <small>From Google Maps, reviews and their website · not confirmed by the client</small>
      <p className="insight-what">{insight.what_it_is}</p>
      {insight.known_for.length > 0 && (
        <div className="insight-chips" aria-label="Known for">
          {insight.known_for.map((item) => <span key={item}>{item}</span>)}
        </div>
      )}
      {full && (
        <div className="insight-grid">
          <InsightList title="Customers love" items={insight.customers_love} tone="good" />
          <InsightList title="Customers complain about" items={insight.complaints} tone="bad" />
        </div>
      )}
      {full && insight.website && <p className="insight-note"><b>Their website now:</b> {insight.website}</p>}
      {insight.idea && <p className="insight-note"><b>Idea for the new site:</b> {insight.idea}</p>}
    </section>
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

// Websites the client pointed at: what was read from each one, or why it could not be read.
// Nothing here is in the brief yet: the client confirms each trait through the questions.
function ExampleSites({ examples }) {
  return (
    <section className="review-examples">
      <header>
        <strong>Style from the client’s example</strong>
        <small>Not in the brief until the client says yes. The questions are in the list below.</small>
      </header>
      {examples.map((example) => (
        <div key={example.url} className={`review-example${example.read ? '' : ' is-unread'}`}>
          <a href={example.url} target="_blank" rel="noreferrer">{example.domain}</a>
          {example.read ? (
            <ul>
              {example.traits.map((trait) => (
                <li key={trait.text}><span className="example-kind">{trait.kind}</span>{trait.text}</li>
              ))}
            </ul>
          ) : (
            <p>Could not read it: {example.reason}. We ask the client for a screenshot instead of guessing.</p>
          )}
        </div>
      ))}
    </section>
  )
}

export default function ReviewPanel({ review, loading }) {
  // Edits made to this review before a refresh, so they come back and are not saved over.
  const [kept] = useState(() => {
    const draft = review && readDraft('edits')
    return draft?.id === review?.id ? draft : null
  })
  const [minimised, setMinimised] = useState(false)
  const [full, setFull] = useState(null)
  const [showQuestions, setShowQuestions] = useState(false)
  const [link, setLink] = useState(kept?.link ?? '')
  // Set on the first click, so a double click makes one link and one inbox item.
  const makingLink = useRef(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const [brief, setBrief] = useState(() => kept?.brief ?? startBrief((review ?? EXAMPLE_REVIEW).result))
  const [edited, setEdited] = useState(() => kept?.edited ?? (review ?? EXAMPLE_REVIEW).result.questions.map((question, i) => ({ ...question, id: i })))
  const [linkOutdated, setLinkOutdated] = useState(kept?.linkOutdated ?? false)
  const briefRef = useRef(null)
  const scrollToBrief = useRef(false)
  const cardRef = useRef(null)
  const fullRef = useRef(null)
  const closeRef = useRef(null)
  const drawerRef = useRef(null)
  const fullInnerRef = useRef(null)
  const toast = useToast()
  const [saved, setSaved] = useState('')

  const isExample = !review && !loading
  const { message, result } = review ?? EXAMPLE_REVIEW
  const confirmed = result.items.filter((item) => item.status === 'confirmed')
  const unclear = result.items.filter((item) => item.status === 'unclear')
  const questions = edited.filter((question) => question.text.trim())
  const business = review?.business || result.business_name

  useEffect(() => {
    if (review) keepDraft('edits', { id: review.id, brief, edited, link, linkOutdated })
  }, [review, brief, edited, link, linkOutdated])

  // A real review is saved to the private inbox, and saved again shortly after an edit.
  useEffect(() => {
    if (!review) return undefined
    const timer = setTimeout(() => {
      saveReview({
        inbox: inboxId(),
        id: review.id,
        business: (business || '').slice(0, 120),
        message: review.message.slice(0, 12000),
        brief: briefText(brief, business, review.result.missing).slice(0, 20000),
        questions: edited.map((question) => question.text.trim()).filter(Boolean).slice(0, 20),
      })
        .then(() => {
          noteSaved(review.id)
          setSaved('Saved. Open it from the bookmark button at the top.')
        })
        .catch(() => setSaved('Not saved online. Copy the brief to keep it.'))
    }, 1500)
    return () => clearTimeout(timer)
  }, [review, business, brief, edited])

  function openFull(withQuestions = false) {
    // A close that has not finished yet must not hold the reopened panel off screen.
    fullRef.current?.getAnimations().forEach((animation) => animation.cancel())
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

  const isOpen = Boolean(full)
  useEffect(() => {
    if (!isOpen) return undefined
    holdPageScroll(true)
    const stopBox = startBoxScroll(fullRef.current, fullInnerRef.current)
    return () => {
      stopBox()
      holdPageScroll(false)
    }
  }, [isOpen])

  useEffect(() => {
    if (!full) return
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') closeFull()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  })

  useEffect(() => {
    if (!full || !scrollToBrief.current) return undefined
    scrollToBrief.current = false
    const timer = setTimeout(() => briefRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), GROW_MS)
    return () => clearTimeout(timer)
  }, [full])

  if (isExample) return <ReviewIntro />

  // A link carries the questions inside it, so changing them means making a new one.
  function changeQuestions(next) {
    setEdited(next)
    if (link) {
      setLink('')
      setLinkOutdated(true)
    }
  }

  const updateQuestion = (id, patch) => changeQuestions(edited.map((question) => (question.id === id ? { ...question, ...patch } : question)))

  function addQuestion() {
    const id = edited.reduce((top, question) => Math.max(top, question.id), -1) + 1
    changeQuestions([...edited, { id, text: '', tag: 'Important', reason: 'Added by you.', gap: '', options: [], added: true }])
  }

  function editBrief() {
    scrollToBrief.current = true
    openFull()
  }

  const briefAsText = () => briefText(brief, business, result.missing)

  async function copyText(text, success) {
    try {
      await navigator.clipboard.writeText(text)
      toast({ tone: 'success', ...success })
    } catch {
      toast({ tone: 'error', title: 'Could not copy', description: 'Select the text and copy it by hand.' })
    }
  }

  async function makeLink() {
    if (!questions.length) {
      toast({ tone: 'error', title: 'No questions to send', description: 'Add a question first.' })
      return
    }
    if (makingLink.current) return
    makingLink.current = true
    try {
      const made = link || (await createAnswerLink({ business, kind: businessKind(result.business_type), questions, inbox: await dropId() }))
      if (!link) addInboxItem({ id: `link-${made.slice(-24)}`, kind: 'link', business, count: questions.length, link: made })
      setLink(made)
      setLinkOutdated(false)
      await copyText(made, {
        title: 'Link copied',
        description: 'Send it to your client. When they press Send, their answers show up in your inbox.',
      })
    } catch {
      toast({ tone: 'error', title: 'Could not make the link', description: 'Check your connection and try again.' })
    } finally {
      makingLink.current = false
    }
  }

  async function copyLinkAgain() {
    try {
      await navigator.clipboard.writeText(link)
      setLinkCopied(true)
      setTimeout(() => setLinkCopied(false), 1800)
    } catch {
      toast({ tone: 'error', title: 'Could not copy', description: 'Select the link and copy it by hand.' })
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
        {result.basic && (
          <p className="review-basic" role="status">
            The AI was busy, so this is a basic review. Nothing is marked as confirmed yet, and the questions are our standard
            ones for this kind of business. Press Review again in a minute for a full one.
          </p>
        )}
        {result.insight ? (
          <BusinessInsight insight={result.insight} full={inFull} />
        ) : result.about ? (
          <div className="review-about">
            <small>About this business · not confirmed by the client</small>
            <p>{result.about}</p>
          </div>
        ) : null}

        <div className="review-quote">
          <small>Client’s message</small>
          <p>“{markQuote(message, result)}”</p>
        </div>

        {result.examples?.length > 0 && <ExampleSites examples={result.examples} />}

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
            </div>
          )}
        </div>

        {inFull ? (
          <div ref={briefRef}>
            <BriefEditor
              brief={brief}
              notMentioned={result.missing}
              onChange={setBrief}
              onCopy={() => copyText(briefAsText(), { title: 'Brief copied', description: 'Paste it into a document or a message.' })}
              onDownload={() => downloadText('project-brief.txt', briefAsText())}
            />
          </div>
        ) : (
          <button type="button" className="questions-toggle" onClick={editBrief}>
            <span>Edit and copy the brief</span>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2 5V2h3M10 5V2H7M2 7v3h3M10 7v3H7" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}

        <div ref={inFull ? drawerRef : null} className={`questions-drawer${questionsOpen ? ' is-open' : ''}`}>
          <button
            type="button"
            className="questions-toggle"
            aria-expanded={questionsOpen}
            onClick={() => (inFull ? setShowQuestions((open) => !open) : openFull(true))}
          >
            <span>{questionsOpen ? 'Hide questions' : `Edit ${questions.length} questions to send`}</span>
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
                  {edited.map((question, i) => (
                    <li key={question.id} style={{ '--i': i }}>
                      <span className={`question-tag tag-${question.tag.replace(' ', '-').toLowerCase()}`}>{question.tag}</span>
                      {question.source === 'example' && <span className="example-tag is-inline">From the client’s example</span>}
                      <div className="question-edit">
                        <EditLine value={question.text} label={`Question ${i + 1}`} placeholder="Type your question" autoFocus={question.added && !question.text} onChange={(text) => updateQuestion(question.id, { text })} />
                        <RemoveButton label={`Remove question ${i + 1}`} onClick={() => changeQuestions(edited.filter((other) => other.id !== question.id))} />
                      </div>
                      <p>{question.reason}</p>
                      {question.key && <RateQuestion question={question} label={review?.result.trade || review?.result.business_type || 'general'} />}
                      {question.options?.length > 0 && (
                        <p className="question-choices">
                          Client can tap: {question.options.join(' · ')}
                          <button type="button" onClick={() => updateQuestion(question.id, { options: [], looks: [], sketches: [], suggested: -1, why: '' })}>Remove choices</button>
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
                {edited.length < 20 && <button type="button" className="edit-add" onClick={addQuestion}>Add a question</button>}
              </div>
            </div>
          )}
        </div>

        {saved && <p className="review-none" role="status">{saved}</p>}

        <div className="send-panel">
          <div className="send-copy">
            <strong>Send the questions to your client</strong>
            <span>{linkOutdated ? 'You changed the questions. Create a new link, the old one still shows the old ones.' : 'They open a link and tap their answers on their phone. No sign-up.'}</span>
          </div>
          {link ? (
            <>
              <p className="link-done" role="status">
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                Link ready for {questions.length} {questions.length === 1 ? 'question' : 'questions'}. Now send it.
              </p>
              <div className="link-field">
                <input readOnly value={link} aria-label="Client link" onFocus={(event) => event.target.select()} />
                <button type="button" onClick={copyLinkAgain}>{linkCopied ? 'Copied' : 'Copy link'}</button>
              </div>
              <div className="send-actions">
                <a className="send-quiet" href={`https://wa.me/?text=${encodeURIComponent(shareMessage(link, questions.length))}`} target="_blank" rel="noreferrer">WhatsApp</a>
                <a className="send-quiet" href={`mailto:?subject=${encodeURIComponent('A few questions about your website')}&body=${encodeURIComponent(shareMessage(link, questions.length))}`}>Email</a>
              </div>
            </>
          ) : (
            <div className="send-actions">
              <button type="button" className="send-primary" onClick={makeLink}>Create link</button>
            </div>
          )}
        </div>
      </div>
    )
  }

  const title = loading ? 'Reviewing…' : 'Your review'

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
            <div ref={fullInnerRef} className="full-inner">
            <header className="review-head">
              <h2 className="card-title">{title}</h2>
              <div className="window-controls">
                <WindowButton buttonRef={closeRef} label="Exit full view" onClick={closeFull}>{SHRINK_ICON}</WindowButton>
              </div>
            </header>
            {renderBody(true)}
            </div>
          </section>
        </>
      )}
    </>
  )
}
