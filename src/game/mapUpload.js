// Browser side of map uploads: read the picked image and re-encode it small enough to send.
import { UPLOAD_LIMITS } from './terrain.js'

async function loadImage (file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function readImageSize (file) {
  const img = await loadImage(file)
  return { width: img.naturalWidth, height: img.naturalHeight }
}

function toBlob (canvas, quality) {
  return new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality))
}

function blobToBase64 (blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** WebP, at most UPLOAD_LIMITS.maxSide px per side and maxBytes. Returns { mime, data (base64) }. */
export async function encodeMapImage (file) {
  const img = await loadImage(file)
  let scale = Math.min(1, UPLOAD_LIMITS.maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  for (let attempt = 0; attempt < 8; attempt++) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.88, 0.75, 0.6]) {
      const blob = await toBlob(canvas, quality)
      if (blob && blob.type === 'image/webp' && blob.size <= UPLOAD_LIMITS.maxBytes) {
        return { mime: 'image/webp', data: await blobToBase64(blob) }
      }
    }
    scale *= 0.75
  }
  throw new Error('ภาพใหญ่เกินไป บีบอัดให้ไม่เกิน 3 MB ไม่ได้')
}
