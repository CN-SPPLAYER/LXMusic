import { memo, useMemo } from 'react'
import { PixelRatio, View, type TextStyle } from 'react-native'
import { Canvas, Paragraph, Rect, LinearGradient, Skia, type FontWeight, type SkParagraph } from '@shopify/react-native-skia'
import { useDerivedValue } from 'react-native-reanimated'
import SplitLyricText from './SplitLyricText'
import Text from '@/components/common/Text'
import { setSpText } from '@/utils/pixelRatio'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'

interface SkiaWordLineProps {
  text: string
  charStartMs: number[]
  lineEndTime: number
  unplayedColor: string
  playedColor: string
  size: number
  textAlign: 'left' | 'center' | 'right' | undefined
  fontWeight?: string
  lineHeight?: number
  isActive?: boolean
  rnWidth?: number
  fallbackWidth?: number
}

interface Geom {
  charX: number[]
  paragraph: SkParagraph
  layoutWidth: number
  width: number
  height: number
  y: number
}

const parseWeight = (weight: string | undefined): number | null => {
  if (!weight) return null
  const n = weight === 'bold' ? 700 : Number(weight)
  return Number.isFinite(n) && n !== 400 ? n : null
}

const geomCache = new Map<string, Geom>()
const MAX_GEOM_CACHE = 128

const getGeom = (
  text: string,
  size: number,
  fontWeight: string | undefined,
  lineHeight: number | undefined
): Geom | null => {
  const fontSize = setSpText(size)
  const weight = parseWeight(fontWeight)
  const key = `${text}|${fontSize}|${weight ?? 0}|${lineHeight ?? 0}`
  const cached = geomCache.get(key)
  if (cached) return cached
  try {
    const builder = Skia.ParagraphBuilder.Make({})
    builder.pushStyle({
      color: Skia.Color('#000000'),
      fontSize,
      ...(weight ? { fontStyle: { weight: weight as FontWeight } } : null),
      ...(lineHeight
        ? { heightMultiplier: lineHeight / fontSize, halfLeading: 1 as unknown as boolean }
        : null),
    })
    builder.addText(text)
    const paragraph = builder.build()
    const layoutWidth = Math.max(4096, text.length * fontSize * 2)
    paragraph.layout(layoutWidth)
    const charX: number[] = []
    let prev = 0
    for (let i = 0; i < text.length; i++) {
      const r = paragraph.getRectsForRange(i, i + 1)[0]
      const x = r ? r.x : prev
      charX.push(x)
      prev = x
    }
    let inkWidth = 0
    for (let i = text.length - 1; i >= 0; i--) {
      if (/^\s$/.test(text[i])) continue
      const r = paragraph.getRectsForRange(i, i + 1)[0]
      if (r) {
        inkWidth = r.x + r.width
        break
      }
    }
    if (inkWidth <= 0) inkWidth = paragraph.getLongestLine()
    if (!Number.isFinite(inkWidth) || inkWidth <= 0) return null
    const height = lineHeight ?? Math.ceil(fontSize * 1.3)
    const geom: Geom = {
      charX,
      paragraph,
      layoutWidth,
      width: Math.ceil(inkWidth),
      height,
      y: (height - paragraph.getHeight()) / 2,
    }
    if (geomCache.size >= MAX_GEOM_CACHE) geomCache.delete(geomCache.keys().next().value!)
    geomCache.set(key, geom)
    return geom
  } catch {
    return null
  }
}

const SkiaWordLine = memo(
  ({
    text,
    charStartMs,
    lineEndTime,
    unplayedColor,
    playedColor,
    size,
    textAlign,
    fontWeight = '400',
    lineHeight,
    isActive = false,
    rnWidth,
    fallbackWidth,
  }: SkiaWordLineProps) => {
    const geom = useMemo(
      () => getGeom(text, size, fontWeight, lineHeight),
      [text, size, fontWeight, lineHeight]
    )
    const fallback = fallbackWidth && fallbackWidth > 0 && fallbackWidth < 4096
      ? Math.ceil(fallbackWidth)
      : 0
    const fullW = rnWidth && rnWidth > 0
      ? Math.ceil(rnWidth)
      : geom?.width ?? fallback
    const scaledXs = useMemo(() => {
      if (!fullW) return []
      if (geom && geom.width > 0) {
        const ratio = fullW / geom.width
        return geom.charX.map((x) => x * ratio)
      }
      return charStartMs.map((_, index) => fullW * index / Math.max(1, charStartMs.length))
    }, [geom, fullW, charStartMs])
    const positionMs = getCurrentPositionMsShared()
    const clip = useDerivedValue(() => {
      const t = positionMs.value
      const times = charStartMs
      const xs = scaledXs
      const n = times.length
      let x = 0
      if (n > 0 && fullW > 0 && t > times[0]) {
        if (t >= lineEndTime) {
          x = fullW
        } else {
          let lo = 0
          let hi = n - 1
          let i = 0
          while (lo <= hi) {
            const mid = (lo + hi) >> 1
            if (times[mid] <= t) {
              i = mid
              lo = mid + 1
            } else {
              hi = mid - 1
            }
          }
          const t0 = times[i]
          const isLast = i === n - 1
          const t1 = isLast ? lineEndTime : times[i + 1]
          const x0 = xs[i] ?? 0
          const x1 = isLast ? fullW : (xs[i + 1] ?? fullW)
          if (t1 <= t0) {
            x = x1
          } else {
            const f = (t - t0) / (t1 - t0)
            x = x0 + f * (x1 - x0)
            if (x < 0) x = 0
            else if (x > fullW) x = fullW
          }
        }
      }
      return Math.max(0, Math.min(fullW, x))
    }, [positionMs, charStartMs, scaledXs, fullW, lineEndTime])
    const stops = useDerivedValue(() => {
      const fraction = fullW > 0 ? clip.value / fullW : 0
      return [0, fraction, fraction, 1]
    }, [clip, fullW])
    const style: TextStyle = {
      textAlign,
      fontWeight: fontWeight as TextStyle['fontWeight'],
      lineHeight,
      textShadowRadius: 0,
      textShadowColor: 'transparent',
    }
    const alignSelf =
      textAlign === 'center' ? 'center' : textAlign === 'right' ? 'flex-end' : 'flex-start'
    if (!isActive || !fullW || !charStartMs.length) {
      return <Text size={size} color={unplayedColor} style={style} numberOfLines={1}>{text}</Text>
    }
    if (!geom || fullW * PixelRatio.get() > 4096) {
      return (
        <View style={{ alignSelf }}>
          <SplitLyricText text={text} width={fullW} clip={clip} size={size} style={style}
            played={playedColor} unplayed={unplayedColor} />
        </View>
      )
    }
    return (
      <View accessible accessibilityLabel={text} style={{ alignSelf, width: fullW, height: geom.height }}>
        <Canvas style={{ width: fullW, height: geom.height }}>
          <Paragraph paragraph={geom.paragraph} x={0} y={geom.y} width={geom.layoutWidth} />
          <Rect x={0} y={0} width={fullW} height={geom.height} blendMode="srcIn">
            <LinearGradient start={{ x: 0, y: 0 }} end={{ x: fullW, y: 0 }}
              colors={[playedColor, playedColor, unplayedColor, unplayedColor]}
              positions={stops as unknown as number[]} />
          </Rect>
        </Canvas>
      </View>
    )
  }
)

export default memo(SkiaWordLine)
