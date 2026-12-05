import Inbox from '@/components/Inbox'
import Saved from '@/components/Saved'

const LINKS = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#privacy', label: 'Privacy' },
]

export default function TopNav({ onTryExample }) {
  return (
    <nav className="top-nav" aria-label="Page">
      <p className="tagline">For freelancers who build websites</p>
      <ul>
        {LINKS.map((link) => (
          <li key={link.href}>
            <a href={link.href}>{link.label}</a>
          </li>
        ))}
        <li>
          <button type="button" className="nav-cta" onClick={onTryExample}>Try an example</button>
        </li>
        <li className="nav-icons">
          <Saved />
          <Inbox />
        </li>
      </ul>
    </nav>
  )
}
