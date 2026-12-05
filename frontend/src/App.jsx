import { useState } from 'react'

const API_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000'

// Splits the message so that every vague word can be highlighted in place.
function highlight(text, words) {
  if (!words.length) return text
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const parts = text.split(new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi'))
  return parts.map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))
}

function List({ items }) {
  if (!items.length) return <p className="none">Nothing here.</p>
  return (
    <ul>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

function Result({ result, message }) {
  const { items, missing, vague_words, brief, deliverables, questions } = result
  return (
    <section aria-label="Review result">
      <h2 className="readiness">{result.readiness}</h2>
      <p className="message">{highlight(message, vague_words.map((v) => v.word))}</p>

      <div className="columns">
        <div>
          <h3>What they said</h3>
          <ul>
            {items.map((item) => (
              <li key={item.point}>
                <strong>{item.point}</strong>
                <span className={`status ${item.status}`}>{item.status}</span>
                <q>{item.quote}</q>
              </li>
            ))}
          </ul>
          {result.dropped_count > 0 && (
            <p className="none">Points dropped: {result.dropped_count}</p>
          )}
        </div>

        <div>
          <h3>What is missing</h3>
          <List items={missing} />
          <h4>Vague words</h4>
          <ul>
            {vague_words.map((v) => (
              <li key={v.word}>
                <mark>{v.word}</mark>
                <p>{v.question}</p>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3>Questions to send</h3>
          <ul>
            {questions.map((q) => (
              <li key={q.gap}>
                <strong>{q.text}</strong>
                <span className="status unclear">{q.tag}</span>
                <p>{q.reason}</p>
              </li>
            ))}
          </ul>
          <h4>Confirmed so far</h4>
          <List items={brief.confirmed} />
          <h4>To be confirmed</h4>
          <List items={brief.to_be_confirmed} />
          <h4>Deliverables</h4>
          <List items={deliverables} />
        </div>
      </div>
    </section>
  )
}

export default function App() {
  const [text, setText] = useState('')
  const [review, setReview] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setLoading(true)
    setError('')
    setReview(null)
    try {
      const response = await fetch(`${API_URL}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      if (!response.ok) throw new Error(`The server answered with error ${response.status}.`)
      setReview({ result: await response.json(), message: text })
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Could not reach the server. Check that the backend is running, then try again.'
          : `${err.message} Try again.`,
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <main>
      <h1>BriefReady</h1>
      <p className="lead">Paste a client's message to see what is agreed and what to ask next.</p>
      <form onSubmit={handleSubmit}>
        <label htmlFor="message">Client message</label>
        <textarea
          id="message"
          rows="6"
          maxLength={8000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="I need a website, make it modern and quickly"
        />
        <button disabled={loading || !text.trim()}>
          {loading ? 'Reviewing…' : 'Review message'}
        </button>
      </form>
      {error && <p role="alert" className="error">{error}</p>}
      {review && <Result {...review} />}
    </main>
  )
}
