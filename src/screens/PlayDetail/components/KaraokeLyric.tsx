import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { View, type LayoutChangeEvent, type TextStyle } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated'
import Text from '@/components/common/Text'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import { useLyricFontFamily } from '@/core/lyricFont'

interface KaraokeLineProps {
  text: string
  chars: number[]
  lineEnd: number
  size: number
  lineHeight?: number
  fontWeight?: string
  textAlign?: 'left' | 'center' | 'right'
  unplayedColor: string
  playedColor: string
  rnWidth?: number
  highlightOpacity?: SharedValue<number>
  skipMeasure?: boolean
  aheadMs?: number
}

const KaraokeLine = memo(
  ({
    text,
    chars,
    lineEnd,
    size,
    lineHeight,
    fontWeight = '400',
    textAlign,
    unplayedColor,
    playedColor,
    rnWidth = 0,
    highlightOpacity,
    skipMeasure = false,
    aheadMs = 10,
  }: KaraokeLineProps) => {
    const position = getCurrentPositionMsShared()
    const defaultOpacity = useSharedValue(1)
    const fade = highlightOpacity ?? defaultOpacity
    const fontFamily = useLyricFontFamily()
    const [naturalWidth, setNaturalWidth] = useState(0)
    const [bounds, setBounds] = useState<number[] | null>(null)
    const widthsRef = useRef<number[]>([])
    const boundsKeyRef = useRef('')
    const edges = useSharedValue<number[]>([])

    const glyphs = useMemo(() => {
      const codePoints = Array.from(text)
      return codePoints.length === chars.length ? codePoints : text.split('')
    }, [text, chars.length])

    const measureKey = `${text}|${size}|${fontWeight}|${fontFamily ?? ''}`

    useEffect(() => {
      widthsRef.current = []
      boundsKeyRef.current = ''
      setBounds(null)
      setNaturalWidth(0)
      edges.value = []
    }, [measureKey, edges])

    const handleLayout = useCallback((event: LayoutChangeEvent) => {
      const next = event.nativeEvent.layout.width
      if (next <= 0) return
      setNaturalWidth((prev) => {
        if (prev > 0 && Math.abs(next - (Math.ceil(prev) + 1)) < 1.5) return prev
        return Math.abs(prev - next) > 0.5 ? next : prev
      })
    }, [])

    const textWidth =
      rnWidth > 0
        ? Math.ceil(rnWidth) + 1
        : naturalWidth > 0
          ? Math.ceil(naturalWidth) + 1
          : 0

    const handleGlyphLayout = useCallback(
      (index: number, event: LayoutChangeEvent) => {
        const width = event.nativeEvent.layout.width
        const next = widthsRef.current
        next[index] = width
        if (boundsKeyRef.current === measureKey) return
        let total = 0
        let filled = 0
        for (let i = 0; i < glyphs.length; i++) {
          const value = next[i]
          if (typeof value !== 'number') continue
          total += value
          filled++
        }
        if (filled < glyphs.length || total <= 0) return
        const acc: number[] = [0]
        let sum = 0
        for (let i = 0; i < glyphs.length; i++) {
          sum += next[i]
          acc.push(sum)
        }
        boundsKeyRef.current = measureKey
        setBounds(acc)
      },
      [glyphs.length, measureKey]
    )

    useEffect(() => {
      if (!bounds || textWidth <= 0) return
      const scale = textWidth / Math.max(1, bounds[bounds.length - 1])
      edges.value = bounds.map((value) => value * scale)
    }, [bounds, textWidth, edges])

    const clip = useDerivedValue(() => {
      const now = position.value + aheadMs
      const total = chars.length
      const width = textWidth
      if (width <= 0 || total <= 0) return 0
      if (now >= lineEnd) return width
      if (now <= chars[0]) return 0
      let low = 0
      let high = total - 1
      let index = 0
      while (low <= high) {
        const mid = (low + high) >> 1
        if (chars[mid] <= now) {
          index = mid
          low = mid + 1
        } else {
          high = mid - 1
        }
      }
      const start = chars[index]
      const end = index + 1 < total ? chars[index + 1] : lineEnd
      const measured = edges.value
      const exact = measured.length === total + 1
      const from = exact ? measured[index] : (index / total) * width
      const to = exact ? measured[index + 1] : ((index + 1) / total) * width
      if (end <= start) return to
      return from + ((now - start) / (end - start)) * (to - from)
    }, [chars, lineEnd, textWidth])

    const playedClipStyle = useAnimatedStyle(() => ({
      transform: [{ translateX: clip.value - textWidth }],
    }))

    const playedContentStyle = useAnimatedStyle(() => ({
      transform: [{ translateX: textWidth - clip.value }],
    }))

    const unplayedClipStyle = useAnimatedStyle(() => ({
      transform: [{ translateX: clip.value }],
    }))

    const unplayedContentStyle = useAnimatedStyle(() => ({
      transform: [{ translateX: -clip.value }],
    }))

    const highlightLayerStyle = useAnimatedStyle(() => ({
      opacity: fade.value,
    }))

    const baseLayerStyle = useAnimatedStyle(() => ({
      opacity: 1 - fade.value,
    }))

    const textStyle: TextStyle = {
      textAlign,
      fontWeight: fontWeight as TextStyle['fontWeight'],
      lineHeight,
      minHeight: lineHeight,
      textAlignVertical: 'top',
      includeFontPadding: false,
      fontFamily,
    }
    const align =
      textAlign === 'center' ? 'center' : textAlign === 'right' ? 'flex-end' : 'flex-start'

    return (
      <View onLayout={handleLayout} style={{ position: 'relative', alignSelf: align }}>
        <Text
          size={size}
          color={unplayedColor}
          style={[textStyle, { opacity: 0 }, textWidth > 0 ? { width: textWidth } : null]}
          numberOfLines={1}
          ellipsizeMode="clip"
          textBreakStrategy="simple"
        >
          {text}
        </Text>
        {textWidth > 0 ? (
          <>
            <Animated.View
              pointerEvents="none"
              style={[
                { position: 'absolute', left: 0, top: 0, width: textWidth },
                baseLayerStyle,
              ]}
            >
              <Text
                size={size}
                color={unplayedColor}
                style={[textStyle, { width: textWidth }]}
                numberOfLines={1}
                ellipsizeMode="clip"
                textBreakStrategy="simple"
              >
                {text}
              </Text>
            </Animated.View>
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: textWidth,
                  overflow: 'hidden',
                },
                playedClipStyle,
                highlightLayerStyle,
              ]}
            >
              <Animated.View style={[{ width: textWidth }, playedContentStyle]}>
                <Text
                  size={size}
                  color={playedColor}
                  style={[textStyle, { width: textWidth }]}
                  numberOfLines={1}
                  ellipsizeMode="clip"
                  textBreakStrategy="simple"
                >
                  {text}
                </Text>
              </Animated.View>
            </Animated.View>
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: textWidth,
                  overflow: 'hidden',
                },
                unplayedClipStyle,
                highlightLayerStyle,
              ]}
            >
              <Animated.View style={[{ width: textWidth }, unplayedContentStyle]}>
                <Text
                  size={size}
                  color={unplayedColor}
                  style={[textStyle, { width: textWidth }]}
                  numberOfLines={1}
                  ellipsizeMode="clip"
                  textBreakStrategy="simple"
                >
                  {text}
                </Text>
              </Animated.View>
            </Animated.View>
          </>
        ) : null}
        {skipMeasure ? null : (
          <View
            pointerEvents="none"
            style={{ position: 'absolute', left: 0, top: 0, flexDirection: 'row', opacity: 0 }}
          >
            {glyphs.map((glyph, index) => (
              <Text
                key={`${measureKey}-${index}-${glyph}`}
                size={size}
                style={textStyle}
                numberOfLines={1}
                ellipsizeMode="clip"
                textBreakStrategy="simple"
                onLayout={(event) => handleGlyphLayout(index, event)}
              >
                {glyph}
              </Text>
            ))}
          </View>
        )}
      </View>
    )
  }
)

export default KaraokeLine
