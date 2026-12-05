import { useRef, useState } from 'react'
import BlurText from '@/components/motion/BlurText'

const LINKS = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#privacy', label: 'Privacy' },
]

export default function TopNav({ onTryExample }) {
  const listRef = useRef(null)
  const [pill, setPill] = useState(null)

  function follow(event) {
    const list = listRef.current.getBoundingClientRect()
    const item = event.currentTarget.getBoundingClientRect()
    setPill({ left: item.left - list.left, width: item.width, visible: true })
  }

  return (
    <nav className="top-nav" aria-label="Page">
      <BlurText className="tagline" as="p" text="Paste. Review. Clarify." />
      <ul ref={listRef} onPointerLeave={() => setPill((current) => current && { ...current, visible: false })}>
        <span
          className="nav-pill"
          aria-hidden="true"
          style={pill ? { transform: `translateX(${pill.left}px)`, width: pill.width, opacity: pill.visible ? 1 : 0 } : undefined}
        />
        {LINKS.map((link) => (
          <li key={link.href}>
            <a href={link.href} onPointerEnter={follow} onFocus={follow}>{link.label}</a>
          </li>
        ))}
        <li>
          <button type="button" className="nav-cta" onClick={onTryExample}>
            Try an example
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2.5 6h7M6.5 3l3 3-3 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </li>
      </ul>
    </nav>
  )
}
