import { useInView } from '@/hooks/useInView'
import VariableProximity from '@/components/motion/VariableProximity'

function PasteVisual() {
  return (
    <div className="step-visual paste-visual" aria-hidden="true">
      <span className="bubble">Need a modern site quickly for our café 🙂</span>
      <span className="bubble is-short">Menu + photos please</span>
      <span className="shots">
        <i /><i /><i />
      </span>
    </div>
  )
}

function ReviewVisual() {
  return (
    <div className="step-visual review-visual" aria-hidden="true">
      <span className="row tone-confirmed"><b />A website<em>“site”</em></span>
      <span className="row tone-unclear"><b />Style<em>“modern”</em></span>
      <span className="row tone-unclear"><b />Deadline<em>“quickly”</em></span>
      <span className="row tone-missing"><b />Pages, features, content</span>
    </div>
  )
}

function ClarifyVisual() {
  return (
    <div className="step-visual clarify-visual" aria-hidden="true">
      <span className="question"><small>Blocker</small>Which pages do you need?</span>
      <span className="question"><small>Blocker</small>When must it go live?</span>
      <span className="question is-faint"><small>Important</small>Who writes the text?</span>
    </div>
  )
}

const STEPS = [
  {
    title: 'Paste',
    text: 'Add the message as your client sent it. Typed, pasted, or as screenshots of the chat.',
    Visual: PasteVisual,
  },
  {
    title: 'Review',
    text: 'See what is confirmed, what is unclear and which of 10 key decisions are missing. Each point quotes your client.',
    Visual: ReviewVisual,
  },
  {
    title: 'Clarify',
    text: 'Get the questions to send, most urgent first, and a brief built only from confirmed facts.',
    Visual: ClarifyVisual,
  },
]

const PROMISES = [
  {
    title: 'Messages are not kept',
    text: 'Reviews (with the message and brief) and client answers are kept 30 days in your private inbox, then deleted. The questions in a client link are kept 30 days too. Screenshots and PDFs are not stored.',
    icon: <path d="M6 10V7a6 6 0 0 1 12 0v3M5 10h14v10H5z" />,
  },
  {
    title: 'Read only to review',
    text: 'Text, screenshots and PDFs go to Groq to be read. If Groq is busy, to Google Gemini or OpenRouter, whose free services may keep and use them. The kind of business, such as “aquarium shop”, is searched on the web.',
    icon: <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />,
  },
  {
    title: 'Maps facts are marked',
    text: 'Business details from Google Maps stay labelled as not confirmed.',
    icon: <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />,
  },
  {
    title: 'You send, not us',
    text: 'Nothing goes to your client. You choose what to send.',
    icon: <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />,
  },
]

export default function InfoSections() {
  const [stepsRef, stepsInView] = useInView()
  const [privacyRef, privacyInView] = useInView()

  return (
    <div className="info">
      <section id="how-it-works" className="info-section" aria-labelledby="how-title">
        <div className="info-heading">
          <VariableProximity as="h2" id="how-title" className="info-title" text="How it works" />
          <p className="info-lead">Three steps from a vague request to a clear brief.</p>
        </div>
        <ol className={`steps${stepsInView ? ' is-in' : ''}`} ref={stepsRef}>
          {STEPS.map(({ title, text, Visual }, i) => (
            <li key={title} className="step-card" style={{ '--delay': `${i * 120}ms` }}>
              <Visual />
              <div className="step-copy">
                <span className="step-number" aria-hidden="true">{i + 1}</span>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="privacy" className="info-section" aria-labelledby="privacy-title">
        <div className={`privacy-card${privacyInView ? ' is-in' : ''}`} ref={privacyRef}>
          <div className="privacy-intro">
            <VariableProximity as="h2" id="privacy-title" className="info-title" text="Privacy" />
            <p>BriefReady uses your client’s words only to build your review.</p>
          </div>
          <ul className="promises">
            {PROMISES.map(({ title, text, icon }, i) => (
              <li key={title} style={{ '--delay': `${i * 90}ms` }}>
                <span className="promise-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    {icon}
                  </svg>
                </span>
                <strong>{title}</strong>
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  )
}
