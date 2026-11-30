/** A cover is a 2:3 book. Photos are cut to that and made small enough to travel inside the book's own row. */
const WIDTH = 400
const HEIGHT = 600
/** The server refuses covers longer than 200 000 characters; stay well under. */
export const MAX_COVER = 150_000

/** Whether a string can be a book's cover: a web address, or a small photo kept as a data URL. */
export function isCover(url: string | null | undefined): url is string {
  return !!url && (url.startsWith('https://') || (/^data:image\/(jpeg|webp|png);base64,/.test(url) && url.length <= 200_000))
}

/** The part of a `width`×`height` picture that fills a 2:3 cover, centred. */
export function coverCrop(width: number, height: number): { x: number; y: number; w: number; h: number } {
  const wanted = WIDTH / HEIGHT
  if (width / height > wanted) {
    const w = Math.round(height * wanted)
    return { x: Math.round((width - w) / 2), y: 0, w, h: height }
  }
  const h = Math.round(width / wanted)
  return { x: 0, y: Math.round((height - h) / 2), w: width, h }
}

async function load(file: Blob): Promise<{ image: CanvasImageSource; width: number; height: number; done: () => void }> {
  if ('createImageBitmap' in globalThis) {
    try {
      const bitmap = await createImageBitmap(file)
      return { image: bitmap, width: bitmap.width, height: bitmap.height, done: () => bitmap.close() }
    } catch {
      // Some formats only open as an <img>.
    }
  }
  const url = URL.createObjectURL(file)
  const image = new Image()
  image.src = url
  await image.decode()
  return { image, width: image.naturalWidth, height: image.naturalHeight, done: () => URL.revokeObjectURL(url) }
}

/** A photo left between pages: a square this big, well under what the server takes. */
const SQUARE = 640
const MAX_PHOTO = 90_000

/** The first of these qualities that makes a picture small enough. */
function squeezed(canvas: HTMLCanvasElement, max: number, qualities: number[]): string {
  for (const quality of qualities) {
    const url = canvas.toDataURL('image/jpeg', quality)
    if (url.length <= max) return url
  }
  throw new Error('too big')
}

/**
 * Turns a photo into a small square, as a data URL, to leave between pages. It is drawn again from its
 * pixels, so nothing else that was in the file (where it was taken, say) goes with it.
 */
export async function photoFromFile(file: Blob): Promise<string> {
  const { image, width, height, done } = await load(file)
  try {
    if (!width || !height) throw new Error('empty')
    const side = Math.min(width, height)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SQUARE
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas')
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, SQUARE, SQUARE)
    return squeezed(canvas, MAX_PHOTO, [0.8, 0.7, 0.58, 0.46, 0.34, 0.22])
  } finally {
    done()
  }
}

/** A drawing as a small picture: the ink alone if it fits, or on its paper. */
export function drawingFromCanvas(drawn: HTMLCanvasElement): string | null {
  const ink = drawn.toDataURL('image/png')
  if (ink.length <= MAX_PHOTO) return ink
  const canvas = document.createElement('canvas')
  canvas.width = drawn.width
  canvas.height = drawn.height
  const context = canvas.getContext('2d')
  if (!context) return null
  context.fillStyle = '#f6eed7'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(drawn, 0, 0)
  try {
    return squeezed(canvas, MAX_PHOTO, [0.8, 0.6, 0.4])
  } catch {
    return null
  }
}

/** Turns a photo from the camera or the gallery into a small cover, as a data URL. */
export async function coverFromFile(file: Blob): Promise<string> {
  const { image, width, height, done } = await load(file)
  try {
    if (!width || !height) throw new Error('empty')
    const crop = coverCrop(width, height)
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH
    canvas.height = HEIGHT
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas')
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, crop.x, crop.y, crop.w, crop.h, 0, 0, WIDTH, HEIGHT)
    for (const quality of [0.78, 0.66, 0.54, 0.42, 0.3]) {
      const url = canvas.toDataURL('image/jpeg', quality)
      if (url.length <= MAX_COVER) return url
    }
    throw new Error('too big')
  } finally {
    done()
  }
}
