const LONGEST_SIDE = 2000

export async function shrinkImage(file) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height))
  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, width, height)
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  return canvas.toDataURL('image/jpeg', 0.88)
}

export function imagesFrom(fileList) {
  return Array.from(fileList ?? []).filter((file) => file.type.startsWith('image/'))
}

// Images and PDFs a freelancer can attach to the client's message.
export function filesFrom(fileList) {
  return Array.from(fileList ?? []).filter((file) => file.type.startsWith('image/') || file.type === 'application/pdf')
}

export function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('That file could not be opened.'))
    reader.readAsDataURL(file)
  })
}
