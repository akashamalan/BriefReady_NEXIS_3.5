import { useLayoutEffect, useRef } from 'react'
import { isEdited, line } from '@/lib/brief'

// A line of text that can be typed into and grows to fit.
export function EditLine({ value, onChange, label, placeholder, autoFocus }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const box = ref.current
    box.style.height = 'auto'
    box.style.height = `${box.scrollHeight}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      className="edit-line"
      rows={1}
      maxLength={300}
      value={value}
      aria-label={label}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onChange={(event) => onChange(event.target.value.replace(/\n/g, ' '))}
    />
  )
}

export function RemoveButton({ label, onClick }) {
  return (
    <button type="button" className="edit-remove" aria-label={label} title={label} onClick={onClick}>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </button>
  )
}

function Lines({ title, note, items, empty, addLabel, checkable, onChange }) {
  const update = (id, patch) => onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  return (
    <section className="brief-section">
      <h4>{title}</h4>
      {note && <p className="review-none">{note}</p>}
      {items.length ? (
        <ul>
          {items.map((item, i) => (
            <li key={item.id}>
              {checkable && (
                <input type="checkbox" checked={item.done} aria-label={`Done: ${item.text}`} onChange={(event) => update(item.id, { done: event.target.checked })} />
              )}
              <EditLine value={item.text} label={`${title}, line ${i + 1}`} autoFocus={!item.original && !item.text} onChange={(text) => update(item.id, { text })} />
              {!addLabel && isEdited(item) && <small className="edit-mark">Edited</small>}
              <RemoveButton label={`Remove line ${i + 1} from ${title}`} onClick={() => onChange(items.filter((other) => other.id !== item.id))} />
            </li>
          ))}
        </ul>
      ) : <p className="review-none">{empty}</p>}
      {addLabel && <button type="button" className="edit-add" onClick={() => onChange([...items, line('')])}>{addLabel}</button>}
    </section>
  )
}

export default function BriefEditor({ brief, notMentioned, onChange, onCopy, onDownload }) {
  const set = (key) => (items) => onChange({ ...brief, [key]: items })
  return (
    <section className="brief-editor" aria-label="Editable brief">
      <header>
        <div>
          <h3>Your brief</h3>
          <p className="review-none">Click any line to change it.</p>
        </div>
        <button type="button" className="send-primary" onClick={onCopy}>Copy brief</button>
        <button type="button" className="send-quiet" onClick={onDownload}>Download</button>
      </header>
      <div className="brief-grid">
        <Lines title="Confirmed by the client" items={brief.confirmed} empty="Nothing is confirmed yet." onChange={set('confirmed')} />
        <Lines title="To be confirmed" items={brief.toConfirm} empty="Nothing left to confirm." addLabel="Add item" onChange={set('toConfirm')} />
        <Lines title="Deliverables checklist" items={brief.checklist} empty="None confirmed yet." addLabel="Add deliverable" checkable onChange={set('checklist')} />
        <Lines title="My assumptions" note="Your own guesses. They are copied under a “not confirmed” heading." items={brief.assumptions} empty="None." addLabel="Add assumption" onChange={set('assumptions')} />
      </div>
      {notMentioned.length > 0 && (
        <p className="review-none">Not mentioned in the message, so not assumed: {notMentioned.join(' · ')}</p>
      )}
    </section>
  )
}
