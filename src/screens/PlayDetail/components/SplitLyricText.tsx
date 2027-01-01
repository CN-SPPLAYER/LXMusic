import { memo } from 'react'
import { PixelRatio, View, type TextStyle, type StyleProp } from 'react-native'
import Animated, { useDerivedValue, useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import Text from '@/components/common/Text'

interface Props {
  width: number
  clip: SharedValue<number>
  text: string
  size: number
  style: TextStyle
  played: string
  unplayed: string
}

export default memo(({ width, clip, text, size, style, played, unplayed }: Props) => {
  const density = PixelRatio.get()
  const edge = useDerivedValue(
    () => Math.round(Math.max(0, Math.min(width, clip.value)) * density) / density,
    [width, clip, density]
  )
  const left = useAnimatedStyle(() => ({ width: edge.value }), [edge])
  const right = useAnimatedStyle(() => ({ left: edge.value }), [edge])
  const shift = useAnimatedStyle(() => ({ transform: [{ translateX: -edge.value }] }), [edge])
  const glyph: StyleProp<TextStyle> = [style, { width, textShadowColor: 'transparent', textShadowRadius: 0 }]
  return (
    <View style={{ width, minHeight: style.lineHeight ?? 0, overflow: 'hidden' }} accessible accessibilityLabel={text}>
      <Animated.View style={[{ overflow: 'hidden' }, left]}>
        <Text size={size} style={glyph} color={played} numberOfLines={1} ellipsizeMode="clip" textBreakStrategy="simple">{text}</Text>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', top: 0, right: 0, overflow: 'hidden' }, right]}>
        <Animated.View style={[{ width }, shift]}>
          <Text size={size} style={glyph} color={unplayed} numberOfLines={1} ellipsizeMode="clip" textBreakStrategy="simple">{text}</Text>
        </Animated.View>
      </Animated.View>
    </View>
  )
})
