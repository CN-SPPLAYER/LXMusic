import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { View, type LayoutChangeEvent, type TextStyle } from 'react-native'
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue } from 'react-native-reanimated'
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
  }: KaraokeLineProps) => {
    const position = getCurrentPositionMsShared()
    const fontFamily = useLyricFontFamily()
    const [boxWidth, setBoxWidth] = useState(0)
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
      edges.value = []
    }, [measureKey, edges])

    const handleLayout = useCallback((event: LayoutChangeEvent) => {
      const next = event.nativeEvent.layout.width
      if (next <= 0) return
      setBoxWidth((prev) => (Math.abs(prev - next) > 0.5 ? next : prev))
    }, [])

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
      if (!bounds || boxWidth <= 0) return
      const scale = boxWidth / Math.max(1, bounds[bounds.length - 1])
      edges.value = bounds.map((value) => value * scale)
    }, [bounds, boxWidth, edges])

    const clip = useDerivedValue(() => {
      const now = position.value
      const total = chars.length
      const width = boxWidth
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
    }, [chars, lineEnd, boxWidth])

    const playedClipStyle = useAnimatedStyle(() => {
      const c = Math.round(clip.value)
      return { width: c > 0 ? c : 0 }
    })
    const tailLeftStyle = useAnimatedStyle(() => {
      const c = Math.round(clip.value)
      return { left: c > 0 ? c : 0 }
    })
    const tailShiftStyle = useAnimatedStyle(() => {
      const c = Math.round(clip.value)
      return { transform: [{ translateX: -(c > 0 ? c : 0) }] }
    })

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
      <View
        onLayout={handleLayout}
        style={{
          position: 'relative',
          alignSelf: align,
          overflow: 'hidden',
        }}
      >
        <Text
          size={size}
          color={unplayedColor}
          style={[textStyle, boxWidth > 0 ? { opacity: 0 } : null]}
          numberOfLines={1}
          ellipsizeMode="clip"
          textBreakStrategy="simple"
        >
          {text}
        </Text>
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' }}
        >
          <Animated.View style={[{ width: boxWidth > 0 ? boxWidth : undefined }, playedClipStyle]}>
            <Text
              size={size}
              color={playedColor}
              style={[textStyle, { width: boxWidth > 0 ? boxWidth : undefined }]}
              numberOfLines={1}
              ellipsizeMode="clip"
              textBreakStrategy="simple"
            >
              {text}
            </Text>
          </Animated.View>
        </View>
        {boxWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[{ position: 'absolute', top: 0, bottom: 0, right: 0, overflow: 'hidden' }, tailLeftStyle]}
          >
            <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: boxWidth }, tailShiftStyle]}>
              <Text
                size={size}
                color={unplayedColor}
                style={[textStyle, { width: boxWidth }]}
                numberOfLines={1}
                ellipsizeMode="clip"
                textBreakStrategy="simple"
              >
                {text}
              </Text>
            </Animated.View>
          </Animated.View>
        ) : null}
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
      </View>
    )
  }
)

export default KaraokeLine
