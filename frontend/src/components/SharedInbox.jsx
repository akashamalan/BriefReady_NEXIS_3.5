import { useCallback, useEffect, useState } from 'react'
import wordmark from '@/assets/briefready-wordmark.svg'
import { deleteSaved, readInbox, readSaved } from '@/lib/api'

function when(seconds) {
  return new Date(seconds * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

function CopyButton({ text, label }) {
  const [state, setState] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setState('Copied')
    } catch {
      setState('Could not copy')
    }
    setTimeout(() => setState(''), 2000)
  }
  return <button type="button" className="send-quiet" onClick={copy}>{state || label}</button>
}

function answersText(entry) {
  return entry.answers.map((pair, i) => `${i + 1}. ${pair.question}\n   ${pair.answer || 'Not answered'}`).join('\n')
}

export default function SharedInbox({ secret }) {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(() => {
    Promise.all([readSaved(secret), readInbox(secret)])
      .then(([reviews, answers]) => {
        setData({ reviews, answers: [...answers].sort((a, b) => b.created - a.created) })
        setFailed(false)
      })
      .catch(() => setFailed(true))
  }, [secret])

  useEffect(() => load(), [load])

  async function remove(id) {
    if (!window.confirm('Delete this saved review? This cannot be undone.')) return
    try {
      await deleteSaved(secret, id)
      load()
    } catch {
      setFailed(true)
    }
  }

  return (
    <main className="shared-inbox">
      <header>
        <img src={wordmark} width="219" height="28" alt="BriefReady" />
        <h1>Private inbox</h1>
        <p>Anyone with this page’s link can read it, so share it only with people you trust. Entries are deleted after 30 days.</p>
        <button type="button" className="send-primary" onClick={load}>Refresh</button>
      </header>

      {failed && <p className="card" role="alert">Could not reach the server. Check your internet, then press Refresh.</p>}
      {!data && !failed && <p className="card">Loading…</p>}

      {data && (
        <>
          <h2>Client answers</h2>
          {data.answers.length === 0 && <p className="card">No answers yet.</p>}
          {data.answers.map((entry) => (
            <article className="card" key={entry.id}>
              <h3>{entry.business || 'Your client'}</h3>
              <small>{when(entry.created)}</small>
              <ol>
                {entry.answers.map((pair, i) => (
                  <li key={i}>{pair.question}<b>{pair.answer || 'Not answered'}</b></li>
                ))}
              </ol>
              <div className="send-actions"><CopyButton text={answersText(entry)} label="Copy answers" /></div>
            </article>
          ))}

          <h2>Saved reviews</h2>
          {data.reviews.length === 0 && <p className="card">No saved reviews yet.</p>}
          {data.reviews.map((review) => (
            <article className="card" key={review.id}>
              <h3>{review.business || 'Untitled review'}</h3>
              <small>{when(review.updated)}</small>
              <details>
                <summary>Client’s message</summary>
                <pre>{review.message}</pre>
              </details>
              <details>
                <summary>Brief</summary>
                <pre>{review.brief}</pre>
              </details>
              <details>
                <summary>{review.questions.length} questions</summary>
                <ol>{review.questions.map((question, i) => <li key={i}>{question}</li>)}</ol>
              </details>
              <div className="send-actions">
                <CopyButton text={review.brief} label="Copy brief" />
                <button type="button" className="send-quiet" onClick={() => remove(review.id)}>Delete</button>
              </div>
            </article>
          ))}
        </>
      )}
    </main>
  )
}
