import { useEffect, useState } from 'react'
import { AlphaType, ColorType, Skia, type SkImage } from '@shopify/react-native-skia'
import RNFS from 'react-native-fs'
import { Image } from 'react-native'
import { defaultHeaders } from '@/components/common/Image'
import { analyzeCover, getCachedCoverAnalysis } from '@/utils/hooks/coverAnalysis'

const DEFAULT_COLORS: [string, string, string] = ['#00b1ee', '#9d4edd', '#00ea64']
const COVER_SIZE = 32
const imageCache = new Map<string, SkImage | null>()
const imageInflight = new Map<string, Promise<SkImage | null>>()

export const resolveQueColors = (palette?: string[]): [string, string, string] => {
  const colors = (palette ?? []).filter(Boolean)
  const color1 = colors[0] || DEFAULT_COLORS[0]
  const color2 = colors[1] || DEFAULT_COLORS[1]
  const color3 = colors[2] || (colors.length === 2 ? colors[0] : DEFAULT_COLORS[2])
  return [color1, color2, color3]
}

export const useQueCoverColors = (picUrl?: string | null): [string, string, string] => {
  const [colors, setColors] = useState<[string, string, string]>(() =>
    resolveQueColors(getCachedCoverAnalysis(picUrl ?? undefined)?.palette)
  )
  useEffect(() => {
    if (!picUrl) {
      setColors(DEFAULT_COLORS)
      return
    }
    const cached = getCachedCoverAnalysis(picUrl)?.palette
    if (cached) setColors(resolveQueColors(cached))
    let cancelled = false
    void analyzeCover(picUrl).then((result) => {
      if (cancelled) return
      setColors(resolveQueColors(result?.palette))
    })
    return () => {
      cancelled = true
    }
  }, [picUrl])
  return colors
}

