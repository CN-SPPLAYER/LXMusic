import { memo, useCallback, useEffect, useState } from 'react'
import { View, type LayoutChangeEvent, type TextStyle } from 'react-native'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  runOnJS,
} from 'react-native-reanimated'
import Text from '@/components/common/Text'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'

interface LyricDissolveProps {
  text: string
  lineEnd: number
  size: number
  lineHeight: number
  color: string
  textAlign?: 'left' | 'center' | 'right'
  fontWeight?: string
  fontFamily?: string
  children: React.ReactNode
}

const DISSOLVE_MS = 20
const LEAD_MS = 80
const PARTICLE_MS = 160
const BLOCK_DELAYS = [0.62, 0.08, 0.44, 0, 0.71, 0.28]
const BLOCK_COUNT = BLOCK_DELAYS.length
const BLOCK_DRIFT_X = [3, -4, 2, -2, 5, -3]
const BLOCK_DRIFT_Y = [-5, 4, -3, -6, 5, 3]
const PARTICLE_COUNT = 26

const sharedStyleOf = ({
  size,
  lineHeight,
  textAlign,
  fontWeight,
  fontFamily,
}: Pick<LyricDissolveProps, 'size' | 'lineHeight' | 'textAlign' | 'fontWeight' | 'fontFamily'>) =>
  ({
    textAlign,
    fontWeight: fontWeight as TextStyle['fontWeight'],
    lineHeight,
    includeFontPadding: false,
    fontFamily,
  }) as TextStyle

const DissolveBlock = memo(
  ({
    clock,
    start,
    delay,
    driftX,
    driftY,
    left,
    width,
    height,
    text,
    color,
    style,
    shift,
    fullWidth,
    size,
  }: {
    clock: ReturnType<typeof getCurrentPositionMsShared>
    start: ReturnType<typeof useSharedValue<number>>
    delay: number
    driftX: number
    driftY: number
    left: number
    width: number
    height: number
    text: string
    color: string
    style: TextStyle
    shift: number
    fullWidth: number
    size: number
  }) => {
    const animated = useAnimatedStyle(() => {
      const elapsed = clock.value - start.value
      if (start.value <= 0 || elapsed < 0) {
        return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] }
      }
      const raw = elapsed / DISSOLVE_MS
      const local = Math.max(0, Math.min(1, (raw - delay) / Math.max(0.1, 1 - delay)))
      return {
        opacity: 1 - local,
        transform: [
          { translateX: driftX * local },
          { translateY: driftY * local },
          { scale: 1 - 0.28 * local },
        ],
      }
    })
    return (
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', left, top: 0, width, height, overflow: 'hidden' },
          animated,
        ]}
      >
        <View style={{ width: fullWidth, transform: [{ translateX: -shift }] }}>
          <Text size={size} color={color} style={style} numberOfLines={1} ellipsizeMode="clip">
            {text}
          </Text>
        </View>
      </Animated.View>
    )
  }
)

const DissolveParticle = memo(
  ({
    clock,
    start,
    startX,
    startY,
    driftX,
    driftY,
    delay,
    radius,
    color,
  }: {
    clock: ReturnType<typeof getCurrentPositionMsShared>
    start: ReturnType<typeof useSharedValue<number>>
    startX: number
    startY: number
    driftX: number
    driftY: number
    delay: number
    radius: number
    color: string
  }) => {
    const animated = useAnimatedStyle(() => {
      const elapsed = clock.value - start.value
      if (start.value <= 0 || elapsed < 0) {
        return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.5 }] }
      }
      const local = Math.max(
        0,
        Math.min(1, (elapsed - delay * DISSOLVE_MS) / PARTICLE_MS)
      )
      return {
        opacity: 1 - local,
        transform: [
          { translateX: driftX * local },
          { translateY: driftY * local },
          { scale: 0.5 + 1.4 * local },
        ],
      }
    })
    return (
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: startX,
            top: startY,
            width: radius * 2,
            height: radius * 2,
            borderRadius: radius,
            backgroundColor: color,
          },
          animated,
        ]}
      />
    )
  }
)

