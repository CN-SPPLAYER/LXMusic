import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { StyleSheet, View, useWindowDimensions } from 'react-native'
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

const IN_MS = 340
const OUT_MS = 300
const EASING = Easing.out(Easing.quad)

interface Props {
  children: (close: () => void) => React.ReactNode
  onClosed: () => void
}

export default memo(({ children, onClosed }: Props) => {
  const { width } = useWindowDimensions()
  const offset = useSharedValue(Math.max(1, width))
  const closingRef = useRef(false)
  const [closing, setClosing] = useState(false)
  const [hardwareLayer, setHardwareLayer] = useState(true)

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }],
  }))

  useEffect(() => {
    offset.value = withTiming(0, { duration: IN_MS, easing: EASING }, (finished) => {
      if (finished) runOnJS(setHardwareLayer)(false)
    })
  }, [offset])

  const finishClose = useCallback(() => {
    setHardwareLayer(false)
    onClosed()
  }, [onClosed])

  const close = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true
    setClosing(true)
    setHardwareLayer(true)
    offset.value = withTiming(
      Math.max(1, width),
      { duration: OUT_MS, easing: EASING },
      (finished) => {
        if (finished) runOnJS(finishClose)()
      }
    )
  }, [offset, finishClose, width])

  return (
    <View style={styles.root} pointerEvents="box-none">
      <Animated.View
        renderToHardwareTextureAndroid={hardwareLayer}
        style={[styles.fill, animatedStyle]}
      >
        {children(close)}
      </Animated.View>
      {closing ? <View style={styles.fill} /> : null}
    </View>
  )
})

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
  },
  fill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
  },
})
