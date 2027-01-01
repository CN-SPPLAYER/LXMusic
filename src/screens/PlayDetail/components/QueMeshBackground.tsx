import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { Canvas, ImageShader, Rect, Shader, Skia, type Uniforms } from '@shopify/react-native-skia'
import { useDerivedValue, useFrameCallback, useSharedValue, useAnimatedStyle, withTiming, runOnJS } from 'react-native-reanimated'
import Animated from 'react-native-reanimated'
import MusicFreeBackground from './MusicFreeBackground'
import { immersiveCoverFadeValue } from '../immersiveCoverFade'
import LinearGradient from 'react-native-linear-gradient'
import { useSettingValue } from '@/store/setting/hook'
import { useQueCoverSnapshot, type QueCoverSnapshot } from '@/core/queCover'
import { QUE_CLASSIC_SKSL, QUE_FLUID_SKSL } from '@/core/queShaders'
import { parseColor } from '@/utils/color'

const toRgba = (color: string, alpha = 1): number[] => {
  const rgb = parseColor(color)
  return [rgb.r / 255, rgb.g / 255, rgb.b / 255, alpha]
}

const darkenRgba = (color: string, factor: number): number[] => {
  const rgb = parseColor(color)
  return [(rgb.r * factor) / 255, (rgb.g * factor) / 255, (rgb.b * factor) / 255, 1]
}

const CoverLayer = memo(({ snapshot, immersiveCover }: { snapshot: QueCoverSnapshot; immersiveCover: boolean }) => {
  const flowStyle = useSettingValue('player.queLyricFlowStyle')
  const { colors, image: coverImage } = snapshot
  const coverStyle = useAnimatedStyle(() => ({ opacity: 1 - immersiveCoverFadeValue.value }))
  const [size, setSize] = useState({ width: 0, height: 0 })
  const time = useSharedValue(0)

  useFrameCallback((frame) => {
    'worklet'
    if (flowStyle === 2) return
    const dt = frame.timeSincePreviousFrame
    if (dt == null) return
    time.value += Math.min(dt, 64) / 1000
  })

  const fluidEffect = useMemo(() => {
    try {
      return Skia.RuntimeEffect.Make(QUE_FLUID_SKSL)
    } catch {
      return null
    }
  }, [])
  const classicEffect = useMemo(() => {
    try {
      return Skia.RuntimeEffect.Make(QUE_CLASSIC_SKSL)
    } catch {
      return null
    }
  }, [])

  const color0 = useMemo(() => toRgba(colors[0]), [colors])
  const color1 = useMemo(() => toRgba(colors[1]), [colors])
  const color2 = useMemo(() => toRgba(colors[2]), [colors])
  const color3 = useMemo(() => darkenRgba(colors[2], 0.5), [colors])

  const fluidUniforms = useDerivedValue(
    () => ({
      u_time: time.value,
      u_resolution: [size.width, size.height],
      c0: color0,
      c1: color1,
      c2: color2,
      c3: color3,
    }),
    [size.width, size.height, color0, color1, color2, color3]
  )
  const classicUniforms = useDerivedValue(
    () => ({
      u_time: time.value,
      u_resolution: [size.width, size.height],
    }),
    [size.width, size.height]
  )

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout
    if (width <= 0 || height <= 0) return
    setSize((prev) =>
      Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5
        ? prev
        : { width, height }
    )
  }, [])

  const useClassic = flowStyle === 1 && classicEffect && coverImage
  const ready = size.width > 0 && size.height > 0

  return (
    <View style={styles.container} onLayout={handleLayout}>
      {ready && (flowStyle === 2 || (!useClassic && !fluidEffect)) ? (
        <LinearGradient
          colors={[colors[0], colors[1]]}
          style={StyleSheet.absoluteFill}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
        />
      ) : null}
      {ready && flowStyle !== 2 && !useClassic && fluidEffect ? (
        <Canvas style={StyleSheet.absoluteFill}>
          <Rect x={0} y={0} width={size.width} height={size.height}>
            <Shader source={fluidEffect} uniforms={fluidUniforms as unknown as Uniforms} />
          </Rect>
        </Canvas>
      ) : null}
      {ready && flowStyle === 1 && classicEffect && coverImage ? (
        <Canvas style={StyleSheet.absoluteFill}>
          <Rect x={0} y={0} width={size.width} height={size.height}>
            <Shader source={classicEffect} uniforms={classicUniforms as unknown as Uniforms}>
              <ImageShader
                image={coverImage}
                tx="clamp"
                ty="clamp"
                fit="fill"
                rect={{ x: 0, y: 0, width: size.width, height: size.height }}
              />
            </Shader>
          </Rect>
        </Canvas>
      ) : null}
      {immersiveCover ? <Animated.View key={snapshot.pic} style={[StyleSheet.absoluteFill, coverStyle]}>
        <MusicFreeBackground pic={snapshot.pic} immersiveCoverEnabled showImmersiveCover renderBase={false} />
      </Animated.View> : null}
    </View>
  )
})

const QueMeshBackground = memo(({ pic, immersiveCover = false }: { pic: string; immersiveCover?: boolean }) => {
  const ready = useQueCoverSnapshot(pic)
  const [layers, setLayers] = useState<{ front: QueCoverSnapshot; back: QueCoverSnapshot | null } | null>(null)
  const opacity = useSharedValue(1)
  const dropBack = useCallback((expected: string) => {
    setLayers(current => current?.front.pic === expected ? { front: current.front, back: null } : current)
  }, [])
  useEffect(() => {
    if (!ready) {
      setLayers(null)
      return
    }
    if (ready.pic !== pic) return
    setLayers(current => current?.front === ready ? current : { front: ready, back: current?.front ?? null })
    opacity.value = 0
    opacity.value = withTiming(1, { duration: 360 }, finished => {
      if (finished) runOnJS(dropBack)(ready.pic)
    })
  }, [ready, pic, opacity, dropBack])
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }))
  return <View style={styles.container} pointerEvents="none">
    {layers?.back ? <CoverLayer key={layers.back.pic} snapshot={layers.back} immersiveCover={immersiveCover} /> : null}
    {layers ? <Animated.View style={[StyleSheet.absoluteFill, fade]}><CoverLayer key={layers.front.pic} snapshot={layers.front} immersiveCover={immersiveCover} /></Animated.View> : null}
  </View>
})

export default QueMeshBackground

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
  },
})
