import { Skia, type SkImage, type SkTypeface } from '@shopify/react-native-skia'

export interface QueWordImage {
  image: SkImage
  width: number
  height: number
}

const cache = new Map<string, QueWordImage | null>()
const MAX_CACHE_ENTRIES = 1600

const remember = (key: string, value: QueWordImage | null) => {
  cache.delete(key)
  cache.set(key, value)
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) break
    cache.delete(oldest)
  }
}

const makeFont = (fontSize: number, typeface: SkTypeface | null, bold: boolean) => {
  const font = Skia.Font(typeface ?? undefined, fontSize)
  if (bold) font.setEmbolden(true)
  return font
}

export const measureQueWordWidth = (
  text: string,
  fontSize: number,
  typeface: SkTypeface | null,
  bold = false
) => {
  try {
    const font = makeFont(fontSize, typeface, bold)
    const width = font.getTextWidth(text)
    return Number.isFinite(width) && width > 0 ? width : 0
  } catch {
    return 0
  }
}

export const getQueWordImage = (
  text: string,
  fontSize: number,
  lineHeight: number,
  typeface: SkTypeface | null,
  fontKey: string,
  bold: boolean,
  dpr: number
): QueWordImage | null => {
  const key = `${fontKey}|${bold ? 1 : 0}|${fontSize}|${lineHeight}|${dpr}|${text}`
  if (cache.has(key)) {
    const hit = cache.get(key) ?? null
    remember(key, hit)
    return hit
  }
  try {
    const font = makeFont(fontSize * dpr, typeface, bold)
    const widthDp = font.getTextWidth(text) / dpr
    const widthPx = Math.max(1, Math.ceil(widthDp * dpr))
    const heightPx = Math.max(1, Math.ceil(lineHeight * dpr))
    const surface = Skia.Surface.Make(widthPx, heightPx)
    if (!surface) {
      remember(key, null)
      return null
    }
    const canvas = surface.getCanvas()
    const paint = Skia.Paint()
    paint.setAntiAlias(true)
    paint.setColor(Skia.Color('#ffffff'))
    const metrics = font.getMetrics()
    const baseline = (heightPx - (metrics.descent - metrics.ascent)) / 2 - metrics.ascent
    canvas.drawText(text, 0, baseline, paint, font)
    const image = surface.makeImageSnapshot()
    const entry: QueWordImage = {
      image,
      width: Number.isFinite(widthDp) && widthDp > 0 ? widthDp : 0,
      height: lineHeight,
    }
    remember(key, entry)
    return entry
  } catch {
    remember(key, null)
    return null
  }
}
