import { memo, useMemo } from 'react'
import { View, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'

type LyricAlign = 'left' | 'center' | 'right'

export const isBreathingInterlude = (start: number, end: number) =>
  start >= 0 && Number.isFinite(end) && end - start > 2500

export const interludeFrame = (position: number, start: number, end: number) => {
  'worklet'
  if (position <= start || position >= end || !Number.isFinite(end) || end - start <= 2500) {
    return { height: 0, opacity: 0, light: 0 }
  }
  const elapsed = position - start
  const opening = Math.min(1, Math.max(0, (elapsed - 100) / 460))
  const expansion = 1 - (1 - opening) ** 3
  const exit = Math.min(1, Math.max(0, (end - position) / 320))
  return {
    height: expansion * exit,
    opacity: expansion * exit,
    light: Math.min(3, Math.max(0, (elapsed - 560) / Math.max(1, end - start - 560) * 3)),
  }
}

export default memo(function InterludeDots({ startTimeMs, endTimeMs, color, fontSize, lineHeight, align, leadingSpace = 0 }: {
  startTimeMs: number
  endTimeMs: number
  color: string
  fontSize: number
  lineHeight?: number
  align?: LyricAlign
  leadingSpace?: number
}) {
  const position = useMemo(() => getCurrentPositionMsShared(), [])
  const frame = useDerivedValue(() => interludeFrame(position.value, startTimeMs, endTimeMs), [position, startTimeMs, endTimeMs])
  const containerStyle = useAnimatedStyle(() => ({
    height: (lineHeight ?? fontSize * 1.3) * frame.value.height,
    opacity: frame.value.opacity,
    marginTop: leadingSpace * frame.value.height,
  }))
  const dot0 = useAnimatedStyle(() => ({ opacity: 0.6 + 0.4 * Math.min(1, frame.value.light) }))
  const dot1 = useAnimatedStyle(() => ({ opacity: 0.6 + 0.4 * Math.min(1, Math.max(0, frame.value.light - 1)) }))
  const dot2 = useAnimatedStyle(() => ({ opacity: 0.6 + 0.4 * Math.min(1, Math.max(0, frame.value.light - 2)) }))
  const side = fontSize * 0.35
  const dot: ViewStyle = { width: side, height: side, borderRadius: side / 2, backgroundColor: color }
  return (
    <Animated.View pointerEvents="none" style={[{ overflow: 'hidden', justifyContent: 'center', alignItems: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center' }, containerStyle]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: side * 0.5 }}>
        <Animated.View style={[dot, dot0]} />
        <Animated.View style={[dot, dot1]} />
        <Animated.View style={[dot, dot2]} />
      </View>
    </Animated.View>
  )
})
