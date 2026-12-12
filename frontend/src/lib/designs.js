// Website looks the AI designed for one client: colours, font, corners and header style.
// Carried in the client link as short lists, and drawn as small site pictures.

const HEX = /^#[0-9a-f]{6}$/i
const FONTS = ['sans', 'serif', 'display', 'rounded', 'mono']
const CORNERS = ['sharp', 'soft', 'round']
const HEROES = ['photo', 'split', 'centered', 'text']

export const FONT_STACKS = {
  sans: 'inherit',
  serif: "Georgia, 'Times New Roman', serif",
  display: "'Arial Black', 'Helvetica Neue', Impact, sans-serif",
  rounded: "ui-rounded, 'Nunito', 'Trebuchet MS', sans-serif",
  mono: "ui-monospace, 'Courier New', monospace",
}

export function cleanDesign(raw) {
  if (!raw || typeof raw !== 'object' || !['bg', 'ink', 'accent'].every((key) => HEX.test(raw[key] ?? ''))) return null
  return {
    bg: raw.bg,
    ink: raw.ink,
    accent: raw.accent,
    font: FONTS.includes(raw.font) ? raw.font : 'sans',
    corners: CORNERS.includes(raw.corners) ? raw.corners : 'soft',
    hero: HEROES.includes(raw.hero) ? raw.hero : 'photo',
  }
}

// Short form for the client link: [bg, ink, accent, font, corners, hero], or 0 for none.
export const packDesign = (design) => (design ? [design.bg, design.ink, design.accent, design.font, design.corners, design.hero] : 0)

export function unpackDesign(raw) {
  if (!Array.isArray(raw)) return null
  const [bg, ink, accent, font, corners, hero] = raw
  return cleanDesign({ bg, ink, accent, font, corners, hero })
}

function light(code) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(code.slice(i, i + 2), 16) / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55
}

// CSS variables for a drawing or the mockup in this look.
export function designStyle(design, prefix = '--w') {
  return {
    [`${prefix}-bg`]: design.bg,
    [`${prefix}-ink`]: design.ink,
    [`${prefix}-accent`]: design.accent,
    [`${prefix}-on`]: light(design.accent) ? '#14161a' : '#ffffff',
    [`${prefix}-head`]: FONT_STACKS[design.font],
  }
}

// The look the client picked, if the style question offered designed looks.
export function pickedDesign(answers) {
  for (const item of answers ?? []) {
    if (!item.designs?.length) continue
    const index = (item.options ?? []).indexOf((item.picked ?? [])[0])
    const design = cleanDesign(item.designs[index])
    if (design) return { design, label: item.options[index] }
  }
  return null
}
