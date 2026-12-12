// In development Vite passes /api to the backend, so the app also works from a phone on the same Wi-Fi.
const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/+$/, '')

const OFFLINE_MESSAGE = 'Could not reach BriefReady. Check your internet connection and try again.'
const SLOW_MESSAGE = 'This is taking too long. Try again in a minute.'

// Reviews and mockups can take a while when the AI is busy; reading the inbox or a link should be quick.
const SLOW_LIMIT = 90_000
const QUICK_LIMIT = 20_000

// fetch with a time limit, so a server that never answers cannot leave a button spinning forever.
async function timedFetch(url, options = {}, limit = QUICK_LIMIT) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), limit)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } catch (failure) {
    throw new Error(failure.name === 'AbortError' ? SLOW_MESSAGE : OFFLINE_MESSAGE)
  } finally {
    clearTimeout(timer)
  }
}

function failureMessage(status) {
  if (status >= 500) return 'Something went wrong on our side. Try again in a minute.'
  return `That did not work (error ${status}). Try again.`
}

async function post(path, payload) {
  const response = await timedFetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }, SLOW_LIMIT)
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error ?? failureMessage(response.status))
  return body
}

function businessPayload(business) {
  if (!business) return null
  return {
    name: business.name,
    category: business.category,
    address: business.address,
    website: business.website,
    rating: business.rating ?? null,
    rating_count: business.ratingCount ?? null,
    summary: business.summary ?? '',
    price_level: business.priceLevel ?? '',
    hours: business.hours ?? [],
    reviews: business.reviews ?? [],
  }
}

export function requestReview(text, businessType, { clientType, presence, business, attachments } = {}) {
  const payload = { text }
  if (attachments?.length) payload.attachments = attachments
  if (businessType) payload.business_type = businessType
  if (clientType) payload.client_type = clientType
  if (presence) payload.presence = presence
  if (business) payload.business = businessPayload(business)
  return post('/review', payload)
}

export async function readImageText(dataUrl) {
  const { text } = await post('/read-image', { image: dataUrl })
  return text
}

export async function readFileText(dataUrl) {
  const { text } = await post('/read-file', { file: dataUrl })
  return text
}

export function sendAnswers(inbox, business, answers) {
  return post('/answers', { inbox, business, answers })
}

export async function readInbox(inbox, since = 0) {
  const response = await timedFetch(`${API_URL}/inbox/${encodeURIComponent(inbox)}?since=${since}`)
  if (!response.ok) throw new Error(`Inbox error ${response.status}`)
  return (await response.json()).entries ?? []
}

export function saveReview(review) {
  return post('/reviews', review)
}

export async function readSaved(inbox) {
  const response = await timedFetch(`${API_URL}/saved/${encodeURIComponent(inbox)}`)
  if (!response.ok) throw new Error(`Inbox error ${response.status}`)
  return (await response.json()).reviews ?? []
}

export async function deleteSaved(inbox, id) {
  const response = await timedFetch(`${API_URL}/saved/${encodeURIComponent(inbox)}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (!response.ok) throw new Error(`Inbox error ${response.status}`)
}

// Plain-http pages (a phone on Wi-Fi) have no crypto.subtle, so the server works out the drop id.
export async function fetchDropId(secret) {
  const response = await timedFetch(`${API_URL}/drop/${encodeURIComponent(secret)}`)
  if (!response.ok) throw new Error(`Inbox error ${response.status}`)
  return (await response.json()).drop
}

export async function saveLink(data) {
  const { code } = await post('/links', { data })
  return code
}

export async function readLink(code) {
  const response = await timedFetch(`${API_URL}/links/${encodeURIComponent(code)}`)
  if (!response.ok) throw new Error(`Link error ${response.status}`)
  return (await response.json()).data
}

export async function saveNotes(inbox, entryId, notes) {
  const response = await timedFetch(`${API_URL}/inbox/${encodeURIComponent(inbox)}/${encodeURIComponent(entryId)}/notes`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ notes }),
  })
  if (!response.ok) throw new Error(`Notes error ${response.status}`)
}

export function rateQuestion({ key, label, text, vote, previous }) {
  return post('/ratings', { key, label, text, vote, previous })
}

export function generateMockup(business, answers) {
  return post('/mockup', { business, answers })
}
