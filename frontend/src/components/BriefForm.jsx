import { useEffect, useRef, useState } from 'react'
import mapsPin from '@/assets/google-maps-pin.svg'
import Select from '@/components/Select'
import MessageImages from '@/components/MessageImages'
import DropOverlay from '@/components/DropOverlay'
import { useDropZone } from '@/hooks/useDropZone'
import { useToast } from '@/lib/toast'
import { CLIENT_TYPES, PRESENCE } from '@/lib/businessTypes'
import { readFileText, readImageText } from '@/lib/api'
import { filesFrom, readAsDataUrl, shrinkImage } from '@/lib/images'

const CLIENT_TYPE_LABELS = CLIENT_TYPES.map((type) => type.label)
const MAX_FILES = 8
const MAX_PDF_BYTES = 3_000_000

let nextFileId = 0

function filesSummary(files) {
  const failed = files.filter((file) => file.status === 'failed').length
  if (failed) return `${failed} ${failed === 1 ? 'file' : 'files'} could not be read. Remove it, or press Review to try again.`
  const pdfs = files.filter((file) => file.kind === 'pdf').length
  const images = files.length - pdfs
  const parts = [images && `${images} ${images === 1 ? 'image' : 'images'}`, pdfs && `${pdfs} ${pdfs === 1 ? 'PDF' : 'PDFs'}`].filter(Boolean)
  return `${parts.join(' and ')} attached. They are read when you press Review.`
}

export default function BriefForm({ form, setForm, onSubmit, onOpenMaps, onClearBusiness, loading }) {
  const [files, setFiles] = useState([])
  const [reading, setReading] = useState(false)
  const toast = useToast()
  const fileInputRef = useRef(null)
  const filesRef = useRef(files)

  useEffect(() => {
    filesRef.current = files
  }, [files])

  useEffect(() => () => filesRef.current.forEach((file) => file.preview && URL.revokeObjectURL(file.preview)), [])

  const update = (key) => (value) => setForm((current) => ({ ...current, [key]: value, auto: { ...current.auto, [key]: false } }))
  const patchFile = (id, patch) => setFiles((current) => current.map((file) => (file.id === id ? { ...file, ...patch } : file)))

  function addFiles(list) {
    const room = MAX_FILES - filesRef.current.length
    const picked = filesFrom(list)
    const tooBig = picked.filter((file) => file.type === 'application/pdf' && file.size > MAX_PDF_BYTES)
    if (tooBig.length) toast({ tone: 'error', title: 'That PDF is too large', description: 'Keep PDFs under 3 MB.' })
    const added = picked
      .filter((file) => !tooBig.includes(file))
      .slice(0, Math.max(0, room))
      .map((file) => {
        const pdf = file.type === 'application/pdf'
        return { id: ++nextFileId, file, kind: pdf ? 'pdf' : 'image', name: file.name, preview: pdf ? '' : URL.createObjectURL(file), status: 'ready', text: '', error: '' }
      })
    if (added.length) setFiles((current) => [...current, ...added])
  }

  function removeFile(id) {
    setFiles((current) => {
      const gone = current.find((file) => file.id === id)
      if (gone?.preview) URL.revokeObjectURL(gone.preview)
      return current.filter((file) => file.id !== id)
    })
  }

  async function readOne(item) {
    patchFile(item.id, { status: 'reading', error: '' })
    try {
      const text = item.kind === 'pdf' ? await readFileText(await readAsDataUrl(item.file)) : await readImageText(await shrinkImage(item.file))
      patchFile(item.id, { status: text ? 'done' : 'empty', text })
      return text
    } catch (error) {
      patchFile(item.id, { status: 'failed', error: error.message })
      toast({ tone: 'error', title: `${item.kind === 'pdf' ? item.name : 'An image'} could not be read`, description: error.message })
      return ''
    }
  }

  // Set on the first click, before the page redraws, so a double click sends one review, not two.
  const submitting = useRef(false)

  async function submit(event) {
    event.preventDefault()
    if (loading || reading || submitting.current) return
    submitting.current = true
    try {
      await sendReview()
    } finally {
      submitting.current = false
    }
  }

  async function sendReview() {
    const current = filesRef.current
    let imageCount = 0
    const named = current.map((item) => ({ item, name: item.kind === 'pdf' ? item.name : `image ${++imageCount}` }))
    setReading(named.some(({ item }) => item.status !== 'done' && item.status !== 'empty'))
    const attachments = []
    for (const { item, name } of named) {
      const text = item.status === 'done' ? item.text : item.status === 'empty' ? '' : await readOne(item)
      if (text) attachments.push({ name, text: text.slice(0, 6000) })
    }
    setReading(false)
    await onSubmit(attachments, current.length)
  }

  function handlePaste(event) {
    const pasted = filesFrom(event.clipboardData?.files)
    if (!pasted.length) return
    event.preventDefault()
    addFiles(pasted)
  }

  const [dropping, dropHandlers] = useDropZone(addFiles)

  return (
    <form className="card brief-form" onSubmit={submit} aria-busy={loading || reading}>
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
            disabled={files.length >= MAX_FILES}
            aria-label="Add screenshots, images or PDFs"
            title="Add screenshots, images or PDFs"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M7 1V13M1 7H13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
          <MessageImages images={files} onRemove={removeFile} />
        </div>
        {dropping && <DropOverlay full={files.length >= MAX_FILES} />}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
          multiple
          hidden
          onChange={(event) => {
            addFiles(event.target.files)
            event.target.value = ''
          }}
        />
      </div>
      <p className="hint" id="message-hint" aria-live="polite">
        {reading
          ? 'Reading your files…'
          : files.length
            ? filesSummary(files)
            : 'Type or paste the message. Add chat screenshots, images or PDFs with the + button.'}
      </p>

      <div className="business-row">
        <div>
          <h2 className="section-title">Business details</h2>
          <p className="hint">Enter details manually, or find your client’s business.</p>
        </div>
        <button type="button" className={`maps-button${form.business ? ' is-set' : ''}`} onClick={onOpenMaps}>
          <img src={mapsPin} width="20" height="29" alt="" />
          <span>
            <strong>{form.business ? 'Business added' : 'Google Maps'}</strong>
            <small>{form.business ? 'From Maps · Change' : 'Find a business'}</small>
          </span>
          {form.business ? (
            <svg className="maps-check" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <circle cx="9" cy="9" r="9" fill="currentColor" />
              <path d="M5.2 9.3L7.8 11.8L12.8 6.5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg width="7" height="12" viewBox="0 0 7 12" aria-hidden="true">
              <path d="M1 1L6 6L1 11" stroke="#5F6368" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </svg>
          )}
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
          auto={form.auto?.clientType}
          onChange={update('clientType')}
        />
        <Select
          label="Business presence"
          placeholder="Choose where they sell"
          value={form.presence}
          options={PRESENCE}
          auto={form.auto?.presence}
          onChange={update('presence')}
        />
      </div>

      <div className="form-footer">
        <p className="hint">Only confirmed facts go into your brief.</p>
        <button className="review-button" disabled={loading || reading}>
          {reading ? 'Reading files…' : loading ? 'Reviewing…' : 'Review'}
          {!loading && !reading && (
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </button>
      </div>
    </form>
  )
}
