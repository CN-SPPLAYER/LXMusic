import { memo, useEffect, useRef, useState } from 'react'
import { View, PanResponder } from 'react-native'
import Animated, {
  cancelAnimation,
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
import { useIsPlay } from '@/store/player/hook'

const BAR_HEIGHT = 18
const WAVE_HEIGHT = BAR_HEIGHT - 4
const LINE_HEIGHT = 2
const BAR_WIDTH = 3
const BAR_GAP = 3
const BAR_STEP = BAR_WIDTH + BAR_GAP
const BAR_COUNT = 36

const WaveBar = memo(
  ({
    index,
    count,
    phase,
    level,
    color,
  }: {
    index: number
    count: number
    phase: SharedValue<number>
    level: SharedValue<number>
    color: string
  }) => {
    const style = useAnimatedStyle(() => {
      const t = phase.value * Math.PI * 2
      const norm = count > 1 ? index / (count - 1) : 0.5
      const center = 0.25 + 0.75 * Math.sin(Math.PI * norm)
      const harmonic =
        Math.sin(index * 0.22 + t) * 0.45 +
        Math.sin(index * 0.09 - t * 1.5 + 0.8) * 0.35 +
        Math.sin(index * 0.61 + t * 2.1) * 0.2
      const wave = 0.45 + 0.55 * (0.5 + harmonic * 0.5)
      const amplitude = 0.12 + level.value * 0.88
      const scale = Math.max(0.08, Math.min(1, center * wave * amplitude))
      return { transform: [{ scaleY: scale }] }
    })
    return (
      <Animated.View
        style={[
          {
            width: BAR_WIDTH,
            height: WAVE_HEIGHT,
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

const Waveform = memo(
  ({
    count,
    phase,
    level,
    color,
  }: {
    count: number
    phase: SharedValue<number>
    level: SharedValue<number>
    color: string
  }) => (
    <View style={styles.barRow}>
      {Array.from({ length: count }, (_, index) => (
        <WaveBar
          key={index}
          index={index}
          count={count}
          phase={phase}
          level={level}
          color={color}
        />
      ))}
    </View>
  )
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
  const isPlay = useIsPlay()
  const [draging, setDraging] = useState(false)
  const [dragProgress, setDragProgress] = useState(0)
  const [trackWidth, setTrackWidth] = useState(0)
  const phase = useSharedValue(0)
  const level = useSharedValue(isPlay ? 1 : 0)
  const activeColor = activeColorOverride ?? (theme.isDark ? theme['c-font'] : theme['c-primary'])
  const inactiveColor = theme['c-primary-light-300-alpha-800']

  useEffect(() => {
    if (isPlay) {
      phase.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.linear }), -1, false)
    } else {
      cancelAnimation(phase)
    }
  }, [isPlay, phase])

  useEffect(() => {
    level.value = withTiming(isPlay ? 1 : 0, {
      duration: isPlay ? 200 : 520,
      easing: Easing.out(Easing.cubic),
    })
  }, [isPlay, level])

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
  const clampedBuffered = Math.min(1, Math.max(0, buffered))
  const barCount = Math.max(BAR_COUNT, Math.ceil(trackWidth / BAR_STEP))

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
        <View style={[styles.waveLayer, { height: WAVE_HEIGHT }]}>
          {trackWidth > 0 ? (
            <Waveform count={barCount} phase={phase} level={level} color={inactiveColor} />
          ) : null}
        </View>
        {trackWidth > 0 ? (
          <View
            style={[styles.waveClip, { height: WAVE_HEIGHT, width: `${clamped * 100}%` }]}
          >
            <View style={{ width: trackWidth, height: WAVE_HEIGHT }}>
              <Waveform count={barCount} phase={phase} level={level} color={activeColor} />
            </View>
          </View>
        ) : null}
        <View
          style={[
            styles.baseLine,
            { height: LINE_HEIGHT, borderRadius: LINE_HEIGHT / 2, backgroundColor: inactiveColor },
          ]}
        >
          <View
            style={[
              styles.lineFill,
              {
                width: `${clampedBuffered * 100}%`,
                backgroundColor: theme['c-primary-light-400-alpha-700'],
              },
            ]}
          />
          <View
            style={[
              styles.lineFill,
              { width: `${clamped * 100}%`, backgroundColor: activeColor },
            ]}
          />
        </View>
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
    overflow: 'hidden',
  },
  waveLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  waveClip: {
    position: 'absolute',
    left: 0,
    top: 0,
    overflow: 'hidden',
  },
  barRow: {
    height: WAVE_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  baseLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  lineFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
  },
})
