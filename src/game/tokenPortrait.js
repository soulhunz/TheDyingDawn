const SIZE = 96

export async function createRoomPortraits (card) {
  if (!card.portrait) return { portrait: null, fullPortrait: null }
  const image = await createImageBitmap(card.portrait)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIZE
    const context = canvas.getContext('2d')
    context.fillStyle = '#17120e'
    context.fillRect(0, 0, SIZE, SIZE)
    if (card.portraitMode === 'head') {
      const { x = 50, y = 20, zoom = 1 } = card.crop ?? {}
      const side = Math.min(image.width, image.height) / zoom
      context.drawImage(image, (image.width - side) * x / 100, (image.height - side) * y / 100,
        side, side, 0, 0, SIZE, SIZE)
    } else {
      const scale = SIZE / Math.max(image.width, image.height)
      const width = image.width * scale
      const height = image.height * scale
      context.drawImage(image, (SIZE - width) / 2, (SIZE - height) / 2, width, height)
    }
    const portrait = canvas.toDataURL('image/jpeg', 0.72)
    let fullPortrait = encodeFullPortrait(canvas, image, 192, 288, 0.82)
    if (fullPortrait.length > 32_000) fullPortrait = encodeFullPortrait(canvas, image, 144, 216, 0.62)
    return { portrait, fullPortrait }
  } finally {
    image.close()
  }
}

function encodeFullPortrait (canvas, image, maxWidth, maxHeight, quality) {
  const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height)
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const context = canvas.getContext('2d')
  context.fillStyle = '#17120e'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', quality)
}
