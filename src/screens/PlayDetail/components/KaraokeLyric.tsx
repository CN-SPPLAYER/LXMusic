import { memo } from 'react'
import { View, type TextStyle } from 'react-native'
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated'
import Text from '@/components/common/Text'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'

interface KaraokeLineProps {
  text: string
  chars: number[]
  lineEnd: number
  width: number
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
    width,
    size,
    lineHeight,
    fontWeight = '400',
    textAlign,
    unplayedColor,
    playedColor,
  }: KaraokeLineProps) => {
    const position = getCurrentPositionMsShared()
    const total = chars.length

    const clip = useDerivedValue(() => {
      const now = position.value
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
      const from = (index / total) * width
      const to = ((index + 1) / total) * width
      if (end <= start) return to
      return from + ((now - start) / (end - start)) * (to - from)
    })

    const playedStyle = useAnimatedStyle(() => ({ width: clip.value }))

    const textStyle: TextStyle = {
      textAlign,
      fontWeight: fontWeight as TextStyle['fontWeight'],
      lineHeight,
      includeFontPadding: false,
    }
    const align = textAlign === 'center' ? 'center' : textAlign === 'right' ? 'flex-end' : 'flex-start'

    return (
      <View
        style={{
          position: 'relative',
          alignSelf: align,
          width: width > 0 ? width : undefined,
        }}
      >
        <Text
          size={size}
          color={unplayedColor}
          style={textStyle}
          textBreakStrategy="simple"
          numberOfLines={1}
          ellipsizeMode="clip"
        >
          {text}
        </Text>
        <Animated.View
          pointerEvents="none"
          renderToHardwareTextureAndroid
          style={[
            { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
            playedStyle,
          ]}
        >
          <Text
            size={size}
            color={playedColor}
            style={[textStyle, { width: width > 0 ? width : undefined }]}
            textBreakStrategy="simple"
            numberOfLines={1}
            ellipsizeMode="clip"
          >
            {text}
          </Text>
        </Animated.View>
      </View>
    )
  }
)

export default KaraokeLine
