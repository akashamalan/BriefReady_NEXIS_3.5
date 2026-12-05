const STATUS_TEXT = {
  ready: 'Read when you press Review',
  reading: 'Reading…',
  done: 'Read',
  empty: 'Nothing to read in this file',
  failed: 'Could not be read',
}

export default function MessageImages({ images, onRemove }) {
  if (!images.length) return null

  return (
    <ul className="message-images" aria-label="Attached files">
      {images.map((item, i) => {
        const label = `${item.kind === 'pdf' ? item.name : `Image ${i + 1}`}: ${item.error || STATUS_TEXT[item.status]}`
        return (
          <li key={item.id} className={`thumb is-${item.status}${item.kind === 'pdf' ? ' is-pdf' : ''}`}>
            <span className="thumb-image" title={label} aria-label={label} role="img">
              {item.kind === 'pdf' ? (
                <span className="thumb-file" aria-hidden="true">
                  <b>PDF</b>
                  <small>{item.name.replace(/\.pdf$/i, '')}</small>
                </span>
              ) : (
                <img src={item.preview} alt="" />
              )}
              {item.status === 'reading' && <span className="thumb-loading" aria-hidden="true" />}
              {['done', 'empty', 'failed'].includes(item.status) && <span className="thumb-badge" aria-hidden="true" />}
            </span>
            <button type="button" className="thumb-remove" aria-label={`Remove ${item.kind === 'pdf' ? item.name : `image ${i + 1}`}`} onClick={() => onRemove(item.id)}>
              <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
                <path d="M1 1L7 7M7 1L1 7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
