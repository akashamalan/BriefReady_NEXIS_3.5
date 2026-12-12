// Keeps the current message, review and edits in this tab, so a refresh does not lose them.
// sessionStorage is used on purpose: it stays with this tab only and is gone when the tab closes.

const PREFIX = 'briefready-draft-'

export function readDraft(name) {
  try {
    const raw = sessionStorage.getItem(PREFIX + name)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function keepDraft(name, value) {
  try {
    if (value == null) sessionStorage.removeItem(PREFIX + name)
    else sessionStorage.setItem(PREFIX + name, JSON.stringify(value))
  } catch {
    // Storage is full or blocked. The page still works; a refresh just starts fresh.
  }
}
