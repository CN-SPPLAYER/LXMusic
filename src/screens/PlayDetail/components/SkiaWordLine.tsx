import { memo, useMemo } from 'react'
import { View, type TextStyle } from 'react-native'
import { Skia, type FontWeight, type SkTypeface, type SkTypefaceFontProvider } from '@shopify/react-native-skia'
import {
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import SplitLyricText from './SplitLyricText'
import Text from '@/components/common/Text'
import { setSpText } from '@/utils/pixelRatio'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import { useQueTypeface } from '@/core/queLyricFont'

interface SkiaWordLineProps {
  text: string
  charStartMs: number[]
  charEndMs?: number[]
  lineEndTime: number
  unplayedColor: string
  playedColor: string
  size: number
  textAlign: 'left' | 'center' | 'right' | undefined
  fontWeight?: string
  lineHeight?: number
  isActive?: boolean
  playedActive?: boolean
  interludeStart?: number
  rnWidth?: number
  fallbackWidth?: number
  positionMs?: Readonly<SharedValue<number>>
  readOpacity?: Readonly<SharedValue<number>>
}

interface Geom {
  charX: number[]
  width: number
}

const parseWeight = (weight: string | undefined): number | null => {
  if (!weight) return null
  const n = weight === 'bold' ? 700 : Number(weight)
  return Number.isFinite(n) && n !== 400 ? n : null
}

const geomCache = new Map<string, Geom>()
const MAX_GEOM_CACHE = 128
const SKIA_LYRIC_FAMILY = 'lx_lyric_face'
const typefaceIds = new WeakMap<object, number>()
const typefaceProviders = new WeakMap<object, SkTypefaceFontProvider>()
let typefaceIdSeed = 0

const getTypefaceId = (typeface: SkTypeface) => {
  let id = typefaceIds.get(typeface)
  if (id == null) {
    typefaceIdSeed += 1
    id = typefaceIdSeed
    typefaceIds.set(typeface, id)
  }
  return id
}

const getTypefaceProvider = (typeface: SkTypeface) => {
  let provider = typefaceProviders.get(typeface)
  if (!provider) {
    provider = Skia.TypefaceFontProvider.Make()
    provider.registerFont(typeface, SKIA_LYRIC_FAMILY)
    typefaceProviders.set(typeface, provider)
  }
  return provider
}

const getGeom = (
  text: string,
  size: number,
  fontWeight: string | undefined,
  lineHeight: number | undefined,
  typeface: SkTypeface | null
): Geom | null => {
  if (!typeface) return null
  const fontSize = setSpText(size)
  const weight = parseWeight(fontWeight)
  const key = `${text}|${fontSize}|${weight ?? 0}|${lineHeight ?? 0}|${getTypefaceId(typeface)}`
  const cached = geomCache.get(key)
  if (cached) return cached
  try {
    const builder = Skia.ParagraphBuilder.Make({}, getTypefaceProvider(typeface))
    builder.pushStyle({
      color: Skia.Color('#000000'),
      fontSize,
      fontFamilies: [SKIA_LYRIC_FAMILY],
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
    const geom: Geom = { charX, width: Math.ceil(inkWidth) }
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
    charEndMs,
    lineEndTime,
    unplayedColor,
    playedColor,
    size,
    textAlign,
    fontWeight = '400',
    lineHeight,
    isActive = false,
    playedActive = isActive,
    interludeStart = 0,
    rnWidth,
    fallbackWidth,
    positionMs,
    readOpacity,
  }: SkiaWordLineProps) => {
    const weight = parseWeight(fontWeight)
    const { typeface } = useQueTypeface((weight ?? 400) >= 600)
    const geom = useMemo(
      () => getGeom(text, size, fontWeight, lineHeight, typeface),
      [text, size, fontWeight, lineHeight, typeface]
    )
    const fallback = fallbackWidth && fallbackWidth > 0 && fallbackWidth < 4096
      ? Math.ceil(fallbackWidth)
      : 0
    const fullW = rnWidth && rnWidth > 0
      ? Math.ceil(rnWidth)
      : geom
        ? geom.width + 1
        : fallback
    const scaledXs = useMemo(() => {
      if (!fullW) return []
      if (geom && geom.width > 0) {
        const ratio = fullW / geom.width
        return geom.charX.map((x) => x * ratio)
      }
      return charStartMs.map((_, index) => fullW * index / Math.max(1, charStartMs.length))
    }, [geom, fullW, charStartMs])
    const position = positionMs ?? getCurrentPositionMsShared()
    const playedOpacity = useSharedValue(playedActive ? 1 : 0)
    useAnimatedReaction(
      () => {
        if (!playedActive) return 0
        if (interludeStart > 0 && position.value >= interludeStart) return 0
        return 1
      },
      (target, previous) => {
        if (target === previous) return
        playedOpacity.value = target ? 1 : withTiming(0, { duration: 90 })
      },
      [playedActive, interludeStart, position]
    )
    const clip = useDerivedValue(() => {
      const t = position.value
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
          const t1 = charEndMs?.[i] ?? (isLast ? lineEndTime : times[i + 1])
          const x0 = xs[i] ?? 0
          const x1 = isLast ? fullW : (xs[i + 1] ?? fullW)
          if (t1 <= t0) {
            x = x1
          } else {
            const f = Math.min(1, (t - t0) / (t1 - t0))
            x = x0 + f * (x1 - x0)
            if (x < 0) x = 0
            else if (x > fullW) x = fullW
          }
        }
      }
      return Math.max(0, Math.min(fullW, x))
    }, [position, charStartMs, charEndMs, scaledXs, fullW, lineEndTime])
    const visibleOpacity = useDerivedValue(() => readOpacity ? readOpacity.value : playedOpacity.value)
    const style: TextStyle = {
      textAlign,
      fontWeight: fontWeight as TextStyle['fontWeight'],
      lineHeight,
      textShadowRadius: 0,
      textShadowColor: 'transparent',
    }
    const alignSelf =
      textAlign === 'center' ? 'center' : textAlign === 'right' ? 'flex-end' : 'flex-start'
    if (!fullW) {
      return (
        <View style={{ alignSelf }}>
          <Text size={size} color={unplayedColor} style={style} numberOfLines={1}>{text}</Text>
        </View>
      )
    }
    return (
      <View accessible accessibilityLabel={text} style={{ alignSelf }}>
        <SplitLyricText
          text={text}
          width={fullW}
          clip={clip}
          size={size}
          style={style}
          played={playedColor}
          unplayed={unplayedColor}
          playedOpacity={visibleOpacity}
        />
      </View>
    )
  }
)

export default memo(SkiaWordLine)
