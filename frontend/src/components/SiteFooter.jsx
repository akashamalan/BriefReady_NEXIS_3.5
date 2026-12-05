import wordmark from '@/assets/briefready-wordmark.svg'

const TEAM = [
  ['Akash', 'AI pipeline and integration'],
  ['Jarvis', 'Checklist engine and API'],
  ['Rohith', 'Screens'],
  ['Sudharsan', 'Data and research'],
]

const BUILT_WITH = ['Groq', 'Google Gemini', 'OpenRouter', 'Google Maps Platform', 'FastAPI', 'React']

export default function SiteFooter({ onTryExample }) {
  return (
    <footer className="site-footer">
      <div className="footer-grid">
        <div className="footer-brand">
          <img src={wordmark} width="438" height="56" alt="BriefReady" />
          <p>Check a client’s message before you build their website</p>
          <small>Made by team NEXIS 3.5 for CodeAstra India 2026.</small>
        </div>
        <nav aria-labelledby="footer-product">
          <h2 id="footer-product">Product</h2>
          <ul>
            <li><a href="#how-it-works">How it works</a></li>
            <li><a href="#privacy">Privacy</a></li>
            <li><button type="button" onClick={onTryExample}>Try an example</button></li>
          </ul>
        </nav>
        <section aria-labelledby="footer-team">
          <h2 id="footer-team">Team NEXIS 3.5</h2>
          <ul>
            {TEAM.map(([name, role]) => (
              <li key={name} title={role}><strong>{name}</strong> · {role}</li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="footer-built">
          <h2 id="footer-built">Built with</h2>
          <ul>
            {BUILT_WITH.map((tool) => <li key={tool}>{tool}</li>)}
          </ul>
        </section>
      </div>
      <div className="footer-bottom">
        <span>© 2026 BriefReady</span>
        <span>You review and send. Nothing is sent for you.</span>
      </div>
    </footer>
  )
}
