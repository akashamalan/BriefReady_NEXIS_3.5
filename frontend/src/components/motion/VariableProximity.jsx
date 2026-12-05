import { useEffect, useRef } from 'react'
import { useReducedMotion } from '@/hooks/useReducedMotion'

const RADIUS = 140
const LIGHT = 420
const HEAVY = 820

export default function VariableProximity({ text, as: Tag = 'span', className = '', id }) {
  const ref = useRef(null)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    if (reduceMotion) return
    const letters = [...ref.current.querySelectorAll('[data-letter]')]
    let pointer = null
    let frame = 0

    const paint = () => {
      frame = 0
      letters.forEach((letter) => {
        let weight = LIGHT
        if (pointer) {
          const box = letter.getBoundingClientRect()
          const distance = Math.hypot(pointer.x - (box.left + box.width / 2), pointer.y - (box.top + box.height / 2))
          const closeness = Math.max(0, 1 - distance / RADIUS)
          weight = LIGHT + (HEAVY - LIGHT) * closeness * closeness
        }
        letter.style.fontVariationSettings = `'wght' ${Math.round(weight)}`
      })
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint)
    }
    const move = (event) => {
      pointer = { x: event.clientX, y: event.clientY }
      schedule()
    }
    const leave = () => {
      pointer = null
      schedule()
    }

    window.addEventListener('pointermove', move)
    document.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      document.removeEventListener('pointerleave', leave)
      cancelAnimationFrame(frame)
    }
  }, [reduceMotion, text])

  return (
    <Tag ref={ref} id={id} className={`variable-proximity ${className}`} aria-label={text}>
      {text.split(' ').map((word, w, all) => (
        <span key={w} className="vp-word" aria-hidden="true">
          {word.split('').map((letter, i) => (
            <span key={i} data-letter>{letter}</span>
          ))}
          {w < all.length - 1 ? ' ' : ''}
        </span>
      ))}
    </Tag>
  )
}
