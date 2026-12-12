// Client links are short: the questions are stored for 30 days under a random code (#q=code).
// Older links carried the questions inside the link itself (#answer=) and still open.
import { packDesign, unpackDesign } from '@/lib/designs'
import { readLink, saveLink } from '@/lib/api'

const SHORT = '#q='
const PREFIX = '#answer='
const MULTI_GAPS = new Set(['pages', 'features'])

function fromBase64Url(text) {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

async function pipe(bytes, stream) {
  const response = new Response(new Blob([bytes]).stream().pipeThrough(stream))
  return new Uint8Array(await response.arrayBuffer())
}

function canMulti(question) {
  return MULTI_GAPS.has(question.gap) && !question.options.some((option) => /^(both|neither|yes|no)\b/i.test(option))
}

export async function createAnswerLink({ business, kind, questions, inbox }) {
  const payload = {
    v: 1,
    i: inbox || '',
    b: business || '',
    k: kind || '',
    q: questions.map((question) => ({
      t: question.text,
      g: question.gap ?? '',
      o: question.options ?? [],
      l: question.looks ?? [],
      s: question.sketches ?? [],
      p: question.suggested ?? -1,
      w: question.why ?? '',
      m: canMulti({ gap: question.gap, options: question.options ?? [] }) ? 1 : 0,
      // Asked about a website the client pointed at: shown to them as "from the example you gave".
      x: question.source === 'example' ? 1 : 0,
      e: question.example ?? '',
      d: (question.designs ?? []).map(packDesign),
    })),
  }
  const code = await saveLink(JSON.stringify(payload))
  return `${location.origin}${location.pathname}${SHORT}${code}`
}

export function isAnswerLink(hash = location.hash) {
  return hash.startsWith(SHORT) || hash.startsWith(PREFIX)
}

// A name for this link, for remembering answers on the client's device.
export function linkKey(hash = location.hash) {
  return hash.slice(-40)
}

async function unpack(hash) {
  if (hash.startsWith(SHORT)) return readLink(hash.slice(SHORT.length))
  const packed = hash.slice(PREFIX.length)
  const kind = packed[0]
  let bytes = fromBase64Url(packed.slice(1))
  if (kind === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'))
  else if (kind !== 'j') throw new Error('unknown link')
  return new TextDecoder().decode(bytes)
}

export async function readAnswerLink(hash = location.hash) {
  const data = JSON.parse(await unpack(hash))
  if (!Array.isArray(data.q) || !data.q.length) throw new Error('no questions')
  return {
    business: typeof data.b === 'string' ? data.b.slice(0, 120) : '',
    kind: typeof data.k === 'string' ? data.k.slice(0, 20) : '',
    inbox: typeof data.i === 'string' && /^[A-Za-z0-9_-]{20,64}$/.test(data.i) ? data.i : '',
    questions: data.q.slice(0, 20).map((question) => ({
      text: String(question.t ?? '').slice(0, 300),
      gap: String(question.g ?? '').slice(0, 40),
      options: Array.isArray(question.o) ? question.o.slice(0, 10).map((option) => String(option).slice(0, 80)) : [],
      multi: question.m === 1,
      looks: Array.isArray(question.l) ? question.l.slice(0, 10).map((look) => String(look).slice(0, 20)) : [],
      sketches: Array.isArray(question.s)
        ? question.s.slice(0, 10).map((blocks) => (Array.isArray(blocks) ? blocks.slice(0, 6).map((block) => String(block).slice(0, 20)) : []))
        : [],
      suggested: Number.isInteger(question.p) ? question.p : -1,
      why: String(question.w ?? '').slice(0, 140),
      source: question.x === 1 ? 'example' : '',
      example: String(question.e ?? '').slice(0, 120),
      designs: Array.isArray(question.d) ? question.d.slice(0, 10).map(unpackDesign) : [],
    })),
  }
}

export function answersMessage(business, questions, answers) {
  const lines = [business ? `My answers for ${business}:` : 'My answers:', '']
  const skipped = []
  questions.forEach((question, i) => {
    const answer = answers[i] ?? {}
    const reply = [(answer.picked ?? []).join(', '), (answer.note ?? '').trim()].filter(Boolean).join('. ')
    if (!reply) {
      skipped.push(i + 1)
      return
    }
    lines.push(`Question ${i + 1}: ${question.text}`, `Answer: ${reply}`, '')
  })
  if (skipped.length) lines.push(`Not answered yet: question${skipped.length > 1 ? 's' : ''} ${skipped.join(', ')}.`)
  return lines.join('\n').trim()
}

// The same answers as pairs, for saving them to the freelancer's inbox.
export function answerPairs(questions, answers) {
  return questions.map((question, i) => {
    const answer = answers[i] ?? {}
    const reply = [(answer.picked ?? []).join(', '), (answer.note ?? '').trim()].filter(Boolean).join('. ')
    // The rest is what the client saw and tapped, so the designer gets the same cards back.
    return {
      question: question.text.slice(0, 300),
      answer: reply.slice(0, 1200),
      gap: question.gap,
      options: question.options,
      picked: answer.picked ?? [],
      note: (answer.note ?? '').trim().slice(0, 500),
      multi: question.multi,
      looks: question.looks,
      sketches: question.sketches,
      suggested: question.suggested,
      source: question.source ?? '',
      example: question.example ?? '',
      designs: question.designs ?? [],
    }
  })
}
