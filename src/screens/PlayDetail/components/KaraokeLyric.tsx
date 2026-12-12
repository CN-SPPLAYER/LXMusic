import { memo, useMemo } from 'react'
import { View, type TextStyle } from 'react-native'
import Animated, { interpolateColor, useAnimatedStyle } from 'react-native-reanimated'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import { setSpText } from '@/utils/pixelRatio'
import { useTextShadow, useTheme } from '@/store/theme/hook'
import { CUSTOM_FONT_FAMILY } from '@/utils/nativeModules/font'

interface KaraokeCharProps {
  text: string
  startMs: number
  endMs: number
  size: number
  lineHeight?: number
  fontWeight: TextStyle['fontWeight']
  unplayedColor: string
  playedColor: string
}

const KaraokeChar = memo(
  ({
    text,
    startMs,
    endMs,
    size,
    lineHeight,
    fontWeight,
    unplayedColor,
    playedColor,
  }: KaraokeCharProps) => {
    const theme = useTheme()
    const textShadow = useTextShadow()
    const position = getCurrentPositionMsShared()

    const animatedStyle = useAnimatedStyle(() => {
      const now = position.value
      const span = endMs - startMs
      const progress =
        span > 0 ? Math.min(1, Math.max(0, (now - startMs) / span)) : now >= startMs ? 1 : 0
      return {
        color:
          progress >= 1
            ? playedColor
            : progress <= 0
              ? unplayedColor
              : interpolateColor(progress, [0, 1], [unplayedColor, playedColor]),
      }
    })

    const baseStyle: TextStyle = {
      fontSize: setSpText(size),
      lineHeight,
      fontWeight,
      includeFontPadding: false,
      ...(theme['font-family'] ? { fontFamily: CUSTOM_FONT_FAMILY } : null),
      ...(textShadow
        ? {
            textShadowColor: theme['c-primary-dark-300-alpha-800'],
            textShadowOffset: { width: 0.2, height: 0.2 },
            textShadowRadius: 2,
          }
        : null),
    }

    return <Animated.Text style={[baseStyle, animatedStyle]}>{text}</Animated.Text>
  }
)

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
    const items = useMemo(() => {
      const list: Array<{ key: string; text: string; start: number; end: number }> = []
      let cursor = 0
      let index = 0
      for (const char of Array.from(text)) {
        const start = chars[cursor] ?? lineEnd
        const nextCursor = cursor + char.length
        const nextStart = nextCursor < text.length ? chars[nextCursor] : lineEnd
        list.push({
          key: `${index}-${char}`,
          text: char,
          start,
          end: Math.max(start, nextStart ?? lineEnd),
        })
        cursor = nextCursor
        index++
      }
      return list
    }, [text, chars, lineEnd])

    const justify =
      textAlign === 'center' ? 'center' : textAlign === 'right' ? 'flex-end' : 'flex-start'

    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: justify }}>
        {items.map((item) => (
          <KaraokeChar
            key={item.key}
            text={item.text}
            startMs={item.start}
            endMs={item.end}
            size={size}
            lineHeight={lineHeight}
            fontWeight={fontWeight as TextStyle['fontWeight']}
            unplayedColor={unplayedColor}
            playedColor={playedColor}
          />
        ))}
      </View>
    )
  }
)

export default KaraokeLine
