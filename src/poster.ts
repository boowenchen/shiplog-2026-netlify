import type { Palette, Review } from '../shared/model'

const paper = '#F4EFE6'
const ink = '#0D1117'
const mono = '"IBM Plex Mono", monospace'
const condensed = '"Barlow Condensed", "Arial Narrow", sans-serif'
const editorial = '"Instrument Serif", Georgia, serif'

const plates: Record<Palette, { number: string; name: string; accent: string }> = {
  cobalt: { number: '01', name: 'Orbital study', accent: '#254CCD' },
  vermilion: { number: '02', name: 'Signal study', accent: '#A83B25' },
  evergreen: { number: '03', name: 'Terrain study', accent: '#22604C' },
}

function wrap(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  let line = ''

  for (const word of text.trim().split(/\s+/u)) {
    const candidate = line ? `${line} ${word}` : word
    if (context.measureText(candidate).width <= maxWidth) {
      line = candidate
      continue
    }
    if (line) lines.push(line)
    line = ''
    for (const character of Array.from(word)) {
      if (line && context.measureText(line + character).width > maxWidth) {
        lines.push(line)
        line = ''
      }
      line += character
    }
  }
  if (line) lines.push(line)
  return lines
}

function fitTitle(context: CanvasRenderingContext2D, title: string, width: number) {
  const availableHeight = 192
  for (let size = 82; size >= 18; size -= 2) {
    context.font = `italic 400 ${size}px ${editorial}`
    const lines = wrap(context, title, width)
    const step = Math.ceil(size * 0.99)
    if (lines.length * step <= availableHeight) return { lines, size, step }
  }
  // This branch is reserved for editions with unusually long historical titles.
  context.font = `italic 400 16px ${editorial}`
  return { lines: wrap(context, title, width), size: 16, step: 17 }
}

function truncate(context: CanvasRenderingContext2D, value: string, maxWidth: number) {
  if (context.measureText(value).width <= maxWidth) return value
  const glyphs = Array.from(value)
  while (glyphs.length && context.measureText(glyphs.join('') + '…').width > maxWidth) {
    glyphs.pop()
  }
  return glyphs.join('').trimEnd() + '…'
}

function printLabel(context: CanvasRenderingContext2D, text: string, x: number, y: number, size = 14) {
  context.font = `400 ${size}px ${mono}`
  context.fillText(text.toUpperCase(), x, y)
}

function drawPlate(context: CanvasRenderingContext2D, image: HTMLImageElement) {
  const box = { x: 36, y: 99, width: 534, height: 395 }
  const scale = Math.max(box.width / image.naturalWidth, box.height / image.naturalHeight)
  const width = box.width / scale
  const height = box.height / scale
  context.drawImage(image, (image.naturalWidth - width) / 2, (image.naturalHeight - height) / 2,
    width, height, box.x, box.y, box.width, box.height)
  context.lineWidth = 1
  context.strokeStyle = ink
  context.strokeRect(box.x + 0.5, box.y + 0.5, box.width - 1, box.height - 1)
}

function drawMetric(context: CanvasRenderingContext2D, x: number, label: string, text: string, width: number) {
  context.font = `700 38px ${condensed}`
  context.fillText(truncate(context, text, width), x, 581)
  printLabel(context, label, x, 606, 13)
}

function renderCard(context: CanvasRenderingContext2D, image: HTMLImageElement, review: Review) {
  const plate = plates[review.themePalette]
  context.fillStyle = paper
  context.fillRect(0, 0, 1200, 630)
  context.fillStyle = ink
  context.font = `700 49px ${condensed}`
  context.fillText('ShipLog', 36, 63)
  const brandEnd = 36 + context.measureText('ShipLog').width + 14
  context.fillStyle = plate.accent
  context.fillRect(brandEnd, 31, 59, 28)
  context.fillStyle = '#FFFFFF'
  printLabel(context, '2026', brandEnd + 9, 51, 17)
  context.fillStyle = ink
  context.textAlign = 'right'
  printLabel(context, 'The Builder Yearbook   /   Collector Series', 1164, 53, 16)
  context.textAlign = 'left'
  context.fillRect(36, 77, 1128, 2)

  drawPlate(context, image)
  context.fillStyle = ink
  printLabel(context, `FIG. ${plate.number}   /   ${plate.name}`, 36, 517, 13)
  context.textAlign = 'right'
  printLabel(context, 'ShipLog Press', 570, 517, 13)
  context.textAlign = 'left'

  const x = 612
  const width = 552
  context.fillStyle = plate.accent
  context.fillRect(x, 105, 34, 4)
  printLabel(context, '2026 Builder Archetype', x + 48, 113)
  const title = fitTitle(context, review.narrative.title, width - 8)
  context.fillStyle = ink
  let y = 139 + title.size * 0.82
  for (const line of title.lines) {
    context.fillText(line, x, y)
    y += title.step
  }

  // The manifesto is an excerpt. Reserve the byline and metrics independently.
  const excerptY = Math.max(306, y - title.step + 45)
  const availableLines = Math.max(1, Math.floor((441 - excerptY) / 27) + 1)
  context.font = '400 21px Arial, sans-serif'
  const fullExcerpt = wrap(context, review.narrative.manifesto, width - 12)
  fullExcerpt.slice(0, availableLines).forEach((line, index) => {
    let content = line
    if (index === availableLines - 1 && fullExcerpt.length > availableLines) {
      content = truncate(context, line.trimEnd() + '…', width - 12)
    }
    context.fillText(content, x, excerptY + index * 27)
  })
  context.fillStyle = plate.accent
  const source = { sample: 'Editorial sample', offline: 'Offline synthesis', gateway: 'Public edition' }[review.narrative.source]
  printLabel(context, source, x, 510)

  context.fillStyle = ink
  context.fillRect(36, 534, 1128, 2)
  context.font = `700 33px ${condensed}`
  context.fillText(truncate(context, review.displayName, 396), 36, 578)
  context.font = `400 15px ${mono}`
  context.fillText(truncate(context, `@${review.handle}`, 396), 36, 606)
  context.fillStyle = '#A29E93'
  for (const separator of [451, 670, 887]) context.fillRect(separator, 551, 1, 53)
  context.fillStyle = ink
  const count = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
  drawMetric(context, 473, 'Repositories', count.format(review.stats.repoCount), 184)
  drawMetric(context, 691, 'Repo stars', count.format(review.stats.stars), 178)
  drawMetric(context, 910, 'Leading language', review.stats.languages[0]?.name ?? 'Unlisted', 246)
}

/** Render and download a same-origin, fixed-resolution collector print. */
export async function exportCollector(review: Review): Promise<void> {
  const image = new Image()
  image.src = `/plates/${review.themePalette}.webp`
  await Promise.all([
    image.decode(),
    document.fonts.load(`700 49px ${condensed}`),
    document.fonts.load(`italic 400 82px ${editorial}`),
    document.fonts.load(`400 15px ${mono}`),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 630
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser could not open the print canvas.')
  renderCard(context, image, review)
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(result => result ? resolve(result) : reject(new Error('The PNG could not be created.')), 'image/png')
  })
  const url = URL.createObjectURL(blob)
  const download = document.createElement('a')
  download.href = url
  download.download = `shiplog-2026-${review.slug}.png`
  document.body.append(download)
  try {
    download.click()
  } finally {
    download.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
