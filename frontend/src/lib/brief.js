// The editable brief. Only lines quoted from the client start under "Confirmed". Anything the
// freelancer adds goes under their own assumptions, so a guess is never shown as a fact.

let nextId = 0
export const line = (text) => ({ id: ++nextId, text, original: text, done: false })

export function startBrief(result) {
  return {
    confirmed: result.brief.confirmed.map(line),
    toConfirm: result.brief.to_be_confirmed.map(line),
    checklist: result.deliverables.map(line),
    assumptions: [],
  }
}

export const isEdited = (item) => item.text.trim() !== item.original.trim()

export function briefText(brief, business, notMentioned) {
  const out = [business ? `Project brief for ${business}` : 'Project brief']
  const section = (title, items, mark) => {
    const lines = items.filter((item) => item.text.trim()).map(mark)
    out.push('', title, ...(lines.length ? lines : ['- None yet']))
  }
  section('Confirmed by the client', brief.confirmed, (item) => `- ${item.text.trim()}${isEdited(item) ? ' (edited by me)' : ''}`)
  section('To be confirmed', brief.toConfirm, (item) => `- ${item.text.trim()}`)
  section('Deliverables checklist', brief.checklist, (item) => `[${item.done ? 'x' : ' '}] ${item.text.trim()}`)
  if (notMentioned.length) out.push('', 'Not mentioned in the message, so not assumed', `- ${notMentioned.join(', ')}`)
  if (brief.assumptions.some((item) => item.text.trim())) {
    section('My assumptions (not confirmed by the client)', brief.assumptions, (item) => `- ${item.text.trim()}`)
  }
  return out.join('\n')
}

export function downloadText(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
