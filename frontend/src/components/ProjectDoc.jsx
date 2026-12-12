// The project document: everything the client asked for and chose, with a picture of every page of
// the mockup, in one page the freelancer can read, print, save as a PDF or copy.
// Built only from the client's answers and the mockup plan, so nothing in it is made up and it needs no AI call.
import wordmark from '@/assets/briefready-wordmark.svg'
import { designStyle, pickedDesign } from '@/lib/designs'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { answerOf, docText, longDate } from '@/lib/projectDoc'

// The topics the questions belong to, in the order a brief reads best. Trade questions have their own topics.
const TOPICS = [
  ['deliverable', 'What they need'],
  ['pages', 'Pages'],
  ['features', 'What visitors should do'],
  ['style', 'Look and feel'],
  ['content_provider', 'Words and photos'],
  ['audience', 'Who the site is for'],
  ['services_wanted', 'Services wanted'],
  ['deadline', 'Timing'],
  ['definition_of_done', 'When it is finished'],
  ['web_address', 'Web address'],
]
const TOPIC_NAMES = Object.fromEntries(TOPICS)

const FONT_NAMES = { sans: 'Clean sans-serif', serif: 'Classic serif', rounded: 'Soft rounded', mono: 'Typewriter', display: 'Bold display' }


function isAnswered(item) {
  const { picked, text, note } = answerOf(item)
  return Boolean(picked.length || text || note)
}

// Where the mockup shows an answer, from the plan's own check of every answer.
function placeOf(item, checks) {
  const check = checks.find((each) => each.question === item.question)
  if (!check) return null
  if (check.state === 'shown') return { tone: 'shown', text: `Shown on ${check.place}` }
  if (check.state === 'todo') return { tone: 'shown', text: 'In the build list' }
  return { tone: 'open', text: check.state === 'skipped' ? 'Skipped. Ask again' : 'Still to settle' }
}

function groupAnswers(answers) {
  const example = answers.filter((item) => item.source === 'example')
  const rest = answers.filter((item) => item.source !== 'example')
  const groups = TOPICS.map(([gap, title]) => ({ title, items: rest.filter((item) => item.gap === gap) }))
  const other = rest.filter((item) => !TOPIC_NAMES[item.gap])
  if (other.length) groups.splice(1, 0, { title: 'About the business', items: other })
  return { example, groups: groups.filter((group) => group.items.length) }
}


// A page picture is always drawn at desktop width and shrunk to fit, so it never reflows on a phone.
const SHOT_WIDTH = 620
function Shot({ label, children }) {
  const ref = useRef(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const box = ref.current
    const fit = () => setScale(Math.min(1, box.clientWidth / SHOT_WIDTH))
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(box)
    return () => watch.disconnect()
  }, [])
  return <figure ref={ref} className="pdoc-shot" aria-label={label} style={{ '--shot': scale }}>{children}</figure>
}


function AnswerRow({ item, checks }) {
  const { picked, text, note } = answerOf(item)
  const place = placeOf(item, checks)
  return (
    <li className={`pdoc-answer${isAnswered(item) ? '' : ' is-empty'}`}>
      <p className="pdoc-q">{item.question}</p>
      <div className="pdoc-a">
        {picked.map((pick) => <span key={pick} className="pdoc-chip">{pick}</span>)}
        {text && <span className="pdoc-said">{text}</span>}
        {!picked.length && !text && !note && <span className="pdoc-none">Not answered</span>}
      </div>
      {note && <p className="pdoc-note"><b>They wrote</b> {note}</p>}
      {place && <span className={`pdoc-place is-${place.tone}`}>{place.text}</span>}
    </li>
  )
}

