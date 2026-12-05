import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useReducedMotion } from '@/hooks/useReducedMotion'

export default function ContainerTextFlip({ words, interval = 2800 }) {
  const reduceMotion = useReducedMotion()
  const [index, setIndex] = useState(0)
  const [width, setWidth] = useState(null)
  const measureRef = useRef(null)

  useEffect(() => {
    if (reduceMotion) return
    const timer = setInterval(() => setIndex((current) => (current + 1) % words.length), interval)
    return () => clearInterval(timer)
  }, [words.length, interval, reduceMotion])

  useLayoutEffect(() => {
    setWidth(measureRef.current.getBoundingClientRect().width)
  }, [index])

  const word = words[index]

  return (
    <span className="text-flip" style={width ? { width } : undefined}>
      <span className="text-flip-measure" ref={measureRef} aria-hidden="true">{word}</span>
      <span key={word} className="text-flip-word">
        {word.split('').map((letter, i) => (
          <span key={i} style={{ animationDelay: `${i * 30}ms` }}>{letter}</span>
        ))}
      </span>
    </span>
  )
}
