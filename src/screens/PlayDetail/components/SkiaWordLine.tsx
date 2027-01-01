import { memo, useMemo } from 'react'
import { Text as RNText, View, type TextStyle } from 'react-native'
import { Skia, type SkTypeface } from '@shopify/react-native-skia'
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  type SharedValue,
} from 'react-native-reanimated'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'

interface SkiaWordLineProps {
  text: string
  charStartMs: number[]
  lineEndTime: number
  playedColor: string
  unplayedColor: string
  fontSize: number
  fontWeight: string
  lineHeight: number
  textAlign?: 'left' | 'center' | 'right'
  isActive?: boolean
  rnWidth?: number
  fallbackWidth?: number
  fontFamily?: string
  typeface?: SkTypeface | null
  baseOpacity?: number
  overlayOpacity?: SharedValue<number>
  freezeAt?: number
  aheadMs?: number
}

const FONT_KEY = 'lx_lyric_word'

const parseWeight = (value?: string): number | undefined => {
  if (!value) return undefined
  const weight = Number(value)
  if (!Number.isFinite(weight) || weight === 400) return undefined
  return weight
}

const SkiaWordLine = memo(
  ({
    text,
    charStartMs,
    lineEndTime,
    playedColor,
    unplayedColor,
    fontSize,
    fontWeight,
    lineHeight,
    textAlign,
    isActive = false,
    rnWidth = 0,
    fallbackWidth = 0,
    fontFamily,
    typeface,
    baseOpacity = 1,
    overlayOpacity,
    freezeAt,
    aheadMs = 0,
  }: SkiaWordLineProps) => {
    const positionMs = getCurrentPositionMsShared()
    const provider = useMemo(() => {
      if (!typeface) return undefined
      try {
        const instance = Skia.TypefaceFontProvider.Make()
        instance.registerFont(typeface, FONT_KEY)
        return instance
      } catch {
        return undefined
      }
    }, [typeface])
    const weight = parseWeight(fontWeight)
    const metrics = useMemo(() => {
      let charX: number[] = []
      let inkWidth = 0
      try {
        const builder = Skia.ParagraphBuilder.Make({}, provider)
        builder.pushStyle({
          color: Skia.Color('#000000'),
          fontSize,
          ...(provider ? { fontFamilies: [FONT_KEY] } : null),
          ...(weight ? { fontStyle: { weight } } : null),
          ...(lineHeight > 0
            ? { heightMultiplier: lineHeight / fontSize, halfLeading: true }
            : null),
        })
        builder.addText(text)
        const paragraph = builder.build()
        paragraph.layout(4096)
        let lastX = 0
        for (let i = 0; i < text.length; i++) {
          const rect = paragraph.getRectsForRange(i, i + 1)[0]
          if (rect) lastX = rect.x
          charX.push(lastX)
        }
        for (let i = text.length - 1; i >= 0; i--) {
          if (/^\s$/.test(text[i])) continue
          const rect = paragraph.getRectsForRange(i, i + 1)[0]
          if (rect) {
            inkWidth = rect.x + rect.width
            break
          }
        }
        if (inkWidth <= 0) inkWidth = paragraph.getLongestLine()
      } catch {
        charX = []
        inkWidth = 0
      }
      if (charX.length !== text.length || inkWidth <= 0) {
        const count = Math.max(1, text.length)
        return {
          charX: Array.from({ length: text.length }, (_, index) => index / count),
          inkWidth: 1,
        }
      }
      return { charX, inkWidth }
    }, [text, fontSize, weight, lineHeight, provider])
    const fullW =
      rnWidth > 0
        ? Math.ceil(rnWidth) + 1
        : fallbackWidth > 0 && fallbackWidth < 9000
          ? Math.ceil(fallbackWidth) + 1
          : Math.ceil(metrics.inkWidth) + 1
    const scale = fullW > 0 && metrics.inkWidth > 0 ? fullW / metrics.inkWidth : 1
    const scaledXs = useMemo(() => metrics.charX.map((x) => x * scale), [metrics, scale])
    const clip = useDerivedValue(() => {
      const t = Math.min(positionMs.value + aheadMs, freezeAt ?? Infinity)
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
          let index = 0
          while (lo <= hi) {
            const mid = (lo + hi) >> 1
            if (times[mid] <= t) {
              index = mid
              lo = mid + 1
            } else {
              hi = mid - 1
            }
          }
          const t0 = times[index]
          const isLast = index === n - 1
          const t1 = isLast ? lineEndTime : times[index + 1]
          const x0 = xs[index] ?? 0
          const x1 = isLast ? fullW : (xs[index + 1] ?? fullW)
          if (t1 <= t0) {
            x = x1
          } else {
            x = x0 + ((t - t0) / (t1 - t0)) * (x1 - x0)
            x = Math.max(0, Math.min(fullW, x))
          }
        }
      }
      return x
    }, [charStartMs, scaledXs, fullW, lineEndTime, aheadMs, freezeAt])
    const clipStyle = useAnimatedStyle(() => ({ width: clip.value }))
    const overlayStyle = useAnimatedStyle(() => ({
      opacity: overlayOpacity ? overlayOpacity.value : 1,
    }))
    const alignSelf =
      textAlign === 'center' ? 'center' : textAlign === 'right' ? 'flex-end' : 'flex-start'
    const textStyle: TextStyle = {
      fontSize,
      lineHeight,
      fontWeight: fontWeight as TextStyle['fontWeight'],
      fontFamily,
      includeFontPadding: false,
      textAlign,
    }
    const base = (
      <RNText
        style={[
          textStyle,
          { color: unplayedColor },
          fullW > 0 ? { width: fullW } : null,
          baseOpacity !== 1 ? { opacity: baseOpacity } : null,
        ]}
        numberOfLines={1}
        ellipsizeMode="clip"
        textBreakStrategy="simple"
      >
        {text}
      </RNText>
    )
    if (!isActive || fullW <= 0 || charStartMs.length === 0) {
      return <View style={{ alignSelf }}>{base}</View>
    }
    return (
      <View style={{ position: 'relative', alignSelf }}>
        {base}
        <Animated.View
          pointerEvents="none"
          style={[
            { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
            clipStyle,
            overlayOpacity ? overlayStyle : null,
          ]}
        >
          <RNText
            style={[textStyle, { color: playedColor, width: fullW }]}
            numberOfLines={1}
            ellipsizeMode="clip"
            textBreakStrategy="simple"
          >
            {text}
          </RNText>
        </Animated.View>
      </View>
    )
  }
)

export default SkiaWordLine
