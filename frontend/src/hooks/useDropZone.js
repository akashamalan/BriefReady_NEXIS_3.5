import { useEffect, useRef, useState } from 'react'
import { imagesFrom } from '@/lib/images'

const carriesFiles = (event) => Array.from(event.dataTransfer?.types ?? []).includes('Files')

export function useDropZone(onDropImages) {
  const [active, setActive] = useState(false)
  const depth = useRef(0)

  useEffect(() => {
    const stopBrowserFromOpeningFile = (event) => {
      if (carriesFiles(event)) event.preventDefault()
    }
    window.addEventListener('dragover', stopBrowserFromOpeningFile)
    window.addEventListener('drop', stopBrowserFromOpeningFile)
    return () => {
      window.removeEventListener('dragover', stopBrowserFromOpeningFile)
      window.removeEventListener('drop', stopBrowserFromOpeningFile)
    }
  }, [])

  const handlers = {
    onDragEnter(event) {
      if (!carriesFiles(event)) return
      event.preventDefault()
      depth.current += 1
      setActive(true)
    },
    onDragOver(event) {
      if (carriesFiles(event)) event.preventDefault()
    },
    onDragLeave(event) {
      if (!carriesFiles(event)) return
      depth.current = Math.max(0, depth.current - 1)
      if (depth.current === 0) setActive(false)
    },
    onDrop(event) {
      if (!carriesFiles(event)) return
      event.preventDefault()
      depth.current = 0
      setActive(false)
      const images = imagesFrom(event.dataTransfer.files)
      if (images.length) onDropImages(images)
    },
  }

  return [active, handlers]
}
