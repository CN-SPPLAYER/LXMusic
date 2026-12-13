import { memo, useCallback, useState } from 'react'
import { View, type LayoutChangeEvent, type TextStyle } from 'react-native'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  runOnJS,
  type SharedValue,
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

const BLOCK_DELAYS = [0.42, 0.05, 0.55, 0.12, 0.38, 0.02]
const BLOCK_COUNT = BLOCK_DELAYS.length
const DISSOLVE_MS = 320
const BLOCK_DURATION = 0.45
const PARTICLE_COUNT = 12
const PARTICLE_LIFE_MS = 420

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
    lineEnd,
    delay,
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
    clock: SharedValue<number>
    lineEnd: number
    delay: number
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
    const opacity = useAnimatedStyle(() => {
      const t = (clock.value - lineEnd) / DISSOLVE_MS
      if (t <= 0) return { opacity: 1 }
      const local = (t - delay) / BLOCK_DURATION
      return { opacity: 1 - Math.max(0, Math.min(1, local)) }
    })
    return (
      <Animated.View
        pointerEvents="none"
        style={[{ position: 'absolute', left, top: 0, width, height, overflow: 'hidden' }, opacity]}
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
    lineEnd,
    startX,
    startY,
    driftX,
    driftY,
    delay,
    radius,
    color,
  }: {
    clock: SharedValue<number>
    lineEnd: number
    startX: number
    startY: number
    driftX: number
    driftY: number
    delay: number
    radius: number
    color: string
  }) => {
    const style = useAnimatedStyle(() => {
      const t = (clock.value - lineEnd - delay) / PARTICLE_LIFE_MS
      if (t <= 0 || t >= 1) {
        return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }] }
      }
      return {
        opacity: 1 - t,
        transform: [{ translateX: driftX * t }, { translateY: driftY * t + 22 * t * t }],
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
          style,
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
    const [dissolving, setDissolving] = useState(false)
    const [box, setBox] = useState({ width: 0, height: 0 })

    useAnimatedReaction(
      () => clock.value >= lineEnd,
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
        {!dissolving || box.width <= 0 ? children : null}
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
                lineEnd={lineEnd}
                delay={delay}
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
              const seed = (index + 1) * 17
              const ratio = (seed % PARTICLE_COUNT) / PARTICLE_COUNT
              return (
                <DissolveParticle
                  key={`p-${index}`}
                  clock={clock}
                  lineEnd={lineEnd}
                  startX={box.width * (0.05 + ratio * 0.9)}
                  startY={boxHeight * (0.15 + ((seed % 5) / 5) * 0.7)}
                  driftX={((seed % 9) - 4) * 8}
                  driftY={-24 - (seed % 6) * 7}
                  delay={(seed % 5) * 0.05}
                  radius={1.8 + (seed % 3) * 0.8}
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
