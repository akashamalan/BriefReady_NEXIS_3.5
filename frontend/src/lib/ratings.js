// A freelancer marks a question useful or not useful. The browser remembers each vote, so tapping again
// takes it back and changing your mind moves the count instead of adding another one.
import { rateQuestion } from '@/lib/api'

const STORE = 'briefready-ratings'

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORE) || '{}')
  } catch {
    return {}
  }
}

export const myVote = (key) => load()[key] || 0

// value is 1 (useful) or -1 (not useful). Returns the vote now in force: 0 when it was taken back.
export async function vote({ key, label, text, value }) {
  const all = load()
  const previous = all[key] || 0
  const next = previous === value ? 0 : value
  await rateQuestion({ key, label, text, vote: next, previous })
  if (next) all[key] = next
  else delete all[key]
  localStorage.setItem(STORE, JSON.stringify(all))
  return next
}
