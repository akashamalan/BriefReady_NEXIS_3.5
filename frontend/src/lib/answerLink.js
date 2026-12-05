// The questions travel inside the link, after the #. Browsers never send that part
// to a server, so nothing about the client is stored anywhere.
const PREFIX = '#answer='
const MULTI_GAPS = new Set(['pages', 'features'])

function toBase64Url(bytes) {
  let binary = ''
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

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

export async function createAnswerLink({ business, questions }) {
  const payload = {
    v: 1,
    b: business || '',
    q: questions.map((question) => ({
      t: question.text,
      o: question.options ?? [],
      m: canMulti({ gap: question.gap, options: question.options ?? [] }) ? 1 : 0,
    })),
  }
  const bytes = new TextEncoder().encode(JSON.stringify(payload))
  const packed = 'CompressionStream' in window ? `z${toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw')))}` : `j${toBase64Url(bytes)}`
  return `${location.origin}${location.pathname}${PREFIX}${packed}`
}

export function isAnswerLink(hash = location.hash) {
  return hash.startsWith(PREFIX)
}

export async function readAnswerLink(hash = location.hash) {
  const packed = hash.slice(PREFIX.length)
  const kind = packed[0]
  let bytes = fromBase64Url(packed.slice(1))
  if (kind === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'))
  else if (kind !== 'j') throw new Error('unknown link')
  const data = JSON.parse(new TextDecoder().decode(bytes))
  if (!Array.isArray(data.q) || !data.q.length) throw new Error('no questions')
  return {
    business: typeof data.b === 'string' ? data.b.slice(0, 120) : '',
    questions: data.q.slice(0, 20).map((question) => ({
      text: String(question.t ?? '').slice(0, 300),
      options: Array.isArray(question.o) ? question.o.slice(0, 10).map((option) => String(option).slice(0, 80)) : [],
      multi: question.m === 1,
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