const loadEncodedData = async (picUrl: string) => {
  if (/^https?:/i.test(picUrl)) {
    try {
      const res = await fetch(picUrl, { headers: defaultHeaders })
      if (res.ok) {
        const bytes = new Uint8Array(await res.arrayBuffer())
        if (bytes.length > 0) return Skia.Data.fromBytes(bytes)
      }
    } catch {}
  }
  try {
    const data = await Skia.Data.fromURI(picUrl)
    if (data) return data
  } catch {}
  try {
    const path = picUrl.replace(/^file:\/\//i, '')
    if (path && !/^[a-z]+:\/\//i.test(path)) {
      const base64 = await RNFS.readFile(path, 'base64')
      if (base64) return Skia.Data.fromBase64(base64)
    }
  } catch {}
  return null
}

const boxBlur = (data: Uint8Array, width: number, height: number, radius: number, iterations: number) => {
  const count = radius * 2 + 1
  const buffer = new Uint8Array(data.length)
  for (let it = 0; it < iterations; it++) {
    for (let y = 0; y < height; y++) {
      const row = y * width * 4
      for (let x = 0; x < width; x++) {
        let r = 0
        let g = 0
        let b = 0
        for (let k = -radius; k <= radius; k++) {
          const xx = Math.max(0, Math.min(width - 1, x + k))
          const p = row + xx * 4
          r += data[p]
          g += data[p + 1]
          b += data[p + 2]
        }
        const o = row + x * 4
        buffer[o] = Math.floor(r / count)
        buffer[o + 1] = Math.floor(g / count)
        buffer[o + 2] = Math.floor(b / count)
        buffer[o + 3] = 255
      }
    }
    for (let y = 0; y < height; y++) {
      const row = y * width * 4
      for (let x = 0; x < width; x++) {
        let r = 0
        let g = 0
        let b = 0
        for (let k = -radius; k <= radius; k++) {
          const yy = Math.max(0, Math.min(height - 1, y + k))
          const p = yy * width * 4 + x * 4
          r += buffer[p]
          g += buffer[p + 1]
          b += buffer[p + 2]
        }
        const o = row + x * 4
        data[o] = Math.floor(r / count)
        data[o + 1] = Math.floor(g / count)
        data[o + 2] = Math.floor(b / count)
        data[o + 3] = 255
      }
    }
  }
}

const processCover = (pixels: Uint8Array) => {
  const count = COVER_SIZE * COVER_SIZE
  let sr = 0
  let sg = 0
  let sb = 0
  let sw = 0
  let minA = 255
  for (let i = 0; i < count; i++) {
    const p = i * 4
    const a = pixels[p + 3] / 255
    sr += pixels[p] * a
    sg += pixels[p + 1] * a
    sb += pixels[p + 2] * a
    sw += a
    if (pixels[p + 3] < minA) minA = pixels[p + 3]
  }
  if (minA < 255) {
    const mr = sw > 0 ? sr / sw : 0
    const mg = sw > 0 ? sg / sw : 0
    const mb = sw > 0 ? sb / sw : 0
    for (let i = 0; i < count; i++) {
      const p = i * 4
      const a = pixels[p + 3] / 255
      pixels[p] = Math.round(mr + (pixels[p] - mr) * a)
      pixels[p + 1] = Math.round(mg + (pixels[p + 1] - mg) * a)
      pixels[p + 2] = Math.round(mb + (pixels[p + 2] - mb) * a)
      pixels[p + 3] = 255
    }
  }
  const preContrast = 0.5
  const sat = 2.6
  const contrast = 1.4
  const bright = 0.8
  for (let i = 0; i < count; i++) {
    const p = i * 4
    let r = (pixels[p] - 128) * preContrast + 128
    let g = (pixels[p + 1] - 128) * preContrast + 128
    let b = (pixels[p + 2] - 128) * preContrast + 128
    const gray = r * 0.3 + g * 0.59 + b * 0.11
    r = gray + (r - gray) * sat
    g = gray + (g - gray) * sat
    b = gray + (b - gray) * sat
    r = (r - 128) * contrast + 128
    g = (g - 128) * contrast + 128
    b = (b - 128) * contrast + 128
    r *= bright
    g *= bright
    b *= bright
    pixels[p] = Math.max(0, Math.min(255, Math.round(r)))
    pixels[p + 1] = Math.max(0, Math.min(255, Math.round(g)))
    pixels[p + 2] = Math.max(0, Math.min(255, Math.round(b)))
    pixels[p + 3] = 255
  }
  boxBlur(pixels, COVER_SIZE, COVER_SIZE, 2, 4)
}

export const decodeQueCoverImage = async (picUrl: string): Promise<SkImage | null> => {
  if (imageCache.has(picUrl)) return imageCache.get(picUrl) ?? null
  const running = imageInflight.get(picUrl)
  if (running) return running
  const task = (async () => {
    try {
      const data = await loadEncodedData(picUrl)
      if (!data) return null
      const source = Skia.Image.MakeImageFromEncoded(data)
      if (!source) return null
      const surface = Skia.Surface.MakeOffscreen(COVER_SIZE, COVER_SIZE)
      if (!surface) return null
      surface
        .getCanvas()
        .drawImageRect(
          source,
          Skia.XYWHRect(0, 0, source.width(), source.height()),
          Skia.XYWHRect(0, 0, COVER_SIZE, COVER_SIZE),
          Skia.Paint()
        )
      const snapshot = surface.makeImageSnapshot()
      const raw = snapshot.readPixels(0, 0, {
        width: COVER_SIZE,
        height: COVER_SIZE,
        colorType: ColorType.RGBA_8888,
        alphaType: AlphaType.Unpremul,
      })
      if (!raw || raw instanceof Float32Array) return null
      const pixels = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength)
      processCover(pixels)
      const image = Skia.Image.MakeImage(
        {
          width: COVER_SIZE,
          height: COVER_SIZE,
          colorType: ColorType.RGBA_8888,
          alphaType: AlphaType.Unpremul,
        },
        Skia.Data.fromBytes(pixels),
        COVER_SIZE * 4
      )
      imageCache.set(picUrl, image)
      return image
    } catch {
      imageCache.set(picUrl, null)
      return null
    } finally {
      imageInflight.delete(picUrl)
    }
  })()
  imageInflight.set(picUrl, task)
  return task
}

export const useQueCoverImage = (picUrl?: string | null): SkImage | null => {
  const [image, setImage] = useState<SkImage | null>(() =>
    picUrl ? (imageCache.get(picUrl) ?? null) : null
  )
  useEffect(() => {
    if (!picUrl) {
      setImage(null)
      return
    }
    const cached = imageCache.get(picUrl)
    if (cached) {
      setImage(cached)
      return
    }
    setImage(null)
    let cancelled = false
    void decodeQueCoverImage(picUrl).then((next) => {
      if (cancelled) return
      setImage(next)
    })
    return () => {
      cancelled = true
    }
  }, [picUrl])
  return image
}

export interface QueCoverSnapshot {
  pic: string
  image: SkImage | null
  colors: [string, string, string]
}

export const useQueCoverSnapshot = (pic: string) => {
  const [snapshot, setSnapshot] = useState<QueCoverSnapshot | null>(null)
  useEffect(() => {
    if (!pic) {
      setSnapshot(null)
      return
    }
    let cancelled = false
    void Promise.all([
      decodeQueCoverImage(pic),
      analyzeCover(pic),
      /^https?:/i.test(pic) ? Image.prefetch(pic).catch(() => false) : Promise.resolve(true),
    ]).then(([image, analysis]) => {
      if (!cancelled) setSnapshot(image || analysis ? { pic, image, colors: resolveQueColors(analysis?.palette) } : null)
    }).catch(() => {
      if (!cancelled) setSnapshot(null)
    })
    return () => { cancelled = true }
  }, [pic])
  return snapshot
}
