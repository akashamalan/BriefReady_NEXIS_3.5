const API_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000'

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

export function requestReview(text, businessType, { clientType, presence, business } = {}) {
  const payload = { text }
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
