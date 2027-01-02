import { memo, useMemo } from 'react'
import { type ViewStyle } from 'react-native'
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

export const isBreathingInterlude = (startTimeMs: number, endTimeMs: number) => {
  'worklet'
  return (
    Number.isFinite(endTimeMs) &&
    startTimeMs >= 0 &&
    endTimeMs > startTimeMs &&
    endTimeMs - startTimeMs > INTERLUDE_MIN_GAP_MS
  )
}

function clamp(min: number, current: number, max: number) {
  'worklet'
  return Math.max(min, Math.min(current, max))
}

function easeOutCubic(x: number) {
  'worklet'
  return 1 - (1 - x) ** 3
}

export const interludeFrame = (positionMs: number, startTimeMs: number, endTimeMs: number) => {
  'worklet'
  if (!isBreathingInterlude(startTimeMs, endTimeMs)) return 0
  const opening = easeOutCubic(
    clamp(0, (positionMs - startTimeMs - APPEAR_DELAY_MS) / APPEAR_DURATION_MS, 1)
  )
  const closing = clamp(0, (endTimeMs - positionMs) / OUT_DURATION_MS, 1)
  return opening * closing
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
  offsetY = 0,
}: {
  startTimeMs: number
  endTimeMs: number
  playedColor: string
  unplayedColor: string
  fontSize: number
  lineHeight?: number
  align?: LyricAlign
  offsetY?: number
}) {
  const positionMs = useMemo(() => getCurrentPositionMsShared(), [])
  const px = setSpText(fontSize)
  const placeholderHeight = lineHeight ?? px * 1.3
  const dotSize = px * 0.5
  const gap = dotSize * 0.5
  const rowWidth = dotSize * 3 + gap * 2
  const lightDuration = Math.max(1, endTimeMs - startTimeMs - LIGHT_TAIL_MS)

  const elapsed = useDerivedValue(() => positionMs.value - startTimeMs, [startTimeMs])
  const frame = useDerivedValue(
    () => interludeFrame(positionMs.value, startTimeMs, endTimeMs),
    [startTimeMs, endTimeMs]
  )

  const containerStyle = useAnimatedStyle(
    () => ({
      height: placeholderHeight * frame.value,
    }),
    [placeholderHeight]
  )

  const rowStyle = useAnimatedStyle(() => {
    'worklet'
    const scale = frame.value
    const translateX =
      align === 'left'
        ? (rowWidth * (scale - 1)) / 2
        : align === 'right'
          ? (rowWidth * (1 - scale)) / 2
          : 0
    return {
      opacity: scale,
      transform: [{ scale }, { translateX }, { translateY: offsetY }],
    }
  }, [align, rowWidth, offsetY])

  const dot0Style = useDotStyle(elapsed, lightDuration, 0, unplayedColor, playedColor)
  const dot1Style = useDotStyle(elapsed, lightDuration, 1, unplayedColor, playedColor)
  const dot2Style = useDotStyle(elapsed, lightDuration, 2, unplayedColor, playedColor)

  const dotBase: ViewStyle = {
    width: dotSize,
    height: dotSize,
    borderRadius: dotSize / 2,
  }

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          overflow: 'hidden',
          justifyContent: 'center',
          alignItems: getFlexAlign(align),
        },
        containerStyle,
      ]}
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
    </Animated.View>
  )
})
