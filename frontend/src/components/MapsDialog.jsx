import { useEffect, useRef, useState } from 'react'
import mapsPin from '@/assets/google-maps-pin.svg'
import { PLACE_FIELDS, loadGoogleMaps, mapsSearchUrl, onKeyRefused, toBusiness } from '@/lib/googleMaps'
import { searchOpenStreetMap } from '@/lib/openStreetMap'

const INDIA = { lat: 22.5, lng: 79 }
const SEARCH_DELAY_MS = 600
const CLOSE_MS = 260
const KEY_REFUSED = 'Google refused the Maps key. Check that this address is allowed in the key’s website restrictions.'

function aimAt(dialog, origin) {
  if (!origin) return
  dialog.style.animation = 'none'
  const box = dialog.getBoundingClientRect()
  dialog.style.animation = ''
  const dx = origin.left + origin.width / 2 - (box.left + box.width / 2)
  const dy = origin.top + origin.height / 2 - (box.top + box.height / 2)
  dialog.style.setProperty('--from-x', `${Math.round(dx)}px`)
  dialog.style.setProperty('--from-y', `${Math.round(dy)}px`)
}

export default function MapsDialog({ open, origin, onClose, onUse }) {
  const dialogRef = useRef(null)
  const inputRef = useRef(null)
  const mapNodeRef = useRef(null)
  const mapRef = useRef(null)
  const markersRef = useRef([])
  const searchRef = useRef(0)

  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (open && !dialog.open) {
      dialog.showModal()
      aimAt(dialog, origin)
      inputRef.current.focus()
    }
    if (!open && dialog.open) {
      const finish = () => {
        dialog.classList.remove('is-closing')
        dialog.close()
      }
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return finish()
      dialog.classList.add('is-closing')
      const timer = setTimeout(finish, CLOSE_MS)
      return () => clearTimeout(timer)
    }
  }, [open, origin])

  useEffect(() => onKeyRefused(() => {
    setStatus('error')
    setError(KEY_REFUSED)
  }), [])

  useEffect(() => {
    if (!open || mapRef.current) return
    let cancelled = false
    loadGoogleMaps()
      .then(async (maps) => {
        const { Map } = await maps.importLibrary('maps')
        if (cancelled) return
        mapRef.current = new Map(mapNodeRef.current, {
          center: INDIA,
          zoom: 4,
          mapId: 'DEMO_MAP_ID',
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
        })
      })
      .catch((err) => {
        if (cancelled) return
        setStatus('error')
        setError(err.message)
      })
    return () => {
      cancelled = true
    }
  }, [open])

  useEffect(() => {
    const text = query.trim()
    if (!open || text.length < 3) return
    const timer = setTimeout(() => search(text), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [query, open])

  async function search(text) {
    const searchId = ++searchRef.current
    setStatus('searching')
    setError('')
    try {
      const maps = await loadGoogleMaps()
      const { Place } = await maps.importLibrary('places')
      const { places } = await Place.searchByText({ textQuery: text, fields: PLACE_FIELDS, maxResultCount: 6 })
      if (searchId !== searchRef.current) return
      const found = places.map(toBusiness)
      setResults(found)
      setSelectedId(found[0]?.id ?? null)
      setStatus(found.length ? 'done' : 'empty')
      await showMarkers(maps, found)
    } catch (err) {
      if (searchId !== searchRef.current) return
      const fallback = await searchOpenStreetMap(text).catch(() => [])
      if (searchId !== searchRef.current) return
      if (fallback.length) {
        setResults(fallback)
        setSelectedId(fallback[0].id)
        setStatus('fallback')
        setError('')
        return
      }
      setResults([])
      setStatus('error')
      setError(err.message?.includes('PERMISSION') ? KEY_REFUSED : 'The search did not work. Try again in a moment.')
    }
  }

  async function showMarkers(maps, places) {
    const map = mapRef.current
    if (!map) return
    const { AdvancedMarkerElement, PinElement } = await maps.importLibrary('marker')
    markersRef.current.forEach((marker) => (marker.map = null))
    const located = places.filter((place) => place.location)
    markersRef.current = located.map((place) => {
      const pin = new PinElement({ background: '#1a73e8', borderColor: '#0b57d0', glyphColor: '#fff' })
      const marker = new AdvancedMarkerElement({ map, position: place.location, title: place.name, content: pin.element })
      marker.addListener('click', () => setSelectedId(place.id))
      return marker
    })
    if (located.length === 1) {
      map.setCenter(located[0].location)
      map.setZoom(15)
    } else if (located.length > 1) {
      const bounds = new maps.LatLngBounds()
      located.forEach((place) => bounds.extend(place.location))
      map.fitBounds(bounds, 48)
    }
  }

  function focusPlace(place) {
    setSelectedId(place.id)
    if (mapRef.current && place.location) {
      mapRef.current.panTo(place.location)
      mapRef.current.setZoom(16)
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    const text = query.trim()
    if (text) search(text)
  }

  return (
    <dialog
      ref={dialogRef}
      className="maps-dialog"
      aria-labelledby="maps-title"
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        const box = dialogRef.current.getBoundingClientRect()
        const outside = event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom
        if (event.target === dialogRef.current && outside) onClose()
      }}
    >
      <header className="maps-header">
        <h2 id="maps-title">
          <img src={mapsPin} width="20" height="29" alt="" />
          Find a business
        </h2>
        <button type="button" className="quiet-button" onClick={onClose}>Close</button>
      </header>
      <p className="maps-lead">Find the right business, then use its details to start your brief.</p>

      <form role="search" onSubmit={handleSubmit}>
        <label className="visually-hidden" htmlFor="maps-query">Business name and town</label>
        <input
          ref={inputRef}
          id="maps-query"
          className="maps-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Business name and town, for example Sample Café, Coimbatore"
          autoComplete="off"
        />
      </form>

      <div className="maps-canvas" ref={mapNodeRef} />

      <div className="maps-results" aria-live="polite">
        {status === 'idle' && <p className="maps-message">Type a business name to see it on the map.</p>}
        {status === 'searching' && !results.length && <p className="maps-message">Searching Google Maps…</p>}
        {status === 'empty' && <p className="maps-message">No businesses match that search. Try adding the town.</p>}
        {status === 'error' && <p className="maps-message is-error">{error}</p>}
        {results.length > 0 && status !== 'error' && (
          <>
            {status === 'fallback' && <p className="maps-message">Google Maps is unavailable right now, so these results come from OpenStreetMap.</p>}
            <h3 className="maps-results-title">Results{status === 'searching' && <span> · updating</span>}</h3>
            <ul>
              {results.map((place) => (
                <li key={place.id} className={place.id === selectedId ? 'is-selected' : undefined}>
                  <button type="button" className="place-summary" onClick={() => focusPlace(place)}>
                    <strong>{place.name}</strong>
                    <span>{[place.category, place.address].filter(Boolean).join(' · ')}</span>
                  </button>
                  <button type="button" className="use-button" onClick={() => onUse(place)}>Use business</button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <p className="maps-footnote">{status === 'fallback' ? 'Results come from OpenStreetMap. Confirm the details with your client.' : 'Results come from Google Maps. Confirm the details with your client.'}</p>
      <footer className="maps-footer">
        <button type="button" className="outline-button" onClick={onClose}>Cancel</button>
        <a className="use-button is-large" href={mapsSearchUrl(query.trim() || 'business')} target="_blank" rel="noreferrer">
          Open in Google Maps
        </a>
      </footer>
    </dialog>
  )
}
