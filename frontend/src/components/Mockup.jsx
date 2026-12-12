// A grey wireframe of the client's website, planned by the AI from their answers, for the designer.
// Grey boxes show the layout, and its menu, buttons and forms work. Numbered blue notes point at what the client asked for.
// Below it, every answer is checked: where the mockup shows it, or that it is still missing.
import ProjectDoc from '@/components/ProjectDoc'
import { docText } from '@/lib/projectDoc'
import { designStyle, pickedDesign } from '@/lib/designs'
import { useEffect, useRef, useState } from 'react'

const SPARKLE = 'M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9L12 2.5ZM19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z'

// A dark glass pill whose edge catches the light where the pointer is. Our own take on the
// "specular button" idea from React Bits (reactbits.dev); no code was copied.
export function GenerateButton({ busy, label = 'Generate mockup', small = false, onClick }) {
  function follow(event) {
    const box = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.setProperty('--x', `${event.clientX - box.left}px`)
    event.currentTarget.style.setProperty('--y', `${event.clientY - box.top}px`)
  }
  return (
    <button type="button" className={`spec-button${small ? ' is-small' : ''}`} onClick={onClick} onPointerMove={follow} disabled={busy} aria-busy={busy}>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d={SPARKLE} fill="currentColor" /></svg>
      <span>{busy ? 'Generating…' : label}</span>
    </button>
  )
}

// On the saved card once a mockup exists: a dark card that stands out, with a picture of the mockup.
export function MockupPreview({ entry, plan, onOpen }) {
  const home = plan.pages[0]
  const placed = (plan.checks ?? []).filter((check) => check.state === 'shown' || check.state === 'todo').length
  const name = (entry.business || plan.brand || '').trim()
  return (
    <button type="button" className="mk-preview" onClick={onOpen}>
      <span className="mk-preview-shot" aria-hidden="true">
        <span className="mk-preview-bar"><i /><i /><i /></span>
        <span className="mk-preview-nav"><b>{name || 'Your business'}</b></span>
        {home.sections.slice(0, 3).map((section, i) => <span key={i} className={`mk-preview-block is-${section.type}`} />)}
      </span>
      <span className="mk-preview-text">
        <small className="mk-preview-tag"><StatusMark state="done" /> Mockup ready</small>
        <strong>{plan.pages.map((page) => page.name).join(' · ')}</strong>
        {plan.checks?.length > 0 && <small>{placed} of {plan.checks.length} answers placed</small>}
        <span className="mk-preview-open">
          Open mockup
          <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      </span>
    </button>
  )
}

// A task's status: an empty ring, then a turning arc while it works, then the arc closes and a check
// draws in. Our own take on React Bits' Status Mark idea.
export function StatusMark({ state }) {
  return (
    <svg className={`status-mark is-${state}`} viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <circle className="sm-track" cx="10" cy="10" r="8" />
      <circle className="sm-arc" cx="10" cy="10" r="8" pathLength="100" />
      <path className="sm-check" d="M6.3 10.3l2.5 2.5 5-5.3" pathLength="1" />
    </svg>
  )
}

// The name on the mockup: from Google Maps or the message, else one the AI found in the answers.
function brandOf(entry, plan) {
  return (entry.business || plan?.brand || '').trim()
}

function domainOf(name) {
  const slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '')
  return `${slug || 'yourbusiness'}.com`
}

// Real checks on the client's answers, shown while the AI works.
function answerChecks(entry) {
  const answers = entry.answers
  // Yes or no picks belong to questions like "Should the menu be on the site?", not to the list itself.
  const picks = (gap) => answers.filter((item) => item.gap === gap).flatMap((item) => item.picked ?? []).filter((pick) => !/^(yes|no)\b/i.test(pick))
  // Trade questions can share the "pages" topic, such as "What do you serve?". Only a page list has Home or Contact.
  const pageList = answers
    .filter((item) => item.gap === 'pages' && (!item.options?.length || item.options.some((option) => /^(home|contact)$/i.test(option))))
    .flatMap((item) => item.picked ?? [])
    .filter((pick) => !/^(yes|no|something else)\b/i.test(pick))
  const answered = answers.filter((item) => item.picked?.length || item.note?.trim()).length
  const skipped = answers.length - answered
  const notes = answers.filter((item) => item.note?.trim()).length
  const list = (values, none) => (values.length ? values.join(', ') : none)
  return [
    { label: 'Reading the answers', result: `${answered} of ${answers.length} answered${skipped ? `, ${skipped} skipped` : ''}` },
    { label: 'Business name', result: entry.business || 'Not given. Looking in the answers, else we ask them', gap: !entry.business },
    { label: 'Pages they want', result: list(pageList, 'Not asked, so Home, About and Contact') },
    { label: 'Look and feel', result: list(picks('style'), 'Not chosen, so it becomes a question for them'), gap: !picks('style').length },
    { label: 'What visitors should do', result: list(picks('features'), 'Not chosen, so it becomes a question for them'), gap: !picks('features').length },
    { label: 'Their own words', result: notes ? `${notes} written ${notes === 1 ? 'note' : 'notes'}` : 'None written' },
  ]
}

