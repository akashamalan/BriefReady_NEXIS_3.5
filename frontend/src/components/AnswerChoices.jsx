// The choice buttons and drawings. The client taps them; the designer sees the same ones, read only.
import Wireframe from '@/components/Wireframe'

export function Mark({ box }) {
  return (
    <span className={`answer-mark${box ? ' is-box' : ''}`} aria-hidden="true">
      <svg width="10" height="10" viewBox="0 0 10 10">
        <path d="M2 5.2L4.2 7.4L8 3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

export function Option({ picture, selected, multi, suggested, sketch, business, onClick, readOnly, children }) {
  const role = multi ? 'checkbox' : 'radio'
  if (!picture) {
    return (
      <button type="button" role={role} aria-checked={selected} disabled={readOnly} className={`answer-chip${selected ? ' is-picked' : ''}`} onClick={onClick}>
        <Mark box={multi} />
        <span>{children}</span>
        {suggested && <small className="answer-tip">Suggested</small>}
      </button>
    )
  }
  return (
    <button type="button" role={role} aria-checked={selected} disabled={readOnly} className={`answer-picture${selected ? ' is-picked' : ''}`} onClick={onClick}>
      {sketch ? (
        <Wireframe blocks={sketch.blocks} look={sketch.look} design={sketch.design} name={business} />
      ) : (
        <span className="answer-picture-blank" aria-hidden="true">
          {/not sure|example/i.test(children) ? 'We will show you examples' : 'Tell us in a note'}
        </span>
      )}
      <span className="answer-picture-label">
        <Mark box={multi} />
        <span>{children}</span>
      </span>
      {suggested && <small className="answer-tip is-over">Suggested</small>}
    </button>
  )
}
