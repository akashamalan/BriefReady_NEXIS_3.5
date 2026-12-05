const STATUS_TEXT = {
  queued: 'Waiting to be read',
  reading: 'Reading the words in this image',
  done: 'Text added to the message',
  empty: 'No words found in this image',
  failed: 'Could not read this image. Click to try again',
}

export default function MessageImages({ images, onRetry, onRemove }) {
  if (!images.length) return null

  return (
    <ul className="message-images" aria-label="Added images">
      {images.map((image, i) => (
        <li key={image.id} className={`thumb is-${image.status}`}>
          <button
            type="button"
            className="thumb-image"
            title={image.error || STATUS_TEXT[image.status]}
            aria-label={`Image ${i + 1}: ${image.error || STATUS_TEXT[image.status]}`}
            disabled={image.status !== 'failed'}
            onClick={() => onRetry(image.id)}
          >
            <img src={image.preview} alt="" />
            {['reading', 'queued'].includes(image.status) && <span className="thumb-loading" aria-hidden="true" />}
            {!['reading', 'queued'].includes(image.status) && <span className="thumb-badge" aria-hidden="true" />}
          </button>
          <button type="button" className="thumb-remove" aria-label={`Remove image ${i + 1}`} onClick={() => onRemove(image.id)}>
            <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
              <path d="M1 1L7 7M7 1L1 7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        </li>
      ))}
    </ul>
  )
}
