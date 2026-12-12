// Which saved reviews are new since the Saved box was last opened. Kept in this browser.
const KNOWN = 'briefready-saved-known'
const NEW = 'briefready-saved-new'
export const SAVED_CHANGE = 'briefready-saved-change'

function load(key) {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

function store(key, list) {
  localStorage.setItem(key, JSON.stringify(list.slice(-100)))
}

export const newSaved = () => load(NEW).length

export function noteSaved(id) {
  const known = load(KNOWN)
  if (!known.includes(id)) {
    store(KNOWN, [...known, id])
    store(NEW, [...load(NEW), id])
  }
  window.dispatchEvent(new Event(SAVED_CHANGE))
}

// A deleted review is no longer new, so it must not keep the count up.
export function forgetSaved(id) {
  store(NEW, load(NEW).filter((item) => item !== id))
  window.dispatchEvent(new Event(SAVED_CHANGE))
}

// Only reviews that still exist count as new, even if some were deleted from another device.
export function keepOnlySaved(ids) {
  const existing = new Set(ids)
  const list = load(NEW)
  const kept = list.filter((item) => existing.has(item))
  if (kept.length !== list.length) {
    store(NEW, kept)
    window.dispatchEvent(new Event(SAVED_CHANGE))
  }
}

export function seenSaved() {
  store(NEW, [])
  window.dispatchEvent(new Event(SAVED_CHANGE))
}
