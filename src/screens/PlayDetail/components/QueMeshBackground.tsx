import { memo, useCallback, useMemo, useState } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { Canvas, ImageShader, Rect, Shader, Skia, type Uniforms } from '@shopify/react-native-skia'
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated'
import LinearGradient from 'react-native-linear-gradient'
import { useSettingValue } from '@/store/setting/hook'
import { useQueCoverColors, useQueCoverImage } from '@/core/queCover'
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

const QueMeshBackground = memo(({ pic }: { pic: string }) => {
  const flowStyle = useSettingValue('player.queLyricFlowStyle')
  const colors = useQueCoverColors(pic)
  const coverImage = useQueCoverImage(flowStyle === 1 ? pic : null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const time = useSharedValue(0)
  const pendingDt = useSharedValue(0)

  useFrameCallback((frame) => {
    'worklet'
    if (flowStyle === 2) return
    const dt = frame.timeSincePreviousFrame
    if (dt == null) return
    pendingDt.value += dt
    if (pendingDt.value < 33) return
    time.value += pendingDt.value / 1000
    pendingDt.value = 0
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

  const ready = size.width > 0 && size.height > 0

  return (
    <View style={styles.container} onLayout={handleLayout}>
      {ready && flowStyle === 2 ? (
        <LinearGradient
          colors={[colors[0], colors[1]]}
          style={StyleSheet.absoluteFill}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
        />
      ) : null}
      {ready && flowStyle === 0 && fluidEffect ? (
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
                tx="mirror"
                ty="mirror"
                fit="fill"
                rect={{ x: 0, y: 0, width: size.width, height: size.height }}
              />
            </Shader>
          </Rect>
        </Canvas>
      ) : null}
      {ready && flowStyle !== 2 && !(flowStyle === 0 ? fluidEffect : classicEffect && coverImage) ? (
        <LinearGradient
          colors={[colors[0], colors[1]]}
          style={StyleSheet.absoluteFill}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
        />
      ) : null}
    </View>
  )
})

export default QueMeshBackground

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
  },
})
