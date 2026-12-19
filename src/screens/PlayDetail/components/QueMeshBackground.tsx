import { memo, useMemo } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import LinearGradient from 'react-native-linear-gradient'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { parseColor, toCssRgb } from '@/utils/color'
import { defaultHeaders } from '@/components/common/Image'

const shade = (color: string, factor: number) => {
  const rgb = parseColor(color)
  return toCssRgb({
    r: Math.min(255, Math.max(0, rgb.r * factor)),
    g: Math.min(255, Math.max(0, rgb.g * factor)),
    b: Math.min(255, Math.max(0, rgb.b * factor)),
  })
}

const withAlpha = (color: string, alpha: number) => {
  const rgb = parseColor(color)
  return `rgba(${Math.round(rgb.r)},${Math.round(rgb.g)},${Math.round(rgb.b)},${alpha})`
}

const QueMeshBackground = memo(({ pic }: { pic: string }) => {
  const flowStyle = useSettingValue('player.queLyricFlowStyle')
  const theme = useTheme()
  const colors = useMemo(() => {
    const base = theme['c-primary']
    return [base, shade(base, 0.45), shade(base, 0.22)]
  }, [theme])
  const source = useMemo(
    () => (/^https?:/i.test(pic) ? { uri: pic, headers: defaultHeaders } : { uri: pic }),
    [pic]
  )

  if (flowStyle === 2) {
    return (
      <View style={styles.container}>
        <LinearGradient
          colors={[colors[0], colors[1]]}
          style={StyleSheet.absoluteFill}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
        />
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={[colors[1], colors[2]]}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
      />
      <Image
        source={source}
        style={StyleSheet.absoluteFill}
        blurRadius={50}
        resizeMode="cover"
        fadeDuration={180}
      />
      <LinearGradient
        colors={['rgba(0,0,0,0.12)', 'rgba(0,0,0,0.52)']}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
      />
      {flowStyle === 0 ? (
        <LinearGradient
          colors={[withAlpha(colors[0], 0.38), 'rgba(0,0,0,0)']}
          style={StyleSheet.absoluteFill}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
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
