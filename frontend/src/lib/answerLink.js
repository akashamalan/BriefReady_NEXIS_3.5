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
    }
  })
}
