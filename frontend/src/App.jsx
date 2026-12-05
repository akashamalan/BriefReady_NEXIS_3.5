import { useState } from 'react'
import Background from '@/components/Background'
import BriefForm from '@/components/BriefForm'
import MapsDialog from '@/components/MapsDialog'
import ReviewPanel from '@/components/ReviewPanel'
import InfoSections from '@/components/InfoSections'
import { useToast } from '@/lib/toast'
import ContainerTextFlip from '@/components/motion/ContainerTextFlip'
import TopNav from '@/components/TopNav'
import SiteFooter from '@/components/SiteFooter'
import wordmark from '@/assets/briefready-wordmark.svg'
import { requestReview } from '@/lib/api'
import { backendType, clientTypeFromMaps } from '@/lib/businessTypes'
import { fetchBusinessDetails } from '@/lib/googleMaps'

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

const EXAMPLE_MESSAGE =
  'Hi! We run a small café in Coimbatore and want a modern website quickly. ' +
  'Something simple that shows our menu and a few photos. Can you start next week?'

const LEAD_WORDS = ['agreed', 'unclear', 'missing']

const EMPTY_FORM = { text: '', clientType: '', presence: '', business: null }

export default function App() {
  const [form, setForm] = useState(EMPTY_FORM)
  const [review, setReview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [mapsOpen, setMapsOpen] = useState(false)
  const [mapsOrigin, setMapsOrigin] = useState(null)
  const toast = useToast()

  async function handleSubmit(event) {
    event.preventDefault()
    if (!form.text.trim()) {
      setReview(null)
      toast({ tone: 'error', title: "Paste the client's message first.", description: 'Type it, paste it, or add screenshots of the chat.' })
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
      })
      setReview({ result, message: form.text, business: form.business?.name ?? '' })
    } catch (err) {
      toast({ tone: 'error', title: 'The review did not finish.', description: err.message })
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
      clientType: clientTypeFromMaps(business.primaryType) ?? current.clientType,
      presence: business.website ? 'Shop and online' : current.presence || 'Offline only',
    }))
    setMapsOpen(false)
    toast({ tone: 'success', title: `${business.name} added.`, description: 'Details from Maps are marked as not confirmed.' })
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
            See what is <ContainerTextFlip words={LEAD_WORDS} /> in a client’s message,
            <br />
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
              onClearBusiness={() => setForm((current) => ({ ...current, business: null }))}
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
