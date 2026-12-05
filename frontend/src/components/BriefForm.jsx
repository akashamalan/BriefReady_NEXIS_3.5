import { useEffect, useRef, useState } from 'react'
import mapsPin from '@/assets/google-maps-pin.svg'
import Select from '@/components/Select'
import MessageImages from '@/components/MessageImages'
import DropOverlay from '@/components/DropOverlay'
import { useDropZone } from '@/hooks/useDropZone'
import { useToast } from '@/lib/toast'
import { CLIENT_TYPES, PRESENCE } from '@/lib/businessTypes'
import { readImageText } from '@/lib/api'
import { imagesFrom, shrinkImage } from '@/lib/images'

const CLIENT_TYPE_LABELS = CLIENT_TYPES.map((type) => type.label)
const MAX_IMAGES = 8

let nextImageId = 0

function readingSummary(images) {
  const reading = images.filter((image) => image.status === 'reading' || image.status === 'queued').length
  if (reading) return `Reading ${reading} ${reading === 1 ? 'image' : 'images'}…`
  const failed = images.filter((image) => image.status === 'failed').length
  if (failed) return `${failed} ${failed === 1 ? 'image' : 'images'} could not be read. Click it to try again.`
  return 'Text from your images is in the message. Check it before you review.'
}

export default function BriefForm({ form, setForm, onSubmit, onOpenMaps, onClearBusiness, loading }) {
  const [images, setImages] = useState([])
  const toast = useToast()
  const fileInputRef = useRef(null)
  const queueRef = useRef(Promise.resolve())
  const removedRef = useRef(new Set())
  const imagesRef = useRef(images)

  useEffect(() => {
    imagesRef.current = images
  }, [images])

  useEffect(() => () => imagesRef.current.forEach((image) => URL.revokeObjectURL(image.preview)), [])

  const update = (key) => (value) => setForm((current) => ({ ...current, [key]: value }))
  const patchImage = (id, patch) => setImages((current) => current.map((image) => (image.id === id ? { ...image, ...patch } : image)))

  function appendText(text) {
    setForm((current) => ({ ...current, text: current.text.trim() ? `${current.text.trimEnd()}\n\n${text}` : text }))
  }

  async function readImage(id, file) {
    if (removedRef.current.has(id)) return
    patchImage(id, { status: 'reading', error: '' })
    try {
      const text = await readImageText(await shrinkImage(file))
      if (text) appendText(text)
      patchImage(id, { status: text ? 'done' : 'empty' })
    } catch (error) {
      patchImage(id, { status: 'failed', error: error.message })
      toast({ tone: 'error', title: 'A screenshot could not be read.', description: `${error.message} Click the red image to try again.` })
    }
  }

  function queueRead(id, file) {
    patchImage(id, { status: 'queued', error: '' })
    queueRef.current = queueRef.current.then(() => readImage(id, file))
  }

  function addImages(files) {
    const room = MAX_IMAGES - imagesRef.current.length
    const added = imagesFrom(files)
      .slice(0, Math.max(0, room))
      .map((file) => ({ id: ++nextImageId, file, preview: URL.createObjectURL(file), status: 'queued', error: '' }))
    if (!added.length) return
    setImages((current) => [...current, ...added])
    added.forEach((image) => queueRead(image.id, image.file))
  }

  function removeImage(id) {
    removedRef.current.add(id)
    setImages((current) => {
      const gone = current.find((image) => image.id === id)
      if (gone) URL.revokeObjectURL(gone.preview)
      return current.filter((image) => image.id !== id)
    })
  }

  function retryImage(id) {
    const image = images.find((item) => item.id === id)
    if (image) queueRead(id, image.file)
  }

  function handlePaste(event) {
    const pasted = imagesFrom(event.clipboardData?.files)
    if (!pasted.length) return
    event.preventDefault()
    addImages(pasted)
  }

  const stillReading = images.some((image) => image.status === 'reading' || image.status === 'queued')
  const [dropping, dropHandlers] = useDropZone(addImages)

  return (
    <form className="card brief-form" onSubmit={onSubmit} aria-busy={loading}>
      <label className="card-title" htmlFor="message">Client’s message</label>
      <div className={`message-box${dropping ? ' is-dropping' : ''}`} {...dropHandlers}>
        <textarea
          id="message"
          maxLength={3000}
          value={form.text}
          onChange={(event) => update('text')(event.target.value)}
          onPaste={handlePaste}
          placeholder="Paste the full message here, just as your client sent it..."
          aria-describedby="message-hint"
        />
        <div className="message-tools">
          <button
            type="button"
            className="add-button"
            onClick={() => fileInputRef.current.click()}
            disabled={images.length >= MAX_IMAGES}
            aria-label="Add screenshots of the conversation"
            title="Add screenshots of the conversation"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M7 1V13M1 7H13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
          <MessageImages images={images} onRetry={retryImage} onRemove={removeImage} />
        </div>
        {dropping && <DropOverlay full={images.length >= MAX_IMAGES} />}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          hidden
          onChange={(event) => {
            addImages(event.target.files)
            event.target.value = ''
          }}
        />
      </div>
      <p className="hint" id="message-hint" aria-live="polite">
        {images.length
          ? readingSummary(images)
          : 'Type, paste, or add screenshots of the chat. Keep the original wording.'}
      </p>

      <div className="business-row">
        <div>
          <h2 className="section-title">Business details</h2>
          <p className="hint">Enter details manually, or find your client’s business.</p>
        </div>
        <button type="button" className="maps-button" onClick={onOpenMaps}>
          <img src={mapsPin} width="20" height="29" alt="" />
          <span>
            <strong>Google Maps</strong>
            <small>Find a business</small>
          </span>
          <svg width="7" height="12" viewBox="0 0 7 12" aria-hidden="true">
            <path d="M1 1L6 6L1 11" stroke="#5F6368" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </svg>
        </button>
      </div>

      {form.business && (
        <div className="maps-business">
          <div>
            <strong>{form.business.name}</strong>
            <span>{[form.business.category, form.business.address].filter(Boolean).join(' · ')}</span>
            {(form.business.website || form.business.phone) && (
              <span>{[form.business.website, form.business.phone].filter(Boolean).join(' · ')}</span>
            )}
            {form.business.rating != null && (
              <span>
                {`★ ${form.business.rating.toFixed(1)}`}
                {form.business.ratingCount ? ` from ${form.business.ratingCount.toLocaleString()} reviews` : ''}
                {form.business.reviews?.length ? ` · the AI will read ${form.business.reviews.length} of them` : ''}
              </span>
            )}
          </div>
          <p className="maps-note">From Maps, not confirmed</p>
          <button type="button" className="text-button" onClick={onClearBusiness}>Remove</button>
        </div>
      )}

      <div className="field-row">
        <Select
          label="Client type"
          placeholder="Choose a type"
          value={form.clientType}
          options={CLIENT_TYPE_LABELS}
          onChange={update('clientType')}
        />
        <Select
          label="Business presence"
          placeholder="Choose where they sell"
          value={form.presence}
          options={PRESENCE}
          onChange={update('presence')}
        />
      </div>

      <div className="form-footer">
        <p className="hint">Only confirmed facts go into your brief.</p>
        <button className="review-button" disabled={loading || stillReading}>
          {loading ? 'Reviewing…' : stillReading ? 'Reading images…' : 'Review'}
          {!loading && !stillReading && (
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </button>
      </div>
    </form>
  )
}
