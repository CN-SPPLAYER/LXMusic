import { memo, useMemo } from 'react'
import { View, type ViewStyle } from 'react-native'
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  type SharedValue,
} from 'react-native-reanimated'
import { setSpText } from '@/utils/pixelRatio'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'

type LyricAlign = 'left' | 'center' | 'right'

const getFlexAlign = (align?: LyricAlign): 'flex-start' | 'center' | 'flex-end' => {
  if (align === 'left') return 'flex-start'
  if (align === 'right') return 'flex-end'
  return 'center'
}

const INTERLUDE_MIN_GAP_MS = 2500
const APPEAR_DELAY_MS = 100
const APPEAR_DURATION_MS = 460
const LIGHT_OFFSET_MS = APPEAR_DELAY_MS + APPEAR_DURATION_MS
const LIGHT_TAIL_MS = 420
const DOT_COLOR_DURATION_MS = 320
const OUT_DURATION_MS = 320

export const isBreathingInterlude = (startTimeMs: number, endTimeMs: number) =>
  Number.isFinite(endTimeMs) &&
  startTimeMs >= 0 &&
  endTimeMs > startTimeMs &&
  endTimeMs - startTimeMs > INTERLUDE_MIN_GAP_MS

function clamp(min: number, current: number, max: number) {
  'worklet'
  return Math.max(min, Math.min(current, max))
}

function easeOutCubic(x: number) {
  'worklet'
  return 1 - (1 - x) ** 3
}

function useDotStyle(
  elapsed: SharedValue<number>,
  lightDuration: number,
  index: number,
  unplayedColor: string,
  playedColor: string
) {
  return useAnimatedStyle(() => {
    'worklet'
    const litStart = LIGHT_OFFSET_MS + (index / 3) * lightDuration
    const progress = easeOutCubic(
      clamp(0, (elapsed.value - litStart) / DOT_COLOR_DURATION_MS, 1)
    )
    return { backgroundColor: interpolateColor(progress, [0, 1], [unplayedColor, playedColor]) }
  }, [elapsed, lightDuration, index, unplayedColor, playedColor])
}

export default memo(function InterludeDots({
  startTimeMs,
  endTimeMs,
  playedColor,
  unplayedColor,
  fontSize,
  lineHeight,
  align,
}: {
  startTimeMs: number
  endTimeMs: number
  playedColor: string
  unplayedColor: string
  fontSize: number
  lineHeight?: number
  align?: LyricAlign
}) {
  const positionMs = useMemo(() => getCurrentPositionMsShared(), [])
  const px = setSpText(fontSize)
  const placeholderHeight = lineHeight ?? px * 1.3
  const dotSize = px * 0.5
  const gap = dotSize * 0.5
  const rowWidth = dotSize * 3 + gap * 2
  const lightDuration = Math.max(1, endTimeMs - startTimeMs - LIGHT_TAIL_MS)

  const elapsed = useDerivedValue(() => positionMs.value - startTimeMs, [startTimeMs])
  const appear = useDerivedValue(() => {
    'worklet'
    return easeOutCubic(
      clamp(0, (elapsed.value - APPEAR_DELAY_MS) / APPEAR_DURATION_MS, 1)
    )
  }, [elapsed])
  const out = useDerivedValue(() => {
    'worklet'
    return clamp(0, (positionMs.value - endTimeMs) / OUT_DURATION_MS, 1)
  }, [endTimeMs])

  const rowStyle = useAnimatedStyle(() => {
    'worklet'
    const scale = appear.value * (1 - out.value)
    const translateX =
      align === 'left'
        ? (rowWidth * (scale - 1)) / 2
        : align === 'right'
          ? (rowWidth * (1 - scale)) / 2
          : 0
    return { opacity: scale, transform: [{ scale }, { translateX }] }
  }, [align, rowWidth])

  const dot0Style = useDotStyle(elapsed, lightDuration, 0, unplayedColor, playedColor)
  const dot1Style = useDotStyle(elapsed, lightDuration, 1, unplayedColor, playedColor)
  const dot2Style = useDotStyle(elapsed, lightDuration, 2, unplayedColor, playedColor)

  const dotBase: ViewStyle = {
    width: dotSize,
    height: dotSize,
    borderRadius: dotSize / 2,
  }

  return (
    <View
      style={{
        height: placeholderHeight,
        justifyContent: 'center',
        alignItems: getFlexAlign(align),
      }}
    >
      <Animated.View
        style={[
          {
            flexDirection: 'row',
            alignItems: 'center',
            columnGap: gap,
          },
          rowStyle,
        ]}
      >
        <Animated.View style={[dotBase, dot0Style]} />
        <Animated.View style={[dotBase, dot1Style]} />
        <Animated.View style={[dotBase, dot2Style]} />
      </Animated.View>
    </View>
  )
})
