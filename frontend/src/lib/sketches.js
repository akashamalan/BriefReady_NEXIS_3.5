// Which wireframe goes with an answer choice. The AI sends a list of blocks for each
// choice; when it does not, these word rules draw a simple one so the page never breaks.

export const BLOCKS = [
  'nav', 'hero', 'photo', 'text', 'gallery', 'products', 'menu', 'prices', 'booking', 'calendar', 'form',
  'map', 'contact', 'call', 'chat', 'reviews', 'team', 'video', 'blog', 'faq', 'cart', 'steps', 'social', 'footer',
]

export const LOOKS = ['warm', 'clean', 'bold', 'elegant', 'playful', 'calm', 'heritage']

const KINDS = { cafe: 'cafe', clinic: 'clinic', salon: 'salon', store: 'store', individual: 'creator' }

export function businessKind(businessType) {
  return KINDS[businessType] ?? 'site'
}

const DRAWN_GAPS = new Set(['deliverable', 'pages', 'features'])

// Checked in order; the first match wins.
const RULES = [
  [/not sure|something else|other|none|nothing/i, null],
  [/whatsapp|message|chat|dm/i, ['nav', 'hero', 'chat']],
  [/call|phone/i, ['nav', 'hero', 'call']],
  [/book|appointment|reserv|session|slot|table/i, ['nav', 'calendar', 'booking']],
  [/shop|store|buy|order|sell|cart|pay/i, ['nav', 'products', 'cart']],
  [/menu|dish|food|drink/i, ['nav', 'hero', 'menu']],
  [/price|membership|plan|package|fee|rate/i, ['nav', 'prices']],
  [/gallery|photo|picture|work|portfolio|tattoo|design/i, ['nav', 'gallery']],
  [/team|staff|doctor|trainer|artist|stylist|about/i, ['nav', 'photo', 'team']],
  [/review|testimon|rating/i, ['nav', 'reviews']],
  [/map|find|direction|location|visit|address/i, ['nav', 'map', 'contact']],
  [/contact|form|enquir|inquir|quote/i, ['nav', 'form', 'contact']],
  [/video|reel/i, ['nav', 'video', 'text']],
  [/blog|news|post|article/i, ['nav', 'blog']],
  [/faq|question/i, ['nav', 'faq']],
  [/class|schedule|timing|hour/i, ['nav', 'calendar', 'text']],
  [/service|treatment/i, ['nav', 'hero', 'prices']],
  [/one[- ]page|single page|landing/i, ['nav', 'hero', 'text', 'contact']],
  [/home|website|site/i, ['nav', 'hero', 'gallery', 'footer']],
  [/read|info/i, ['nav', 'hero', 'text']],
]

function fromWords(option) {
  const rule = RULES.find(([pattern]) => pattern.test(option))
  return rule ? rule[1] : null
}

// Returns { blocks, look } or null when the choice has no picture.
export function sketchFor(question, option, index) {
  const look = question.looks?.[index]
  const design = question.designs?.[index]
  if (design && LOOKS.includes(look)) return { blocks: ['nav', 'hero', 'gallery'], look, design }
  if (LOOKS.includes(look)) return { blocks: ['nav', 'hero', 'gallery'], look }
  if (look === 'mix') return null
  const sent = question.sketches?.[index]
  if (Array.isArray(sent) && sent.length >= 2) return { blocks: sent.filter((block) => BLOCKS.includes(block)), look: null }
  if (question.sketches?.length) return null
  if (!DRAWN_GAPS.has(question.gap)) return null
  const blocks = fromWords(option)
  return blocks && { blocks, look: null }
}