function coverage(plan) {
  const checks = plan?.checks ?? []
  const shown = checks.filter((check) => check.state === 'shown' || check.state === 'todo').length
  return { checks, shown, open: checks.length - shown }
}

function Tick({ state }) {
  return <span className={`mk-tick is-${state}`} aria-hidden="true" />
}

// Milliseconds since the loader opened, ticking, so tasks can start and finish on a timeline.
// doneAt is when the AI's plan arrived.
function useElapsed(finished) {
  const [time, setTime] = useState({ elapsed: 0, doneAt: null })
  const start = useRef(0)
  const arrived = useRef(finished)
  useEffect(() => {
    arrived.current = finished
  }, [finished])
  useEffect(() => {
    start.current = performance.now()
    const timer = setInterval(() => {
      const elapsed = performance.now() - start.current
      setTime((last) => ({ elapsed, doneAt: last.doneAt ?? (arrived.current ? elapsed : null) }))
    }, 90)
    return () => clearInterval(timer)
  }, [])
  return time
}

function Loading({ entry, plan, finished }) {
  const checks = answerChecks(entry)
  const { elapsed, doneAt } = useElapsed(finished)

  // The answer checks overlap, like real work: each starts a little after the last and takes a moment.
  const state = (i) => {
    if (elapsed < i * 280) return 'idle'
    if (elapsed < 900 + i * 420) return 'running'
    return 'done'
  }
  const answersDone = elapsed >= 900 + (checks.length - 1) * 420
  const planned = finished && answersDone
  const placing = planned && (doneAt === null || elapsed < Math.max(doneAt, 900 + checks.length * 420) + 700)
  const { checks: placed, shown } = coverage(plan)
  const questions = plan?.ask?.length ?? 0

  const tasks = [
    ...checks.map((check, i) => ({ label: check.label, state: state(i), result: check.result, gap: check.gap })),
    {
      label: 'Planning the pages and sections',
      live: true,
      state: elapsed < 400 ? 'idle' : planned ? 'done' : 'running',
      result: planned ? `${plan.pages.length} ${plan.pages.length === 1 ? 'page' : 'pages'}: ${plan.pages.map((page) => page.name).join(', ')}` : 'The AI is working on it',
    },
    {
      label: 'Checking every answer has a place',
      state: !planned ? 'idle' : placing ? 'running' : 'done',
      result: planned && !placing ? `${shown} of ${placed.length} answers are in the mockup` : '',
    },
    {
      label: 'Writing questions for the client',
      state: !planned ? 'idle' : placing ? 'running' : 'done',
      result: planned && !placing ? (questions ? `${questions} ${questions === 1 ? 'question' : 'questions'} for what is still unclear` : 'Nothing left to ask') : '',
    },
  ]
  const finishedCount = tasks.filter((task) => task.state === 'done').length
  const ready = finishedCount === tasks.length
  // The list scrolls inside a fixed box; keep the newest task being worked on in view.
  const list = useRef(null)
  const running = tasks.findLastIndex((task) => task.state === 'running')
  const focus = running >= 0 ? running : tasks.length - 1
  useEffect(() => {
    const box = list.current
    const item = box?.children[focus]
    if (box && item) box.scrollTop = Math.max(0, item.offsetTop + item.offsetHeight - box.clientHeight + 24)
  }, [focus, finishedCount])

  return (
    <div className={`mk-loading${ready ? ' is-ready' : ''}`} role="status" aria-live="polite">
      <div className="mk-window is-skeleton" aria-hidden="true">
        <div className="mk-chrome"><i /><i /><i /><span>{domainOf(entry.business || '')}</span></div>
        <div className="mk-skel-nav"><span /><span /><span /><span /></div>
        <div className="mk-skel-hero"><span /><span /></div>
        <div className="mk-skel-row"><span /><span /><span /></div>
        <div className="mk-skel-band" />
      </div>
      <div className="mk-agent">
        <header className="mk-agent-head">
          <span>
            <strong>{ready ? 'Mockup ready' : 'Building the mockup'}</strong>
            <small>For {entry.business || 'your client'} · from their answers only · up to a minute</small>
          </span>
          <b>{finishedCount}/{tasks.length}</b>
        </header>
        <span className="mk-agent-bar"><i style={{ width: `${(finishedCount / tasks.length) * 100}%` }} /></span>
        <ol className="mk-agent-tasks" ref={list}>
          {tasks.map((task) => (
            <li key={task.label} className={`is-${task.state}${task.gap && task.state === 'done' ? ' is-gap' : ''}`}>
              <StatusMark state={task.state} />
              <span>
                <b>{task.label}</b>
                {(task.state === 'done' || (task.live && task.state === 'running')) && task.result && <small>{task.result}</small>}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

function Photo() {
  return (
    <span className="mk-photo" aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24"><circle cx="8" cy="8" r="2.2" fill="currentColor" /><path d="M3 19l5.5-6 4 4 3-3L21 19H3Z" fill="currentColor" /></svg>
    </span>
  )
}

function Lines({ count = 3 }) {
  return (
    <span className="mk-lines" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => <i key={i} style={{ width: `${92 - i * 20}%` }} />)}
    </span>
  )
}

// Words in a button or link, cut short so "Book Tickets" finds the "Ticket booking" page.
const FILLER = new Set(['the', 'our', 'your', 'now', 'see', 'view', 'get', 'more', 'all', 'and', 'with', 'for', 'here', 'today'])
const stems = (text) => new Set((text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((word) => word.length > 2 && !FILLER.has(word)).map((word) => word.slice(0, 4)))
const SYNONYMS = [
  [/call|phone|message|whatsapp|email|enquir|reach|touch|visit|find us|direction/, /contact|visit|location|find/],
  [/book|reserv|table|appoint|slot/, /book|reserv|appoint/],
  [/menu|dish|food|order|snack/, /menu|order|food/],
  [/photo|gallery|picture/, /gallery|photo/],
  [/price|plan|rate|fee/, /price|plan|rate/],
]

// The page a button or link leads to, by shared words, else by meaning. -1 when none fits.
function pageFor(text, pages) {
  const words = stems(text)
  let best = -1
  let score = 0
  pages.forEach((page, i) => {
    const hits = [...stems(page.name)].filter((word) => words.has(word)).length
    if (hits > score) {
      best = i
      score = hits
    }
  })
  if (best >= 0) return best
  const lower = text.toLowerCase()
  for (const [said, page] of SYNONYMS) {
    if (said.test(lower)) {
      const found = pages.findIndex((each) => page.test(each.name.toLowerCase()))
      if (found >= 0) return found
    }
  }
  return -1
}

function MockButton({ label, light = false, go }) {
  return <button type="button" className={`mk-btn${light ? ' is-light' : ''}`} onClick={() => go(label)}>{label}</button>
}

function MockForm({ fields, go }) {
  const [sent, setSent] = useState(false)
  if (sent) return <p className="mk-sent">Sent. On the real site, the client gets this message. <button type="button" onClick={() => setSent(false)}>Fill again</button></p>
  return (
    <form className="mk-form" onSubmit={(event) => { event.preventDefault(); setSent(true); go(null) }}>
      {fields.map((field) => (
        <label key={field}>
          <span>{field}</span>
          {/message|note|detail|request/i.test(field) ? <textarea rows={2} placeholder={field} /> : <input placeholder={field} type={/mail/i.test(field) ? 'email' : /phone|mobile/i.test(field) ? 'tel' : /date/i.test(field) ? 'date' : 'text'} />}
        </label>
      ))}
      <button type="submit" className="mk-btn">Send</button>
    </form>
  )
}

function Block({ section, go }) {
  const { type, title, items } = section
  const heading = title || type
  const names = (fallback) => (items.length ? items : fallback)
  switch (type) {
    case 'hero':
      return (
        <div className="mk-hero">
          <div>
            <strong>{heading}</strong>
            <Lines count={2} />
            <MockButton label={items[0] || 'Main button'} go={go} />
          </div>
          <Photo />
        </div>
      )
    case 'cards':
      return (
        <>
          <h4>{heading}</h4>
          <div className="mk-cards">
            {names(['Item one', 'Item two', 'Item three']).slice(0, 3).map((name) => (
              <button key={name} type="button" className="mk-card" onClick={() => go(name, true)}><Photo /><b>{name}</b><Lines count={1} /></button>
            ))}
          </div>
        </>
      )
    case 'gallery':
      return (
        <>
          <h4>{heading}</h4>
          <div className="mk-gallery">
            {Array.from({ length: 6 }, (_, i) => <button key={i} type="button" className="mk-tile" onClick={(event) => event.currentTarget.classList.toggle('is-big')}><Photo />{items[i] && <em>{items[i]}</em>}</button>)}
          </div>
        </>
      )
    case 'list':
      return (
        <>
          <h4>{heading}</h4>
          <ul className="mk-rows">
            {names(['Item one', 'Item two', 'Item three']).map((item) => <li key={item}><span>{item}</span><i /></li>)}
          </ul>
        </>
      )
    case 'form':
      return (
        <>
          <h4>{heading}</h4>
          <MockForm fields={names(['Name', 'Phone', 'Message'])} go={go} />
        </>
      )
    case 'map':
      return (
        <>
          <h4>{heading}</h4>
          <div className="mk-map">
            <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.6 7-12a7 7 0 0 0-14 0c0 5.4 7 12 7 12Z" fill="currentColor" /><circle cx="12" cy="10" r="2.6" fill="#dfe3ea" /></svg>
            {items.length > 0 && <span>{items.join(' · ')}</span>}
          </div>
        </>
      )
    case 'testimonials':
      return (
        <>
          <h4>{heading}</h4>
          <div className="mk-quotes">
            {[0, 1].map((i) => <div key={i} className="mk-quote"><b aria-hidden="true">“</b><Lines count={2} /><em>{items[i] || 'Customer name'}</em></div>)}
          </div>
        </>
      )
    case 'cta':
      return (
        <div className="mk-cta">
          <strong>{heading}</strong>
          <MockButton label={items[0] || 'Button'} light go={go} />
        </div>
      )
    default:
      return (
        <>
          <h4>{heading}</h4>
          <Lines />
          {items.length > 0 && <div className="mk-chips">{items.map((item) => <span key={item}>{item}</span>)}</div>}
        </>
      )
  }
}

// The curved arrow from a note to its section, drawn in after the section appears.
// Drawn for the right side; the left side mirrors it in CSS.
function Arrow() {
  return (
    <svg className="mk-arrow" viewBox="0 0 80 60" aria-hidden="true">
      <path className="mk-arrow-line" pathLength="1" d="M76 10 C 52 4, 30 18, 8 40" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path className="mk-arrow-head" d="M6 28 L7 42 L20 39" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// A section of the page. Only what the client asked for gets a number and a note with an arrow,
// so the designer sees their requests and nothing else.
function Section({ section, index, want, id, go }) {
  return (
    <div id={id} className={`mk-section mk-${section.type}-block${want ? ' is-wanted' : ''}`} style={{ '--n': index }}>
      {want > 0 && <span className="mk-num" aria-hidden="true">{want}</span>}
      <Block section={section} go={go} />
      {want > 0 && (
        <aside className={`mk-callout ${want % 2 ? 'is-right' : 'is-left'} is-client`}>
          <Arrow />
          <small><b>{want}</b> Client wants</small>
          <strong>{section.wants}</strong>
          {section.note && <p>{section.note}</p>}
        </aside>
      )}
    </div>
  )
}

const PLACE_TEXT = {
  todo: 'In the to-do list',
  missing: 'Not in the mockup yet. Add it, or ask them',
  open: 'They were not sure. In the questions below',
  skipped: 'Skipped. In the questions below',
}

export default function Mockup({ entry, plan, status, error, onRetry }) {
  const [page, setPage] = useState(0)
  const [done, setDone] = useState([])
  const [copied, setCopied] = useState('')
  const [toast, setToast] = useState('')
  const [themed, setThemed] = useState(true)
  const [docOpen, setDocOpen] = useState(false)
  const board = useRef(null)
  const theirs = pickedDesign(entry.answers)

  if (status === 'loading' || status === 'checked') return <Loading entry={entry} plan={plan} finished={status === 'checked'} />

  if (!plan) {
    return (
      <div className="mk-empty">
        {error ? <p className="answer-error" role="alert">{error}</p> : <p>Press Generate mockup to see the website this client described.</p>}
        {error && <GenerateButton onClick={onRetry} />}
      </div>
    )
  }

  const name = brandOf(entry, plan)
  const current = plan.pages[Math.min(page, plan.pages.length - 1)]
  const { checks, open } = coverage(plan)
  const wanted = current.sections.filter((section) => section.wants).length
  const toggle = (item) => setDone((list) => (list.includes(item) ? list.filter((each) => each !== item) : [...list, item]))

  async function copy(what, text) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(what)
      setTimeout(() => setCopied(''), 2400)
    } catch {
      setCopied('')
    }
  }

  function openPage(index) {
    setPage(index)
    setToast('')
    board.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // A click on a button, card or link in the mockup: go to the page it names, like the real site would.
  function go(label, quiet = false) {
    if (label === null) return
    const target = pageFor(label, plan.pages)
    if (target >= 0 && target !== plan.pages.indexOf(current)) return openPage(target)
    if (quiet) return
    // No page of its own, like "Book a Table": a real site would open the form, here or on another page.
    const here = plan.pages.indexOf(current)
    const formAt = (index) => plan.pages[index].sections.findIndex((section) => section.type === 'form')
    const formPage = formAt(here) >= 0 ? here : plan.pages.findIndex((_, index) => formAt(index) >= 0)
    if (target < 0 && formPage >= 0) {
      setPage(formPage)
      say(`"${label}" has no page of its own, so it opens the form${formPage === here ? '' : ` on ${plan.pages[formPage].name}`}.`)
      setTimeout(() => {
        const form = document.getElementById(`mk-${formPage}-${formAt(formPage)}`)
        form?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        form?.classList.add('is-flash')
        setTimeout(() => form?.classList.remove('is-flash'), 1600)
      }, 80)
      return
    }
    say(target >= 0 ? `"${label}" stays on this page.` : `"${label}" has no page yet. Add one in the build.`)
  }

  function say(text) {
    setToast(text)
    setTimeout(() => setToast(''), 3200)
  }

  // Jump from an answer to the section that shows it.
  function showPlace(check) {
    const target = plan.pages.findIndex((each) => each.name === check.page)
    if (target < 0) return
    setPage(target)
    const number = Number(check.place.split('·')[1])
    setTimeout(() => {
      const section = document.getElementById(`mk-${target}-${number - 1}`)
      section?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      section?.classList.add('is-flash')
      setTimeout(() => section?.classList.remove('is-flash'), 1600)
    }, 60)
  }

  return (
    <div className="mockup">
      {error && <p className="answer-error" role="alert">{error} The last mockup is shown.</p>}
      {plan.source === 'basic' && <p className="mk-basic">The AI was busy, so this is a basic layout from the pages they picked. Press Generate again later for a full one.</p>}
      <p className="mk-hint">
        <span>Click around. It works like the real site.</span>
        {theirs && (
          <span className="mk-look" role="group" aria-label="How the mockup looks">
            <button type="button" className={themed ? '' : 'is-on'} aria-pressed={!themed} onClick={() => setThemed(false)}>Grey</button>
            <button type="button" className={themed ? 'is-on' : ''} aria-pressed={themed} onClick={() => setThemed(true)}>
              <i style={{ background: theirs.design.bg, boxShadow: `inset -6px 0 0 ${theirs.design.accent}` }} />
              Their look: {theirs.label}
            </button>
          </span>
        )}
        {wanted > 0 && (
          <span className="mk-legend">
            <svg width="30" height="18" viewBox="0 0 30 18" aria-hidden="true"><path d="M28 3C20 1 11 5 4 13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><path d="M3 7.5 3.5 14 10 13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {wanted} {wanted === 1 ? 'thing' : 'things'} the client asked for
          </span>
        )}
        <button type="button" className="mk-doc-open" onClick={() => setDocOpen(true)}>
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M14 3v5h5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
          Project document
        </button>
      </p>

      <div className="mk-board" key={current.name} ref={board}>
        <div className={`mk-window${theirs && themed ? ' is-themed' : ''}`} data-corners={theirs?.design.corners} style={theirs && themed ? designStyle(theirs.design, '--t') : undefined}>
          <div className="mk-chrome"><i /><i /><i /><span>https://{domainOf(name)}/{current === plan.pages[0] ? '' : current.name.toLowerCase().replace(/\s+/g, '-')}</span></div>
          <nav className="mk-nav">
            <button type="button" className="mk-logo" onClick={() => openPage(0)}>{name || 'Your business'}</button>
            <span>
              {plan.pages.map((each, i) => (
                <button key={each.name} type="button" className={each === current ? 'is-here' : ''} aria-current={each === current ? 'page' : undefined} onClick={() => openPage(i)}>{each.name}</button>
              ))}
            </span>
          </nav>
          {current.sections.map((section, i) => (
            <Section key={i} section={section} index={i} want={section.wants ? current.sections.slice(0, i + 1).filter((each) => each.wants).length : 0} id={`mk-${page}-${i}`} go={go} />
          ))}
          <footer className="mk-foot">
            <b>{name || 'Your business'}</b>
            <span>{plan.pages.map((each, i) => <button key={each.name} type="button" onClick={() => openPage(i)}>{each.name}</button>)}</span>
          </footer>
          {toast && <p className="mk-toast" role="status">{toast}</p>}
        </div>
      </div>

      {checks.length > 0 && (
      <section className="mk-coverage">
        <h3>
          Every answer, checked
          <small>{open ? `${open} still need you` : 'All of them are in the mockup'}</small>
        </h3>
        <ul>
          {checks.map((check, i) => (
            <li key={i} className={`is-${check.state}`}>
              <Tick state={check.state === 'shown' || check.state === 'todo' ? 'done' : 'ask'} />
              <span className="mk-cover-text">
                <small>{check.question}</small>
                <b>{check.answer || 'No answer'}</b>
              </span>
              {check.state === 'shown' ? (
                <button type="button" className="mk-place" onClick={() => showPlace(check)}>{check.place.split('·')[0].trim()}</button>
              ) : (
                <span className="mk-place is-text">{PLACE_TEXT[check.state]}</span>
              )}
            </li>
          ))}
        </ul>
      </section>
      )}

      <div className="mk-lists">
        <section>
          <h3>What to build <small>{done.length} of {plan.build.length} done</small></h3>
          <ul className="mk-checks">
            {plan.build.map((item) => (
              <li key={item}>
                <label className={done.includes(item) ? 'is-done' : ''}>
                  <input type="checkbox" checked={done.includes(item)} onChange={() => toggle(item)} />
                  {item}
                </label>
              </li>
            ))}
          </ul>
        </section>
        {plan.ask.length > 0 && (
          <section className="is-ask">
            <h3>Questions for the client <small>Written by the AI from what is missing</small></h3>
            <ol>{plan.ask.map((item) => <li key={item}>{item}</li>)}</ol>
            <button type="button" className="send-primary mk-ask-copy" onClick={() => copy('ask', `Hi! A few quick questions so I can build your website:\n\n${plan.ask.map((item, i) => `${i + 1}. ${item}`).join('\n')}`)}>
              {copied === 'ask' ? 'Copied. Paste it to your client' : 'Copy the questions to send'}
            </button>
          </section>
        )}
      </div>
      <div className="mk-doc-row">
        <button type="button" className="send-primary" onClick={() => setDocOpen(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M14 3v5h5M9 13h6M9 17h4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          Project document
        </button>
        <button type="button" className="send-quiet" onClick={() => copy('plan', docText({ name, entry, plan, theirs }))}>
          {copied === 'plan' ? 'Copied' : 'Copy the plan as text'}
        </button>
      </div>
      {docOpen && (
        <ProjectDoc entry={entry} plan={plan} name={name} domain={domainOf(name)} drawSection={(section) => <Block section={section} go={() => {}} />} onClose={() => setDocOpen(false)} />
      )}
    </div>
  )
}
