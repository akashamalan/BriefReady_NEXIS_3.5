// Shared by the project document and its plain-text copy.

export function answerOf(item) {
  const picked = (item.picked ?? []).filter(Boolean)
  return { picked, text: picked.length ? '' : (item.answer || '').trim(), note: (item.note || '').trim() }
}

export function longDate(seconds) {
  const date = seconds ? new Date(seconds * 1000) : new Date()
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
}

// The same document as plain text, for email or chat.
export function docText({ name, entry, plan, theirs }) {
  const lines = [`${name || 'Client'}: website project brief`, `Prepared ${longDate()} from the client's answers.`, '']
  const hero = plan.pages[0]?.sections.find((section) => section.type === 'hero')
  if (hero?.items[0]) lines.push(`Main action: ${hero.items[0]}`)
  lines.push(`Pages: ${plan.pages.map((page) => page.name).join(', ')}`)
  if (theirs) lines.push(`Look: ${theirs.label} (background ${theirs.design.bg}, accent ${theirs.design.accent})`)
  lines.push('', "THE CLIENT'S ANSWERS")
  entry.answers.forEach((item) => {
    const { picked, text, note } = answerOf(item)
    lines.push(`- ${item.question}`, `  ${picked.join(', ') || text || 'Not answered'}${note ? ` (they wrote: ${note})` : ''}`)
  })
  lines.push('', 'PAGES')
  plan.pages.forEach((page) => {
    lines.push(page.name)
    page.sections.forEach((section, i) => {
      lines.push(`  ${i + 1}. ${section.title || section.type}${section.items.length ? `: ${section.items.join(', ')}` : ''}`)
      if (section.wants) lines.push(`     Client wants: ${section.wants}`)
      if (section.note) lines.push(`     How: ${section.note}`)
    })
  })
  lines.push('', 'WHAT TO BUILD', ...plan.build.map((item) => `[ ] ${item}`))
  if (plan.ask.length) lines.push('', 'STILL TO ASK THE CLIENT', ...plan.ask.map((item, i) => `${i + 1}. ${item}`))
  return lines.join('\n')
}
