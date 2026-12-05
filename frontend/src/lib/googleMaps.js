const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY
const READY_CALLBACK = '__briefReadyMapsReady'

let loading = null
let refused = false
const refusalListeners = new Set()

window.gm_authFailure = () => {
  refused = true
  refusalListeners.forEach((listener) => listener())
}

export function onKeyRefused(listener) {
  if (refused) listener()
  refusalListeners.add(listener)
  return () => refusalListeners.delete(listener)
}

export function hasMapsKey() {
  return Boolean(MAPS_KEY) && !MAPS_KEY.startsWith('paste_')
}

export function loadGoogleMaps() {
  if (window.google?.maps?.importLibrary) return Promise.resolve(window.google.maps)
  if (!hasMapsKey()) return Promise.reject(new Error('Add VITE_GOOGLE_MAPS_KEY to frontend/.env to search Google Maps.'))

  loading ??= new Promise((resolve, reject) => {
    window[READY_CALLBACK] = () => resolve(window.google.maps)
    const script = document.createElement('script')
    const query = new URLSearchParams({ key: MAPS_KEY, v: 'weekly', loading: 'async', callback: READY_CALLBACK })
    script.src = `https://maps.googleapis.com/maps/api/js?${query}`
    script.async = true
    script.onerror = () => {
      loading = null
      script.remove()
      reject(new Error('Google Maps could not load. Check your internet connection.'))
    }
    document.head.append(script)
  })
  return loading
}

export const PLACE_FIELDS = [
  'id',
  'displayName',
  'formattedAddress',
  'location',
  'primaryType',
  'primaryTypeDisplayName',
  'websiteURI',
  'nationalPhoneNumber',
  'googleMapsURI',
]

export function toBusiness(place) {
  return {
    id: place.id,
    name: place.displayName ?? 'Unnamed place',
    address: place.formattedAddress ?? '',
    category: place.primaryTypeDisplayName ?? '',
    primaryType: place.primaryType ?? '',
    website: place.websiteURI ?? '',
    phone: place.nationalPhoneNumber ?? '',
    mapsUrl: place.googleMapsURI ?? '',
    location: place.location ? { lat: place.location.lat(), lng: place.location.lng() } : null,
  }
}

export function mapsSearchUrl(query) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

const DETAIL_FIELDS = ['rating', 'userRatingCount', 'editorialSummary', 'reviews', 'regularOpeningHours', 'priceLevel', 'types']

// Fetched only for the business the user picks, so a search stays cheap.
export async function fetchBusinessDetails(business) {
  const maps = await loadGoogleMaps()
  const { Place } = await maps.importLibrary('places')
  const place = new Place({ id: business.id })
  await place.fetchFields({ fields: DETAIL_FIELDS })
  return {
    ...business,
    rating: place.rating ?? null,
    ratingCount: place.userRatingCount ?? null,
    summary: place.editorialSummary ?? '',
    priceLevel: place.priceLevel ?? '',
    types: (place.types ?? []).slice(0, 8),
    hours: place.regularOpeningHours?.weekdayDescriptions ?? [],
    reviews: (place.reviews ?? [])
      .map((review) => ({ rating: review.rating ?? null, text: (review.text ?? '').slice(0, 600) }))
      .filter((review) => review.text)
      .slice(0, 5),
  }
}
