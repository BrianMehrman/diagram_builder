import type { ExportResult } from './types'

/** Pixels per unit of the drawing, so that text stays sharp */
const SCALE = 2

/** Draws the SVG at a data URL into a PNG */
async function drawPng(svgUrl: string): Promise<Blob> {
  const image = new Image()
  image.src = svgUrl
  await image.decode()

  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth * SCALE
  canvas.height = image.naturalHeight * SCALE
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser cannot draw a PNG')
  context.drawImage(image, 0, 0, canvas.width, canvas.height)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('This browser cannot draw a PNG')
  return blob
}

/** The PNG file of an export for which the server sent an SVG data URL */
export async function toPngResult(received: ExportResult): Promise<ExportResult> {
  const content = await drawPng(received.content as string)
  return {
    ...received,
    content,
    mimeType: 'image/png',
    extension: 'png',
    filename: received.filename.replace(/\.[^.]*$/, '') + '.png',
    stats: { ...received.stats, size: content.size },
  }
}
