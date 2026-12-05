export default function DropOverlay({ full }) {
  return (
    <div className="drop-overlay" aria-hidden="true">
      <span className="drop-icon">
        <svg width="22" height="22" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 18V5M8.5 10.5L14 5l5.5 5.5" />
          <path d="M5 17v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4" />
        </svg>
      </span>
      <strong>{full ? 'You have added the most screenshots allowed' : 'Drop screenshots here'}</strong>
      <span>The words in them are copied into the message.</span>
    </div>
  )
}
