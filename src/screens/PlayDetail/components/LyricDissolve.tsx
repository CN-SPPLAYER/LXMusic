import { memo, useCallback, useState, type ReactNode } from 'react'
import { View, type LayoutChangeEvent } from 'react-native'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import MaskedView from '@react-native-masked-view/masked-view'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'

interface LyricDissolveProps {
  lineEnd: number
  lineHeight: number
  color: string
  children: ReactNode
}

const BLOCK_DELAYS = [0, 0.34, 0.1, 0.46, 0.22, 0.4]
const BLOCK_COUNT = BLOCK_DELAYS.length
const DISSOLVE_MS = 800
const BLOCK_DURATION = 0.5
const PARTICLE_COUNT = 14
const PARTICLE_LIFE_MS = 620

const DissolveBlock = memo(
  ({
    clock,
    lineEnd,
    delay,
    width,
    height,
  }: {
    clock: SharedValue<number>
    lineEnd: number
    delay: number
    width: number
    height: number
  }) => {
    const style = useAnimatedStyle(() => {
      const t = (clock.value - lineEnd) / DISSOLVE_MS
      if (t <= 0) return { opacity: 1 }
      const local = (t - delay) / BLOCK_DURATION
      const opacity = 1 - Math.max(0, Math.min(1, local))
      return { opacity }
    })
    return <Animated.View style={[{ width, height, backgroundColor: '#ffffff' }, style]} />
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
        return {
          opacity: 0,
          transform: [{ translateX: 0 }, { translateY: 0 }],
        }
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

const LyricDissolve = memo(({ lineEnd, lineHeight, color, children }: LyricDissolveProps) => {
  const clock = getCurrentPositionMsShared()
  const [size, setSize] = useState({ width: 0, height: 0 })

  const handleLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout
    if (width <= 0 || height <= 0) return
    setSize((prev) =>
      Math.abs(prev.width - width) > 0.5 || Math.abs(prev.height - height) > 0.5
        ? { width, height }
        : prev
    )
  }, [])

  const blockWidth = size.width > 0 ? size.width / BLOCK_COUNT : 0
  const particleHeight = size.height > 0 ? size.height : lineHeight

  return (
    <View onLayout={handleLayout} style={{ minHeight: lineHeight }}>
      {blockWidth > 0 ? (
        <MaskedView
          collapsable={false}
          androidRenderingMode="software"
          style={{ width: size.width, height: size.height }}
          maskElement={
            <View
              style={{
                flexDirection: 'row',
                width: size.width,
                height: size.height,
              }}
            >
              {BLOCK_DELAYS.map((delay, index) => (
                <DissolveBlock
                  key={index}
                  clock={clock}
                  lineEnd={lineEnd}
                  delay={delay}
                  width={blockWidth}
                  height={size.height}
                />
              ))}
            </View>
          }
        >
          {children}
        </MaskedView>
      ) : (
        children
      )}
      {blockWidth > 0
        ? Array.from({ length: PARTICLE_COUNT }, (_, index) => {
            const seed = (index + 1) * 17
            const ratio = (seed % PARTICLE_COUNT) / PARTICLE_COUNT
            const driftX = ((seed % 9) - 4) * 7
            const driftY = -18 - (seed % 6) * 6
            return (
              <DissolveParticle
                key={index}
                clock={clock}
                lineEnd={lineEnd}
                startX={size.width * (0.12 + ratio * 0.76)}
                startY={particleHeight * (0.2 + ((seed % 5) / 5) * 0.6)}
                driftX={driftX}
                driftY={driftY}
                delay={(seed % 5) * 0.06}
                radius={1.6 + (seed % 3) * 0.7}
                color={color}
              />
            )
          })
        : null}
    </View>
  )
})

export default LyricDissolve
