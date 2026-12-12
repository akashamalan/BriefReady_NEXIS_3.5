// The mockup plan for one client's answers: made by the AI on request, remembered in this browser.
import { useCallback, useEffect, useRef, useState } from 'react'
import { generateMockup } from '@/lib/api'

const cacheKey = (entry) => `briefready-mockup-${entry.id}`
const CHANGE = 'briefready-mockup-change'

export function loadPlan(entry) {
  try {
    const plan = JSON.parse(localStorage.getItem(cacheKey(entry)))
    return plan?.pages?.length ? plan : null
  } catch {
    return null
  }
}

// The plan, its loading state and how to make it. Kept by the answers page, so its button and this view share it.
export function useMockup(entry) {
  const [plan, setPlan] = useState(() => loadPlan(entry))
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')

  // One mockup at a time: a second press while the first is being made does nothing.
  const busy = useRef(false)

  const generate = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    setStatus('loading')
    setError('')
    const started = Date.now()
    try {
      const made = await generateMockup(entry.business, entry.answers)
      setPlan(made)
      try {
        localStorage.setItem(cacheKey(entry), JSON.stringify(made))
        window.dispatchEvent(new Event(CHANGE))
      } catch {
        // Not remembered, but still shown.
      }
      // Hold the finished checklist on screen for a moment, so the last check can be read.
      setStatus('checked')
      // The loader's checks take about four seconds to play out, even when the AI is quicker.
      setTimeout(() => setStatus('idle'), Math.max(2200, 4600 - (Date.now() - started)))
    } catch (failure) {
      setError(failure.message || 'Could not make the mockup. Try again.')
      setStatus('failed')
    } finally {
      busy.current = false
    }
  }, [entry])

  return { plan, status, error, generate }
}

// The mockup this browser already made for these answers, kept up to date, for the saved card.
export function useSavedMockup(entry) {
  const [plan, setPlan] = useState(() => loadPlan(entry))
  useEffect(() => {
    const sync = () => setPlan(loadPlan(entry))
    window.addEventListener(CHANGE, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(CHANGE, sync)
      window.removeEventListener('storage', sync)
    }
  }, [entry])
  return plan
}
