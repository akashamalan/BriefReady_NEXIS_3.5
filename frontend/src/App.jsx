import { useEffect, useState } from 'react'
import Background from '@/components/Background'
import BriefForm from '@/components/BriefForm'
import MapsDialog from '@/components/MapsDialog'
import ReviewPanel from '@/components/ReviewPanel'
import InfoSections from '@/components/InfoSections'
import { useToast } from '@/lib/toast'
import TopNav from '@/components/TopNav'
import SiteFooter from '@/components/SiteFooter'
import ContainerTextFlip from '@/components/motion/ContainerTextFlip'
import wordmark from '@/assets/briefready-wordmark.svg'
import { requestReview } from '@/lib/api'
import { backendType, clientTypeFromMaps } from '@/lib/businessTypes'
import { fetchBusinessDetails } from '@/lib/googleMaps'
import { holdPageScroll, startPageScroll } from '@/lib/smoothScroll'
import { keepDraft, readDraft } from '@/lib/draft'

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

const EXAMPLE_MESSAGE =
  'Hi! We run a small café in Coimbatore and want a modern website quickly. ' +
  'Something simple that shows our menu and a few photos. Can you start next week?'

const LEAD_WORDS = ['agreed', 'unclear', 'missing']

const EMPTY_FORM = { text: '', clientType: '', presence: '', business: null, auto: {} }

// Only a review with every part the panel reads is brought back; anything else starts fresh.
function usableReview(review) {
  const result = review?.result
  const ok = typeof review?.message === 'string' && typeof review?.id === 'string' &&
    ['items', 'questions', 'missing', 'deliverables'].every((key) => Array.isArray(result?.[key])) &&
    Array.isArray(result?.brief?.confirmed) && Array.isArray(result?.brief?.to_be_confirmed)
  return ok ? review : null
}

export default function App() {
  // Brought back after a refresh from this tab's storage.
  const [form, setForm] = useState(() => ({ ...EMPTY_FORM, ...readDraft('form') }))
  const [review, setReview] = useState(() => usableReview(readDraft('review')))
  const [loading, setLoading] = useState(false)
  const [mapsOpen, setMapsOpen] = useState(false)
  const [mapsOrigin, setMapsOrigin] = useState(null)
  const toast = useToast()

  useEffect(() => startPageScroll(), [])
  useEffect(() => keepDraft('form', form), [form])
  useEffect(() => keepDraft('review', review), [review])
  useEffect(() => holdPageScroll(mapsOpen), [mapsOpen])

  async function handleSubmit(attachments = [], fileCount = 0) {
    if (!form.text.trim() && !attachments.length) {
      setReview(null)
      toast({
        tone: 'error',
        title: fileCount ? 'Nothing could be read from your files.' : "Paste the client's message first.",
        description: fileCount ? 'Type the message, or add clearer screenshots.' : 'Type it, paste it, or add screenshots, images or PDFs.',
      })
      document.getElementById('message').focus()
      return
    }
    setLoading(true)
    setReview(null)
    try {
      const result = await requestReview(form.text, backendType(form.clientType), {
        clientType: form.clientType,
        presence: form.presence,
        business: form.business,
        attachments,
      })
      const message = form.text.trim() || `From ${attachments.map((item) => item.name).join(', ')}`
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      setReview({ id, result, message, business: form.business?.name ?? '' })
    } catch (err) {
      toast({ tone: 'error', title: 'The review did not finish', description: err.message })
    } finally {
      setLoading(false)
    }
  }

  function tryExample() {
    setForm({ ...EMPTY_FORM, text: EXAMPLE_MESSAGE, clientType: 'Café or restaurant', presence: 'Offline only' })
    setReview(null)
    document.getElementById('message').scrollIntoView({ behavior: 'instant', block: 'center' })
  }

  function useBusiness(business) {
    setForm((current) => ({
      ...current,
      business,
      clientType: clientTypeFromMaps(business.primaryType, business.category) ?? 'Other',
      presence: business.website ? 'Has a website' : 'Offline only',
      auto: { clientType: true, presence: true },
    }))
    setMapsOpen(false)
    toast({ tone: 'success', title: `${business.name} added`, description: 'Details from Maps are marked as not confirmed.' })
    fetchBusinessDetails(business)
      .then((details) => setForm((current) => (current.business?.id === business.id ? { ...current, business: details } : current)))
      .catch(() => {})
  }

  return (
    <>
      <Background color1="#3D4FCF" color2="#B8D3FA" speed={reduceMotion ? 0 : 1} />
      <div className="page">
        <header className="masthead">
          <TopNav onTryExample={tryExample} />
          <h1 className="wordmark">
            <img src={wordmark} width="438" height="56" alt="BriefReady" />
          </h1>
          <p className="lead">
            See what is <ContainerTextFlip words={LEAD_WORDS} /> in a client’s message,{' '}
            <br className="lead-break" />
            and what to ask next.
          </p>
        </header>

        <main>
          <div className="workspace">
            <BriefForm
              form={form}
              setForm={setForm}
              onSubmit={handleSubmit}
              onOpenMaps={(event) => {
                setMapsOrigin(event.currentTarget.getBoundingClientRect())
                setMapsOpen(true)
              }}
              onClearBusiness={() => setForm((current) => ({ ...current, business: null, auto: {} }))}
              loading={loading}
            />
            <ReviewPanel key={loading ? 'loading' : review ? review.message : 'example'} review={review} loading={loading} />
          </div>
          <InfoSections />
        </main>

        <SiteFooter onTryExample={tryExample} />
      </div>
      <MapsDialog open={mapsOpen} origin={mapsOrigin} onClose={() => setMapsOpen(false)} onUse={useBusiness} />
    </>
  )
}