function ExampleBlock({ items }) {
  const sites = [...new Set(items.map((item) => item.example).filter(Boolean))]
  const verdict = (item) => {
    const pick = (item.picked ?? [])[0] || ''
    if (/^yes\b/i.test(pick)) return 'yes'
    if (/^no\b/i.test(pick)) return 'no'
    return 'open'
  }
  return (
    <section className="pdoc-card pdoc-example">
      <h3>From the website they pointed to <small>{sites.join(', ')}</small></h3>
      <p className="pdoc-lead">Only what the client said yes to goes into the build.</p>
      <ul>
        {items.map((item) => {
          const tone = verdict(item)
          return (
            <li key={item.question} className={`is-${tone}`}>
              <b>{tone === 'yes' ? 'Yes' : tone === 'no' ? 'No' : (item.picked ?? [])[0] || 'No answer'}</b>
              <span>{item.question}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// One page of the website: a tab with its name, a still picture of the mockup, and what each numbered part is for.
function PageSheet({ page, index, pages, name, domain, theirs, drawSection }) {
  const total = pages.length
  const wanted = page.sections.filter((section) => section.wants).length
  return (
    <section className="pdoc-sheet">
      <div className="pdoc-tab"><b>Page {index + 1}</b> of {total} · {page.name}</div>
      <div className="pdoc-sheet-body">
        <p className="pdoc-lead">
          {page.sections.length} {page.sections.length === 1 ? 'part' : 'parts'}, top to bottom.
          {wanted > 0 ? ` ${wanted === page.sections.length ? (wanted === 1 ? 'It comes' : 'All of them come') : `${wanted} of them ${wanted === 1 ? 'comes' : 'come'}`} straight from what the client asked for.` : ' Laid out from their answers.'}
        </p>
        <Shot label={`Picture of the ${page.name} page`}>
          <div className={`mk-window${theirs ? ' is-themed' : ''}`} data-corners={theirs?.design.corners} style={theirs ? designStyle(theirs.design, '--t') : undefined}>
            <div className="mk-chrome"><i /><i /><i /><span>https://{domain}/{index ? page.name.toLowerCase().replace(/\s+/g, '-') : ''}</span></div>
            <nav className="mk-nav">
              <span className="mk-logo">{name || 'Your business'}</span>
              <span>{pages.map((each) => <span key={each} className={each === page.name ? 'is-here' : ''}>{each}</span>)}</span>
            </nav>
            {page.sections.map((section, i) => (
              <div key={i} className={`mk-section mk-${section.type}-block${section.wants ? ' is-wanted' : ''}`}>
                <span className="mk-num" aria-hidden="true">{i + 1}</span>
                {drawSection(section)}
              </div>
            ))}
            <footer className="mk-foot"><b>{name || 'Your business'}</b></footer>
          </div>
        </Shot>
        <ol className="pdoc-parts">
          {page.sections.map((section, i) => (
            <li key={i} className={section.wants ? 'is-wanted' : ''}>
              <span className="pdoc-part-num">{i + 1}</span>
              <div>
                <strong>{section.title || section.type}</strong>
                {section.items.length > 0 && <p className="pdoc-part-items">{section.items.join(' · ')}</p>}
                {section.wants && <p className="pdoc-wants"><b>Client wants</b> {section.wants}</p>}
                {section.note && <p className="pdoc-how"><b>How</b> {section.note}</p>}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export default function ProjectDoc({ entry, plan, name, domain, drawSection, onClose }) {
  const closeRef = useRef(null)
  const [copied, setCopied] = useState(false)
  const theirs = pickedDesign(entry.answers)
  const checks = plan.checks ?? []
  const { example, groups } = groupAnswers(entry.answers)
  const answered = entry.answers.filter(isAnswered).length
  const hero = plan.pages[0]?.sections.find((section) => section.type === 'hero')
  const placed = checks.filter((check) => check.state === 'shown' || check.state === 'todo').length

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  // The saved PDF is named after the client, not after the app.
  function print() {
    const title = document.title
    document.title = `${name || 'Client'} - website project brief`
    const restore = () => {
      document.title = title
      window.removeEventListener('afterprint', restore)
    }
    window.addEventListener('afterprint', restore)
    window.print()
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(docText({ name, entry, plan, theirs }))
      setCopied(true)
      setTimeout(() => setCopied(false), 2400)
    } catch {
      setCopied(false)
    }
  }

  return createPortal(
    <div className="pdoc-layer" role="dialog" aria-modal="true" aria-label={`Project document for ${name || 'the client'}`} data-lenis-prevent>
      <div className="pdoc-bar">
        <span>Project document</span>
        <div>
          <button type="button" className="send-quiet" onClick={copy}>{copied ? 'Copied' : 'Copy as text'}</button>
          <button type="button" className="send-primary" onClick={print}>Print or save as PDF</button>
          <button ref={closeRef} type="button" className="answer-close" onClick={onClose} aria-label="Close the document">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          </button>
        </div>
      </div>

      <article className="pdoc">
        <header className="pdoc-cover">
          <img className="pdoc-wordmark" src={wordmark} width="438" height="56" alt="BriefReady" />
          <p className="pdoc-kicker">Website project brief</p>
          <h1>{name || 'Your client'}</h1>
          <p className="pdoc-meta">
            Prepared {longDate()}
            {entry.created ? ` · Answers received ${longDate(entry.created)}` : ''}
            {` · ${answered} of ${entry.answers.length} questions answered`}
          </p>
        </header>

        <section className="pdoc-glance">
          <div className="pdoc-card">
            <small>Main action</small>
            <strong>{hero?.items[0] || 'Not chosen yet'}</strong>
            <p>The one thing every visitor should be able to do.</p>
          </div>
          <div className="pdoc-card">
            <small>Pages</small>
            <strong>{plan.pages.length}</strong>
            <p>{plan.pages.map((page) => page.name).join(' · ')}</p>
          </div>
          <div className="pdoc-card pdoc-look">
            <small>Look they chose</small>
            {theirs ? (
              <>
                <strong>{theirs.label}</strong>
                <span className="pdoc-swatches">
                  {[['Background', theirs.design.bg], ['Text', theirs.design.ink], ['Accent', theirs.design.accent]].map(([label, colour]) => (
                    <span key={label}><i style={{ background: colour }} />{label} <code>{colour}</code></span>
                  ))}
                </span>
                <p>{FONT_NAMES[theirs.design.font] || 'Clean'} headings</p>
              </>
            ) : (
              <>
                <strong>Not chosen</strong>
                <p>Pictures below are a grey layout.</p>
              </>
            )}
          </div>
          <div className="pdoc-card">
            <small>Answers placed</small>
            <strong>{checks.length ? `${placed} of ${checks.length}` : answered}</strong>
            <p>{plan.ask.length ? `${plan.ask.length} still to ask` : 'Nothing left to ask'}</p>
          </div>
        </section>

        <h2 className="pdoc-h2"><span>1</span> What the client told us</h2>
        {example.length > 0 && <ExampleBlock items={example} />}
        <div className="pdoc-groups">
          {groups.map((group) => (
            <section key={group.title} className="pdoc-card pdoc-group">
              <h3>{group.title}</h3>
              <ul>{group.items.map((item) => <AnswerRow key={item.question} item={item} checks={checks} />)}</ul>
            </section>
          ))}
        </div>

        <h2 className="pdoc-h2 is-pages"><span>2</span> The website, page by page</h2>
        <p className="pdoc-lead">A layout to build from, not the final design. Numbers on each picture match the notes under it.</p>
        {plan.pages.map((page, i) => (
          <PageSheet key={page.name} page={page} index={i} pages={plan.pages.map((each) => each.name)} name={name} domain={domain} theirs={theirs} drawSection={drawSection} />
        ))}

        <h2 className="pdoc-h2"><span>3</span> What to build</h2>
        <section className="pdoc-card">
          <ul className="pdoc-build">{plan.build.map((item) => <li key={item}><i aria-hidden="true" />{item}</li>)}</ul>
        </section>

        {plan.ask.length > 0 && (
          <>
            <h2 className="pdoc-h2"><span>4</span> Still to ask the client</h2>
            <section className="pdoc-card pdoc-ask">
              <ol>{plan.ask.map((item) => <li key={item}>{item}</li>)}</ol>
            </section>
          </>
        )}

        <footer className="pdoc-foot">Made with BriefReady from the client’s own answers. The pictures are a layout, not the final design.</footer>
      </article>
    </div>,
    document.body,
  )
}
