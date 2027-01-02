import { memo } from 'react'
import { type ViewStyle } from 'react-native'
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  type SharedValue,
} from 'react-native-reanimated'
import { setSpText } from '@/utils/pixelRatio'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import type { Word } from '@/plugins/lyric'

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

export const wordInterludeStart = (lineTime: number, nextLineTime: number, words: Word[] | null) => {
  if (!words?.length) return null
  const end = lineTime + words.reduce((latest, word) => Math.max(latest, word.startTime + word.time), 0)
  return isBreathingInterlude(end, nextLineTime) ? end : null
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
  fixedHeight = false,
  positionMs,
}: {
  startTimeMs: number
  endTimeMs: number
  playedColor: string
  unplayedColor: string
  fontSize: number
  lineHeight?: number
  align?: LyricAlign
  offsetY?: number
  fixedHeight?: boolean
  positionMs?: Readonly<SharedValue<number>>
}) {
  const position = positionMs ?? getCurrentPositionMsShared()
  const px = setSpText(fontSize)
  const placeholderHeight = lineHeight ?? px * 1.3
  const dotSize = px * 0.5
  const gap = dotSize * 0.5
  const lightDuration = Math.max(1, endTimeMs - startTimeMs - LIGHT_TAIL_MS)

  const elapsed = useDerivedValue(
    () => clamp(0, position.value - startTimeMs, endTimeMs - startTimeMs),
    [position, startTimeMs, endTimeMs]
  )
  const frame = useDerivedValue(
    () => interludeFrame(position.value, startTimeMs, endTimeMs),
    [position, startTimeMs, endTimeMs]
  )

  const containerStyle = useAnimatedStyle(
    () => ({
      height: fixedHeight ? placeholderHeight : placeholderHeight * frame.value,
    }),
    [placeholderHeight, fixedHeight, frame]
  )

  const rowStyle = useAnimatedStyle(() => {
    'worklet'
    const scale = frame.value
    return {
      opacity: scale,
      transform: [{ translateY: offsetY }, { scale }],
    }
  }, [offsetY, frame])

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
            transformOrigin: `${align ?? 'center'} center`,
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
