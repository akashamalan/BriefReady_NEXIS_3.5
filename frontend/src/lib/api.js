// In development Vite passes /api to the backend, so the app also works from a phone on the same Wi-Fi.
const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/+$/, '')

const OFFLINE_MESSAGE = 'Could not reach the server. Check that the backend is running, then try again.'

async function post(path, payload) {
  let response
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch {
    throw new Error(OFFLINE_MESSAGE)
  }
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error ?? `The server answered with error ${response.status}.`)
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
  const response = await fetch(`${API_URL}/inbox/${encodeURIComponent(inbox)}?since=${since}`)
  if (!response.ok) throw new Error(`Inbox error ${response.status}`)
  return (await response.json()).entries ?? []
}

export function saveReview(review) {
  return post('/reviews', review)
}

export async function readSaved(inbox) {
  const response = await fetch(`${API_URL}/saved/${encodeURIComponent(inbox)}`)
  if (!response.ok) throw new Error(`Inbox error ${response.status}`)
  return (await response.json()).reviews ?? []
}

export async function deleteSaved(inbox, id) {
  const response = await fetch(`${API_URL}/saved/${encodeURIComponent(inbox)}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (!response.ok) throw new Error(`Inbox error ${response.status}`)
}

// Plain-http pages (a phone on Wi-Fi) have no crypto.subtle, so the server works out the drop id.
export async function fetchDropId(secret) {
  const response = await fetch(`${API_URL}/drop/${encodeURIComponent(secret)}`)
  if (!response.ok) throw new Error(`Inbox error ${response.status}`)
  return (await response.json()).drop
}

export async function saveLink(data) {
  const { code } = await post('/links', { data })
  return code
}

export async function readLink(code) {
  const response = await fetch(`${API_URL}/links/${encodeURIComponent(code)}`)
  if (!response.ok) throw new Error(`Link error ${response.status}`)
  return (await response.json()).data
}

export async function saveNotes(inbox, entryId, notes) {
  const response = await fetch(`${API_URL}/inbox/${encodeURIComponent(inbox)}/${encodeURIComponent(entryId)}/notes`, {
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
