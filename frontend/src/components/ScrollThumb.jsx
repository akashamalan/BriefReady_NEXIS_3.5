import { useEffect, useRef, useState } from 'react'

const GAP = 6
const MIN_HEIGHT = 44

// A thin page scroll thumb of our own, in place of the browser's bar and its white track.
export default function ScrollThumb() {
  const thumbRef = useRef(null)
  const [shown, setShown] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [needed, setNeeded] = useState(false)
  const hideTimer = useRef(0)
  const drag = useRef(null)

  useEffect(() => {
    let frame = 0
    const place = () => {
      frame = 0
      const thumb = thumbRef.current
      const view = window.innerHeight
      const page = document.documentElement.scrollHeight
      const room = page - view
      setNeeded(room > 4)
      if (room <= 4) return
      const track = view - GAP * 2
      const height = Math.max(MIN_HEIGHT, (track * view) / page)
      const top = GAP + ((track - height) * window.scrollY) / room
      thumb.style.height = `${height}px`
      thumb.style.transform = `translateY(${top}px)`
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(place)
    }
    const onScroll = () => {
      schedule()
      setShown(true)
      clearTimeout(hideTimer.current)
      hideTimer.current = setTimeout(() => setShown(false), 1100)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(document.body)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', schedule)
    place()
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(hideTimer.current)
      observer.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', schedule)
    }
  }, [])

  function startDrag(event) {
    event.preventDefault()
    thumbRef.current.setPointerCapture(event.pointerId)
    drag.current = { y: event.clientY, scroll: window.scrollY }
    setDragging(true)
  }

  function moveDrag(event) {
    if (!drag.current) return
    const view = window.innerHeight
    const page = document.documentElement.scrollHeight
    const height = thumbRef.current.offsetHeight
    const ratio = (page - view) / (view - GAP * 2 - height)
    window.scrollTo({ top: drag.current.scroll + (event.clientY - drag.current.y) * ratio, behavior: 'instant' })
  }

  function endDrag() {
    drag.current = null
    setDragging(false)
  }

  return (
    <span
      ref={thumbRef}
      hidden={!needed}
      className={`scroll-thumb${shown ? ' is-shown' : ''}${dragging ? ' is-dragging' : ''}`}
      aria-hidden="true"
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <i />
    </span>
  )
}
