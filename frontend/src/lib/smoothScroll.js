import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

// Places that scroll on their own: the wheel there should not move the page.
const OWN_SCROLL = '.maps-dialog, .select-list, textarea, .review-panel.is-max, .inbox-drawer'

let page = null

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function startPageScroll() {
  if (reducedMotion() || page) return () => {}
  page = new Lenis({
    autoRaf: true,
    lerp: 0.1,
    wheelMultiplier: 0.95,
    anchors: { offset: -24 },
    prevent: (node) => Boolean(node.closest?.(OWN_SCROLL)),
  })
  return () => {
    page?.destroy()
    page = null
  }
}

// Stops the page from moving while a dialog or the full view is open.
export function holdPageScroll(hold) {
  if (!page) return
  if (hold) page.stop()
  else page.start()
}

// Smooth scrolling inside one box, such as the full view.
export function startBoxScroll(wrapper, content) {
  if (reducedMotion() || !wrapper || !content) return () => {}
  const box = new Lenis({ wrapper, content, autoRaf: true, lerp: 0.12, eventsTarget: wrapper })
  return () => box.destroy()
}
