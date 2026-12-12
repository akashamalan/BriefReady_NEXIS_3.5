// A plain wireframe of a web page: white, grey and black, with a few real words.
// The style question draws it in each look's colours: a stock look, or one the AI designed for this client.
import { designStyle } from '@/lib/designs'

const lines = (n, cls = '') => Array.from({ length: n }, (_, i) => <span key={i} className={`wf-line ${cls}`} />)
const icons = (n, cls) => Array.from({ length: n }, (_, i) => <i key={i} className={cls} />)

function Block({ type, name }) {
  switch (type) {
    case 'nav':
      return (
        <div className="wf-nav">
          <b>{name}</b>
          <span /><span /><span />
        </div>
      )
    case 'hero':
      return (
        <div className="wf-hero">
          <strong>{name}</strong>
          <span className="wf-line is-short" />
          <em className="wf-btn">Visit</em>
        </div>
      )
    case 'photo':
      return <div className="wf-photo" />
    case 'text':
      return <div className="wf-text">{lines(3)}</div>
    case 'gallery':
      return <div className="wf-gallery">{icons(6, 'wf-img')}</div>
    case 'products':
      return (
        <div className="wf-products">
          {[0, 1, 2].map((i) => (
            <div key={i}><i className="wf-img" /><span className="wf-line" /><em>₹</em></div>
          ))}
        </div>
      )
    case 'menu':
      return (
        <div className="wf-menu">
          <small>Menu</small>
          {[0, 1, 2].map((i) => <div key={i}><span className="wf-line" /><em /></div>)}
        </div>
      )
    case 'prices':
      return (
        <div className="wf-prices">
          {[0, 1, 2].map((i) => <div key={i} className={i === 1 ? 'is-main' : ''}><em /><span className="wf-line" /><span className="wf-line" /></div>)}
        </div>
      )
    case 'booking':
      return (
        <div className="wf-booking">
          <span>10:00</span><span className="is-on">11:30</span><span>14:00</span>
          <em className="wf-btn">Book</em>
        </div>
      )
    case 'calendar':
      return <div className="wf-calendar">{Array.from({ length: 14 }, (_, i) => <i key={i} className={i === 9 ? 'is-on' : ''} />)}</div>
    case 'form':
      return (
        <div className="wf-form">
          <span /><span /><span className="is-tall" />
          <em className="wf-btn">Send</em>
        </div>
      )
    case 'map':
      return <div className="wf-map"><i /></div>
    case 'contact':
      return <div className="wf-contact">{[0, 1].map((i) => <div key={i}><i /><span className="wf-line" /></div>)}</div>
    case 'call':
      return <em className="wf-btn is-wide">Call now</em>
    case 'chat':
      return (
        <div className="wf-chat">
          {lines(2)}
          <i>Chat</i>
        </div>
      )
    case 'reviews':
      return <div className="wf-reviews">{[0, 1].map((i) => <div key={i}><small>★★★★★</small>{lines(2)}</div>)}</div>
    case 'team':
      return <div className="wf-team">{[0, 1, 2].map((i) => <div key={i}><i /><span className="wf-line" /></div>)}</div>
    case 'video':
      return <div className="wf-video"><i /></div>
    case 'blog':
      return <div className="wf-blog">{[0, 1].map((i) => <div key={i}><i className="wf-img" /><span>{lines(2)}</span></div>)}</div>
    case 'faq':
      return <div className="wf-faq">{[0, 1, 2].map((i) => <div key={i}><span className="wf-line" /><b>+</b></div>)}</div>
    case 'cart':
      return (
        <div className="wf-cart">
          <span className="wf-line" />
          <strong>Total</strong>
          <em className="wf-btn">Pay</em>
        </div>
      )
    case 'steps':
      return <div className="wf-steps">{[1, 2, 3].map((n) => <i key={n}>{n}</i>)}</div>
    case 'social':
      return <div className="wf-social">{icons(4, '')}</div>
    case 'footer':
      return <div className="wf-footer">{lines(2)}</div>
    default:
      return null
  }
}

export default function Wireframe({ blocks, look, design, name }) {
  const label = name || 'Your business'
  if (design) {
    return (
      <div className="wf wf-look is-designed" data-hero={design.hero} data-corners={design.corners} style={designStyle(design)} aria-hidden="true">
        <div className="wf-bar"><i /><i /><i /></div>
        <div className="wf-page">
          {blocks.slice(0, 6).map((block, i) => <Block key={`${block}-${i}`} type={block} name={label} />)}
        </div>
      </div>
    )
  }
  return (
    <div className={`wf${look ? ` wf-look look-${look}` : ''}`} aria-hidden="true">
      <div className="wf-bar"><i /><i /><i /></div>
      <div className="wf-page">
        {blocks.slice(0, 6).map((block, i) => <Block key={`${block}-${i}`} type={block} name={label} />)}
      </div>
    </div>
  )
}