const LyricDissolve = memo(
  ({
    text,
    lineEnd,
    size,
    lineHeight,
    color,
    textAlign,
    fontWeight,
    fontFamily,
    children,
  }: LyricDissolveProps) => {
    const clock = getCurrentPositionMsShared()
    const start = useSharedValue(0)
    const [dissolving, setDissolving] = useState(false)
    const [cleared, setCleared] = useState(false)
    const [box, setBox] = useState({ width: 0, height: 0 })

    useAnimatedReaction(
      () => lineEnd > 0 && clock.value >= lineEnd - LEAD_MS,
      (hit, prev) => {
        if (prev == null) {
          runOnJS(setDissolving)(hit)
          return
        }
        if (hit && !prev) runOnJS(setDissolving)(true)
        else if (!hit && prev) runOnJS(setDissolving)(false)
      },
      [lineEnd]
    )

    useAnimatedReaction(
      () => lineEnd > 0 && clock.value >= lineEnd,
      (hit, prev) => {
        if (!hit) return
        if (prev == null || !prev) runOnJS(setCleared)(true)
      },
      [lineEnd]
    )

    useEffect(() => {
      if (!dissolving) {
        setCleared(false)
        return
      }
      const anchor = lineEnd - DISSOLVE_MS
      const now = clock.value
      if (now - lineEnd > DISSOLVE_MS * 4) {
        setCleared(false)
        return
      }
      start.value = anchor
      setCleared(false)
      const total = Math.max(0, anchor - now) + DISSOLVE_MS + 16
      const timer = setTimeout(() => setCleared(true), total)
      return () => clearTimeout(timer)
    }, [dissolving, lineEnd, clock, start])

    const handleLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
      const { width, height } = nativeEvent.layout
      if (width <= 0 || height <= 0) return
      setBox((prev) =>
        Math.abs(prev.width - width) > 0.5 || Math.abs(prev.height - height) > 0.5
          ? { width, height }
          : prev
      )
    }, [])

    const style = sharedStyleOf({ size, lineHeight, textAlign, fontWeight, fontFamily })
    const segLeft = (index: number) => Math.round((index * box.width) / BLOCK_COUNT)
    const segWidth = (index: number) => segLeft(index + 1) - segLeft(index)
    const boxHeight = box.height || lineHeight

    return (
      <View
        onLayout={handleLayout}
        pointerEvents="none"
        style={{ minHeight: lineHeight, width: '100%', overflow: 'visible' }}
      >
        {!cleared ? children : null}
        {dissolving && box.width > 0 ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: box.width,
              height: boxHeight,
              overflow: 'visible',
            }}
          >
            {BLOCK_DELAYS.map((delay, index) => (
              <DissolveBlock
                key={index}
                clock={clock}
                start={start}
                delay={delay}
                driftX={BLOCK_DRIFT_X[index]}
                driftY={BLOCK_DRIFT_Y[index]}
                left={segLeft(index)}
                width={segWidth(index)}
                height={boxHeight}
                text={text}
                color={color}
                style={style}
                shift={segLeft(index)}
                fullWidth={box.width}
                size={size}
              />
            ))}
            {Array.from({ length: PARTICLE_COUNT }, (_, index) => {
              const seed = (index + 1) * 37
              const ratio = (seed % PARTICLE_COUNT) / PARTICLE_COUNT
              const spreadX = ((seed % 11) - 5) * 4
              return (
                <DissolveParticle
                  key={`p-${index}`}
                  clock={clock}
                  start={start}
                  startX={box.width * (0.03 + ratio * 0.94)}
                  startY={boxHeight * (0.12 + ((seed % 7) / 7) * 0.76)}
                  driftX={spreadX}
                  driftY={-10 - (seed % 9) * 2.4}
                  delay={(seed % 6) * 0.12}
                  radius={1 + (seed % 4) * 0.5}
                  color={color}
                />
              )
            })}
          </View>
        ) : null}
      </View>
    )
  }
)

export default LyricDissolve
