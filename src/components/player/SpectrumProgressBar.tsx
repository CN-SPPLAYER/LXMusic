import { memo, useEffect, useRef, useState } from 'react'
import { View, PanResponder } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useDrag } from '@/utils/hooks'

const BAR_HEIGHT = 18
const BAR_WIDTH = 3
const BAR_GAP = 3
const BAR_STEP = BAR_WIDTH + BAR_GAP
const MIN_BAR_COUNT = 24

const SpectrumBar = memo(
  ({ index, phase, color }: { index: number; phase: SharedValue<number>; color: string }) => {
    const style = useAnimatedStyle(() => {
      const t = phase.value * Math.PI * 2
      const raw =
        Math.sin(index * 0.42 + t) * 0.6 + Math.sin(index * 0.17 - t * 1.35 + 0.7) * 0.4
      const scale = 0.3 + Math.min(1, Math.abs(raw)) * 0.7
      return { transform: [{ scaleY: scale }] }
    })
    return (
      <Animated.View
        style={[
          {
            width: BAR_WIDTH,
            height: BAR_HEIGHT,
            marginRight: BAR_GAP,
            borderRadius: BAR_WIDTH / 2,
            backgroundColor: color,
          },
          style,
        ]}
      />
    )
  }
)

const PressBar = ({
  onDragState,
  setDragProgress,
  onSetProgress,
  height,
}: {
  onDragState: (drag: boolean) => void
  setDragProgress: (progress: number) => void
  onSetProgress: (progress: number) => void
  height: number
}) => {
  const { onLayout, onDragStart, onDragEnd, onDrag } = useDrag(
    onSetProgress,
    onDragState,
    setDragProgress
  )
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderMove: (_evt, gestureState) => {
        onDrag(gestureState.dx)
      },
      onPanResponderGrant: (_evt, gestureState) => {
        onDragStart(gestureState.dx, _evt.nativeEvent.locationX)
      },
      onPanResponderRelease: () => {
        onDragEnd()
      },
    })
  ).current

  return (
    <View
      onLayout={onLayout}
      style={{ position: 'absolute', left: 0, top: 0, width: '100%', height, zIndex: 6 }}
      {...panResponder.panHandlers}
    />
  )
}

export default ({
  progress,
  duration,
  buffered,
  onDragChange,
  paddingTop,
  activeColorOverride,
}: {
  progress: number
  duration: number
  buffered: number
  onDragChange?: (dragState: { isDraging: boolean; dragProgress: number }) => void
  paddingTop?: number
  activeColorOverride?: string
}) => {
  const theme = useTheme()
  const [draging, setDraging] = useState(false)
  const [dragProgress, setDragProgress] = useState(0)
  const [trackWidth, setTrackWidth] = useState(0)
  const phase = useSharedValue(0)
  const activeColor = activeColorOverride ?? (theme.isDark ? theme['c-font'] : theme['c-primary'])

  useEffect(() => {
    phase.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.linear }), -1, false)
  }, [phase])

  const onDragChangeRef = useRef(onDragChange)
  onDragChangeRef.current = onDragChange
  useEffect(() => {
    onDragChangeRef.current?.({ isDraging: draging, dragProgress })
  }, [draging, dragProgress])

  const durationRef = useRef(duration)
  durationRef.current = duration
  const onSetProgress = (value: number) => {
    global.app_event.setProgress(value * durationRef.current)
  }

  const shownProgress = draging ? dragProgress : progress
  const clamped = Math.min(1, Math.max(0, shownProgress))
  const barCount = Math.max(MIN_BAR_COUNT, Math.floor(trackWidth / BAR_STEP))

  return (
    <View
      style={[
        styles.progress,
        { height: BAR_HEIGHT + 12 },
        paddingTop != null ? { paddingTop } : null,
      ]}
    >
      <View
        style={[styles.track, { height: BAR_HEIGHT }]}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width
          if (w > 0 && w !== trackWidth) setTrackWidth(w)
        }}
      >
        <View
          style={[styles.trackBg, { backgroundColor: theme['c-primary-light-300-alpha-800'] }]}
        />
        <View
          style={[styles.buffered, { backgroundColor: theme['c-primary-light-400-alpha-700'], width: `${buffered * 100}%` }]}
        />
        {trackWidth > 0 ? (
          <View style={[styles.waveClip, { width: `${clamped * 100}%` }]}>
            <View style={[styles.barRow, { width: trackWidth }]}>
              {Array.from({ length: barCount }, (_, index) => (
                <SpectrumBar key={index} index={index} phase={phase} color={activeColor} />
              ))}
            </View>
          </View>
        ) : null}
      </View>
      <PressBar
        onDragState={setDraging}
        setDragProgress={setDragProgress}
        onSetProgress={onSetProgress}
        height={BAR_HEIGHT + 12}
      />
    </View>
  )
}

const styles = createStyle({
  progress: {
    width: '100%',
    justifyContent: 'center',
    zIndex: 1,
  },
  track: {
    width: '100%',
    position: 'relative',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: 9,
  },
  trackBg: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    borderRadius: 9,
  },
  buffered: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 9,
  },
  waveClip: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  barRow: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
})
