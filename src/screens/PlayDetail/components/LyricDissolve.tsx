import { memo, useCallback, useState } from 'react'
import { Text, View, type LayoutChangeEvent, type TextStyle } from 'react-native'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  runOnJS,
} from 'react-native-reanimated'
import { setSpText } from '@/utils/pixelRatio'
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
  ignoreClock?: boolean
  children: React.ReactNode
}

const DISSOLVE_MS = 280
const BLOCK_DELAYS = [0.62, 0.08, 0.44, 0, 0.71, 0.28]
const BLOCK_COUNT = BLOCK_DELAYS.length
const BLOCK_DRIFT_X = [3, -4, 2, -2, 5, -3]
const BLOCK_DRIFT_Y = [-5, 4, -3, -6, 5, 3]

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
    lineEnd: number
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
      const elapsed = clock.value - lineEnd
      if (lineEnd <= 0 || elapsed < 0) {
        return { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] }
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
          <Text style={[style, { fontSize: setSpText(size), color }]} numberOfLines={1} ellipsizeMode="clip">
            {text}
          </Text>
        </View>
      </Animated.View>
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
    ignoreClock = false,
    children,
  }: LyricDissolveProps) => {
    const clock = getCurrentPositionMsShared()
    const [dissolving, setDissolving] = useState(false)
    const [cleared, setCleared] = useState(false)
    const [box, setBox] = useState({ width: 0, height: 0 })

    useAnimatedReaction(
      () => {
        if (ignoreClock) return 0
        const elapsed = clock.value - lineEnd
        return lineEnd <= 0 || elapsed < 0 ? 0 : elapsed < DISSOLVE_MS ? 1 : 2
      },
      (phase, prev) => {
        if (phase === prev) return
        runOnJS(setDissolving)(phase === 1)
        runOnJS(setCleared)(phase === 2)
      },
      [lineEnd, ignoreClock]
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

    const showBlocks = dissolving && !cleared && box.width > 0

    return (
      <View
        onLayout={handleLayout}
        pointerEvents="none"
        style={{ minHeight: lineHeight, width: '100%', overflow: 'visible' }}
      >
        {!showBlocks && !cleared ? children : null}
        {showBlocks ? (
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
          </View>
        ) : null}
      </View>
    )
  }
)

export default LyricDissolve
