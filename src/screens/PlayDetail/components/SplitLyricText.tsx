import { memo } from 'react'
import { PixelRatio, View, type TextStyle, type StyleProp } from 'react-native'
import Animated, {
  useDerivedValue,
  useAnimatedStyle,
  interpolateColor,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated'
import { setSpText } from '@/utils/pixelRatio'

interface Props {
  width: number
  clip: SharedValue<number>
  text: string
  size: number
  style: TextStyle
  played: string
  unplayed: string
  playedProgress?: SharedValue<number>
}

export default memo(({ width, clip, text, size, style, played, unplayed, playedProgress }: Props) => {
  const density = PixelRatio.get()
  const fallbackProgress = useSharedValue(1)
  const progress = playedProgress ?? fallbackProgress
  const edge = useDerivedValue(
    () => Math.round(Math.max(0, Math.min(width, clip.value)) * density) / density,
    [width, clip, density]
  )
  const leftLayer = useAnimatedStyle(
    () => ({ transform: [{ translateX: edge.value - width }] }),
    [edge, width]
  )
  const leftText = useAnimatedStyle(
    () => ({ transform: [{ translateX: width - edge.value }] }),
    [edge, width]
  )
  const rightLayer = useAnimatedStyle(
    () => ({ transform: [{ translateX: edge.value }] }),
    [edge, width]
  )
  const rightText = useAnimatedStyle(
    () => ({ transform: [{ translateX: -edge.value }] }),
    [edge, width]
  )
  const playedColor = useAnimatedStyle(
    () => ({ color: interpolateColor(progress.value, [0, 1], [unplayed, played]) }),
    [progress, unplayed, played]
  )
  const glyph: StyleProp<TextStyle> = [
    style,
    {
      fontSize: setSpText(size),
      fontFamily: 'sans-serif',
      width,
      textShadowColor: 'transparent',
      textShadowRadius: 0,
    },
  ]
  return (
    <View style={{ width, minHeight: style.lineHeight ?? 0, overflow: 'hidden' }} accessible accessibilityLabel={text}>
      <Animated.View style={[{ width, overflow: 'hidden' }, leftLayer]}>
        <Animated.View style={[{ width }, leftText]}>
          <Animated.Text
            style={[...glyph, playedColor]}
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
