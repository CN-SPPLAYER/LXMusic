import { memo } from 'react'
import { PixelRatio, View, type TextStyle, type StyleProp } from 'react-native'
import Animated, {
  useDerivedValue,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated'
import { setSpText } from '@/utils/pixelRatio'
import { useLyricFontFamily } from '@/core/lyricFont'

interface Props {
  width: number
  clip: SharedValue<number>
  text: string
  size: number
  style: TextStyle
  played: string
  unplayed: string
  playedOpacity?: SharedValue<number>
}

export default memo(({ width, clip, text, size, style, played, unplayed, playedOpacity }: Props) => {
  const density = PixelRatio.get()
  const fontFamily = useLyricFontFamily()
  const fallbackOpacity = useSharedValue(1)
  const opacity = playedOpacity ?? fallbackOpacity
  const edge = useDerivedValue(
    () => Math.round(Math.max(0, Math.min(width, clip.value)) * density) / density,
    [width, clip, density]
  )
  const unplayedEdge = useDerivedValue(() => (opacity.value >= 0.999 ? edge.value : 0), [
    opacity,
    edge,
  ])
  const leftLayer = useAnimatedStyle(
    () => ({ transform: [{ translateX: edge.value - width }] }),
    [edge, width]
  )
  const leftText = useAnimatedStyle(
    () => ({ transform: [{ translateX: width - edge.value }] }),
    [edge, width]
  )
  const leftOpacity = useAnimatedStyle(() => ({ opacity: opacity.value }), [opacity])
  const rightLayer = useAnimatedStyle(
    () => ({ transform: [{ translateX: unplayedEdge.value }] }),
    [unplayedEdge, width]
  )
  const rightText = useAnimatedStyle(
    () => ({ transform: [{ translateX: -unplayedEdge.value }] }),
    [unplayedEdge, width]
  )
  const glyph: StyleProp<TextStyle> = [
    style,
    {
      fontSize: setSpText(size),
      fontFamily,
      width,
      textShadowColor: 'transparent',
      textShadowRadius: 0,
    },
  ]
  return (
    <View style={{ width, minHeight: style.lineHeight ?? 0, overflow: 'hidden' }} accessible accessibilityLabel={text}>
      <Animated.View style={[{ width, overflow: 'hidden' }, leftLayer, leftOpacity]}>
        <Animated.View style={[{ width }, leftText]}>
          <Animated.Text
            style={[...glyph, { color: played }]}
            numberOfLines={1}
            ellipsizeMode="clip"
            textBreakStrategy="simple"
          >
            {text}
          </Animated.Text>
        </Animated.View>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width, overflow: 'hidden' }, rightLayer]}>
        <Animated.View style={[{ width }, rightText]}>
          <Animated.Text
            style={[...glyph, { color: unplayed }]}
            numberOfLines={1}
            ellipsizeMode="clip"
            textBreakStrategy="simple"
          >
            {text}
          </Animated.Text>
        </Animated.View>
      </Animated.View>
    </View>
  )
})
