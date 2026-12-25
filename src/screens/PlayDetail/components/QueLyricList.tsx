import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native'
import Animated, {
  Easing,
  interpolateColor,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { useLyricFontFamily } from '@/core/lyricFont'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import type { Line, Word, WordLines } from '@/plugins/lyric'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import useLyricColors, { type LyricColors } from '@/utils/hooks/useLyricColors'
import QueWordLine from './QueWordLine'

const ALIGN_POS = 0.32
const WAIT_GAP_MIN_MS = 2500
const SPRING_DURATION_BASE = 460
const SPRING_BOUNCE_BASE = 0.2
const SPRING_BOUNCE_STEP = 0.05
const DELAY_UNIT = 24
const DELAY_POWER = 1.2
const DURATION_STEP = 32
const FADE_TOP = 0.15
const FADE_BOTTOM = 0.3
const FADE_TOP_BLUR = 0.3
const FADE_BOTTOM_BLUR = 0.5
const LINE_PADDING_H = 10
const WINDOW_ABOVE = 6
const WINDOW_BELOW = 14

const findLineAt = (times: number[], t: number) => {
  'worklet'
  if (!times.length) return 0
  let low = 0
  let high = times.length - 1
  let idx = -1
  while (low <= high) {
    const mid = (low + high) >> 1
    if (times[mid] <= t) {
      idx = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return idx < 0 ? 0 : idx
}

interface QueLyricListProps {
  lyricLines: Line[]
  wordLines: WordLines
  activeLine: number
  fontSize: number
  fontSizeSp: number
  lineHeight: number
  textAlign: 'left' | 'center' | 'right'
  fontWeight: '700' | '400'
  shouldShowWordLyric: boolean
  enablePress: boolean
  onPressLine: (index: number) => void
  onDragChange?: (dragging: boolean, lineIndex: number) => void
}

interface QueLyricLineProps {
  line: Line
  index: number
  currentLine: number
  waiting: boolean
  targetY: number
  delay: number
  duration: number
  bounce: number
  animate: boolean
  viewportHeight: number
  maskBlur: boolean
  width: number
  fontSize: number
  fontSizeSp: number
  lineHeight: number
  lineSpacing: number
  textAlign: 'left' | 'center' | 'right'
  fontWeight: '700' | '400'
  fontFamily: string
  shouldShowWordLyric: boolean
  word: Word[] | null
  nextWord: Word[] | null
  nextLineTime: number
  hasTranslation: boolean
  theme: ReturnType<typeof useTheme>
  lyricColors: LyricColors | null
  enablePress: boolean
  playbackRate: number
  onPress: (index: number) => void
  onLayoutHeight: (index: number, height: number) => void
}

const QueLyricLine = memo(
  ({
    line,
    index,
    currentLine,
    waiting,
    targetY,
    delay,
    duration,
    bounce,
    animate,
    viewportHeight,
    maskBlur,
    width,
    fontSize,
    fontSizeSp,
    lineHeight,
    lineSpacing,
    textAlign,
    fontWeight,
    fontFamily,
    shouldShowWordLyric,
    word,
    nextWord,
    nextLineTime,
    hasTranslation,
    theme,
    lyricColors,
    enablePress,
    playbackRate,
    onPress,
    onLayoutHeight,
  }: QueLyricLineProps) => {
    const isCurrent = index === currentLine
    const flowActive = isCurrent || index === currentLine - 1
    const y = useSharedValue(targetY)
    const target = useSharedValue(targetY)
    const velocity = useSharedValue(0)
    const omega = useSharedValue(0)
    const zeta = useSharedValue(1)
    const elapsed = useSharedValue(0)
    const delayRemain = useSharedValue(0)
    const durationLimit = useSharedValue(0)
    const peak = useSharedValue(1)
    const running = useSharedValue(false)
    const scale = useSharedValue(isCurrent && !waiting ? 1.02 : 1)
    const opacityAnime = useSharedValue(isCurrent && !waiting ? 1 : 0)
    const lastTargetRef = useRef(targetY)

    const frameCb = useFrameCallback((frame) => {
      'worklet'
      if (!running.value) return
      const rawDt = Math.min(Math.max(frame.timeSincePreviousFrame ?? 16, 0), 100)
      elapsed.value += rawDt
      if (elapsed.value < delayRemain.value) return
      if (elapsed.value - delayRemain.value > durationLimit.value * 3) {
        y.value = target.value
        velocity.value = 0
        running.value = false
        return
      }
      const dt = Math.min(Math.max(rawDt / 1000, 0), 0.05)
      if (dt <= 0) return
      const to = target.value
      const eps = y.value - to
      const w = omega.value
      const z = zeta.value
      if (z >= 0.999) {
        const e = Math.exp(-w * dt)
        const u = velocity.value + w * eps
        y.value = to + e * (eps + u * dt)
        velocity.value = e * (velocity.value - w * u * dt)
      } else {
        const wd = w * Math.sqrt(1 - z * z)
        const e = Math.exp(-z * w * dt)
        const ct = Math.cos(wd * dt)
        const st = Math.sin(wd * dt)
        const b = (velocity.value + z * w * eps) / wd
        const nextEps = e * (eps * ct + b * st)
        y.value = to + nextEps
        velocity.value = -z * w * nextEps + e * wd * (-eps * st + b * ct)
      }
      const nextPeak = Math.max(peak.value, Math.abs(y.value - to))
      peak.value = nextPeak
      const settle = Math.max(1e-6, 1e-4 * nextPeak)
      if (Math.abs(y.value - to) < settle && Math.abs(velocity.value) < settle * 20) {
        y.value = to
        velocity.value = 0
        running.value = false
      }
    }, false)

    useEffect(() => {
      if (lastTargetRef.current === targetY) return
      lastTargetRef.current = targetY
      target.value = targetY
      if (!animate) {
        y.value = targetY
        velocity.value = 0
        running.value = false
        return
      }
      const durationSec = Math.max(1, duration) / 1000
      omega.value = 8 / durationSec
      zeta.value = 1 - 0.5 * Math.min(1, Math.max(0, bounce))
      elapsed.value = 0
      delayRemain.value = delay
      durationLimit.value = duration
      peak.value = Math.max(1e-4, Math.abs(y.value - targetY))
      running.value = true
      frameCb.setActive(true)
    }, [
      targetY,
      animate,
      delay,
      duration,
      bounce,
      y,
      target,
      velocity,
      omega,
      zeta,
      elapsed,
      delayRemain,
      durationLimit,
      peak,
      running,
      frameCb,
    ])

    useEffect(() => {
      const nextScale = isCurrent && !waiting ? 1.02 : 1
      if (scale.value !== nextScale) {
        scale.value = withTiming(nextScale, {
          duration: 640,
          easing: Easing.inOut(Easing.cubic),
        })
      }
      const nextOpacity = isCurrent && !waiting ? 1 : 0
      if (opacityAnime.value !== nextOpacity) {
        opacityAnime.value = withTiming(nextOpacity, {
          duration: 320,
          easing: Easing.linear,
        })
      }
    }, [isCurrent, waiting, scale, opacityAnime])

    const scaleStyle = useAnimatedStyle(() => ({
      transform: [{ scale: scale.value }],
    }))

    const rowStyle = useAnimatedStyle(() => {
      const fadeTop = Math.max(1, viewportHeight * (maskBlur ? FADE_TOP_BLUR : FADE_TOP))
      const fadeBottom = Math.max(1, viewportHeight * (maskBlur ? FADE_BOTTOM_BLUR : FADE_BOTTOM))
      const top = Math.min(Math.max(y.value / fadeTop, 0), 1)
      const bottom = Math.min(Math.max((viewportHeight - y.value) / fadeBottom, 0), 1)
      const fade = top * top * (3 - 2 * top) * bottom * bottom * (3 - 2 * bottom)
      return {
        opacity: fade,
        transform: [{ translateY: y.value }],
      }
    }, [maskBlur, viewportHeight])

    const isBlank = line.text.trim() === ''
    const wordMatchesText = useMemo(() => {
      if (!word || word.length === 0) return false
      const wordText = word.map((item) => item.text).join('')
      return wordText === line.text
    }, [word, line.text])
    const hasWord = shouldShowWordLyric && !!word && word.length > 0 && wordMatchesText
    const prewarmNext = hasWord && index === currentLine + 1
    const showFlow = hasWord && (flowActive || prewarmNext)

    const textOpacityStyle = useAnimatedStyle(() => ({
      opacity: showFlow ? 1 : 0.26 + opacityAnime.value * 0.74,
    }))
    const transOpacityStyle = useAnimatedStyle(() => ({
      opacity: 0.3 + opacityAnime.value * 0.12,
    }))

    const activeTextColor =
      lyricColors?.active ??
      (theme.isDark ? theme['c-font'] : theme['c-primary-font-active'])
    const inactiveTextColor = lyricColors ? lyricColors.inactive : theme['c-450']
    const textColor = isCurrent ? activeTextColor : inactiveTextColor
    const transColor = isCurrent
      ? (lyricColors?.activeTranslation ?? theme['c-primary'])
      : lyricColors
        ? lyricColors.inactiveTranslation
        : theme['c-450']
    const playedColor = lyricColors?.active ?? activeTextColor
    const unplayedColor = lyricColors?.wordUnplayed ?? theme['c-450']

    const translationText = useMemo(
      () =>
        line.extendedLyrics
          .filter((lrc) => lrc.trim() !== '')
          .join('\n'),
      [line.extendedLyrics]
    )

    const handleLayout = useCallback(
      (event: LayoutChangeEvent) => {
        onLayoutHeight(index, event.nativeEvent.layout.height)
      },
      [onLayoutHeight, index]
    )

    const handlePress = useCallback(() => {
      onPress(index)
    }, [onPress, index])

    const mainTextStyle = {
      color: textColor,
      fontSize,
      lineHeight,
      fontWeight,
      fontFamily,
      includeFontPadding: false,
      textAlign,
    } as const

    const translationStyle = {
      color: transColor,
      fontSize: fontSize / 1.5,
      lineHeight: lineHeight * 0.75,
      fontWeight,
      fontFamily,
      includeFontPadding: false,
      textAlign,
      paddingTop: 5,
    } as const

    const body = (
      <View style={{ width: '100%' }}>
        <View style={{ paddingBottom: lineSpacing }} onLayout={handleLayout}>
          <Animated.View
            style={[
              scaleStyle,
              {
                transformOrigin:
                  textAlign === 'right'
                    ? 'right bottom'
                    : textAlign === 'center'
                      ? 'center bottom'
                      : 'left bottom',
              },
            ]}
          >
            {showFlow ? (
              <QueWordLine
                text={line.text}
                words={word ?? []}
                lineTime={line.time}
                nextLineTime={nextLineTime}
                nextWords={nextWord}
                width={width}
                fontSize={fontSize}
                fontSizeSp={fontSizeSp}
                lineHeight={lineHeight}
                textAlign={textAlign}
                fontWeight={fontWeight}
                isCurrent={isCurrent}
                flowActive={flowActive}
                prewarm={prewarmNext}
                waiting={waiting}
                opacityAnime={opacityAnime}
                playedColor={playedColor}
                unplayedColor={unplayedColor}
                textColor={textColor}
                playbackRate={playbackRate}
              />
            ) : isBlank ? null : (
              <Animated.Text style={[mainTextStyle, textOpacityStyle]}>
                {line.text}
              </Animated.Text>
            )}
          </Animated.View>
          {hasTranslation && translationText ? (
            <Animated.Text style={[translationStyle, transOpacityStyle]}>
              {translationText}
            </Animated.Text>
          ) : null}
        </View>
      </View>
    )

    return (
      <Animated.View
        style={[
          styles.lineRow,
          {
            width,
            left: LINE_PADDING_H,
          },
          rowStyle,
        ]}
      >
        {enablePress ? (
          <Pressable onPress={handlePress} style={styles.linePress}>
            {body}
          </Pressable>
        ) : (
          body
        )}
      </Animated.View>
    )
  }
)

interface QueWaitDotsProps {
  visible: boolean
  lightDuration: number
  playbackRate: number
  lyricHeight: number
  alignY: number
}

const QueWaitDots = memo(
  ({ visible, lightDuration, playbackRate, lyricHeight, alignY }: QueWaitDotsProps) => {
    const opacity = useSharedValue(0)
    const scale = useSharedValue(0)
    const dot0 = useSharedValue(0)
    const dot1 = useSharedValue(0)
    const dot2 = useSharedValue(0)

    useEffect(() => {
      if (visible) {
        opacity.value = 0
        scale.value = 0
        dot0.value = 0
        dot1.value = 0
        dot2.value = 0
        opacity.value = withDelay(
          100,
          withTiming(1, { duration: 460, easing: Easing.out(Easing.cubic) })
        )
        scale.value = withDelay(
          100,
          withTiming(1, { duration: 460, easing: Easing.out(Easing.cubic) })
        )
        const step = Math.max(200, lightDuration / Math.max(0.1, playbackRate)) / 3
        const lightTiming = { duration: 320, easing: Easing.out(Easing.cubic) }
        dot0.value = withDelay(560, withTiming(1, lightTiming))
        dot1.value = withDelay(560 + step, withTiming(1, lightTiming))
        dot2.value = withDelay(560 + step * 2, withTiming(1, lightTiming))
      } else {
        opacity.value = withTiming(0, { duration: 320, easing: Easing.linear })
        scale.value = withTiming(0, { duration: 320, easing: Easing.linear })
      }
    }, [visible, lightDuration, playbackRate, opacity, scale, dot0, dot1, dot2])

    const dotSize = lyricHeight * 0.5
    const containerStyle = useAnimatedStyle(() => ({
      opacity: opacity.value,
      transform: [
        { translateY: alignY + lyricHeight * 0.2 },
        { scale: scale.value },
      ],
    }))
    const dot0Style = useAnimatedStyle(() => ({
      backgroundColor: interpolateColor(
        dot0.value,
        [0, 1],
        ['rgba(255,255,255,0.6)', 'rgba(255,255,255,1)']
      ),
    }))
    const dot1Style = useAnimatedStyle(() => ({
      backgroundColor: interpolateColor(
        dot1.value,
        [0, 1],
        ['rgba(255,255,255,0.6)', 'rgba(255,255,255,1)']
      ),
    }))
    const dot2Style = useAnimatedStyle(() => ({
      backgroundColor: interpolateColor(
        dot2.value,
        [0, 1],
        ['rgba(255,255,255,0.6)', 'rgba(255,255,255,1)']
      ),
    }))
    const dotBase = {
      width: dotSize,
      height: dotSize,
      borderRadius: dotSize / 2,
    }

    return (
      <Animated.View
        pointerEvents="none"
        style={[
          styles.waitDots,
          {
            left: LINE_PADDING_H,
            width: dotSize * 4,
            height: dotSize,
            gap: dotSize * 0.5,
            transformOrigin: 'left bottom',
          },
          containerStyle,
        ]}
      >
        <Animated.View style={[dotBase, dot0Style]} />
        <Animated.View style={[dotBase, dot1Style]} />
        <Animated.View style={[dotBase, dot2Style]} />
      </Animated.View>
    )
  }
)

export default function QueLyricList({
  lyricLines,
  wordLines,
  activeLine,
  fontSize,
  fontSizeSp,
  lineHeight,
  textAlign,
  fontWeight,
  shouldShowWordLyric,
  enablePress,
  onPressLine,
  onDragChange,
}: QueLyricListProps) {
  const theme = useTheme()
  const lyricColors = useLyricColors()
  const fontFamily = useLyricFontFamily()
  const springValue = useSettingValue('player.queSpringValue')
  const playbackRate = useSettingValue('player.playbackRate') || 1
  const maskBlur = useSettingValue('player.queLyricMaskBlur')
  const position = getCurrentPositionMsShared()
  const lineTimes = useMemo(() => lyricLines.map((line) => line.time), [lyricLines])

  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const [layoutVersion, setLayoutVersion] = useState(0)
  const [linesVersion, setLinesVersion] = useState(0)
  const [waitingLine, setWaitingLine] = useState(-1)
  const [dragging, setDragging] = useState(false)
  const [liveLine, setLiveLine] = useState(() => findLineAt(lineTimes, position.value))

  const heightsRef = useRef<number[]>([])
  const scroll = useSharedValue(0)
  const rafRef = useRef<number | null>(null)
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    heightsRef.current = []
    scroll.value = 0
    setDragging(false)
    setWaitingLine(-1)
    setLiveLine(findLineAt(lineTimes, position.value))
    setLayoutVersion((v) => v + 1)
    setLinesVersion((v) => v + 1)
  }, [lyricLines, lineTimes, position, scroll])

  useAnimatedReaction(
    () => findLineAt(lineTimes, position.value),
    (idx, prev) => {
      if (idx !== prev) runOnJS(setLiveLine)(idx)
    },
    [lineTimes]
  )

  const currentLine =
    liveLine >= 0 && liveLine < lyricLines.length
      ? liveLine
      : activeLine >= 0 && activeLine < lyricLines.length
        ? activeLine
        : 0
  const waiting = waitingLine === currentLine

  const lineSpacing = fontSize * 1.25
  const standHeight = fontSize * 2
  const hasTranslation = useMemo(
    () => lyricLines.some((line) => line.extendedLyrics.some((lrc) => lrc.trim() !== '')),
    [lyricLines]
  )
  const translationHeight = hasTranslation ? lineHeight * 0.75 + 5 : 0
  const estimatedHeight = lineHeight + translationHeight + lineSpacing

  const prefix = useMemo(() => {
    const arr = new Array<number>(lyricLines.length)
    let sum = 0
    for (let i = 0; i < lyricLines.length; i++) {
      arr[i] = sum
      const line = lyricLines[i]
      const baseHeight = line.text.trim() === '' ? 0 : lineHeight
      const hasLineTranslation =
        translationHeight > 0 && line.extendedLyrics.some((lrc) => lrc.trim() !== '')
      sum +=
        heightsRef.current[i] ??
        (baseHeight + (hasLineTranslation ? translationHeight : 0) + lineSpacing)
    }
    return arr
  }, [lyricLines, lineHeight, translationHeight, lineSpacing, layoutVersion])

  const alignY = viewport.height * ALIGN_POS
  const bounce = SPRING_BOUNCE_BASE + springValue * SPRING_BOUNCE_STEP

  const waitInfo = useMemo(() => {
    if (!shouldShowWordLyric) return null
    const line = lyricLines[currentLine]
    const next = lyricLines[currentLine + 1]
    const words = wordLines[currentLine]
    if (!line || !next || !words || words.length === 0) return null
    const last = words[words.length - 1]
    const gap = next.time - line.time - last.startTime - last.time
    if (gap <= WAIT_GAP_MIN_MS) return null
    return {
      lastEnd: line.time + last.startTime + last.time,
      lightDuration: Math.max(200, gap - 420),
    }
  }, [lyricLines, wordLines, currentLine, shouldShowWordLyric])

  useAnimatedReaction(
    () => waitInfo != null && position.value > waitInfo.lastEnd,
    (active, prev) => {
      if (active && prev !== true) {
        runOnJS(setWaitingLine)(currentLine)
      } else if (!active && prev === true) {
        runOnJS(setWaitingLine)(-1)
      }
    },
    [waitInfo, currentLine]
  )

  useLayoutEffect(() => {
    setWaitingLine(-1)
  }, [currentLine])

  useEffect(() => {
    if (dragging) return
    if (Math.abs(scroll.value) <= 1) return
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current)
      scrollTimerRef.current = null
    }
    scroll.value = withTiming(0, {
      duration: 640,
      easing: Easing.out(Easing.exp),
    })
  }, [currentLine, dragging, scroll])

  useEffect(() => {
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current)
    }
  }, [])

  const scrollStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scroll.value }],
  }))

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout
    if (width <= 0 || height <= 0) return
    setViewport((prev) =>
      Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5
        ? prev
        : { width, height }
    )
  }, [])

  const scheduleLayoutUpdate = useCallback(() => {
    if (rafRef.current != null) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null
      setLayoutVersion((v) => v + 1)
    })
  }, [])

  const handleLineHeight = useCallback(
    (index: number, height: number) => {
      if (height <= 0) return
      const prev = heightsRef.current[index]
      if (prev != null && Math.abs(prev - height) <= 3) return
      heightsRef.current[index] = height
      scheduleLayoutUpdate()
    },
    [scheduleLayoutUpdate]
  )

  const prefixRef = useRef(prefix)
  prefixRef.current = prefix
  const viewportRef = useRef(viewport)
  viewportRef.current = viewport
  const currentLineRef = useRef(currentLine)
  currentLineRef.current = currentLine
  const lyricLinesRef = useRef(lyricLines)
  lyricLinesRef.current = lyricLines
  const heightsRefLatest = useRef(heightsRef.current)
  heightsRefLatest.current = heightsRef.current
  const estimatedRef = useRef(estimatedHeight)
  estimatedRef.current = estimatedHeight
  const onDragChangeRef = useRef(onDragChange)
  onDragChangeRef.current = onDragChange

  const resolveDragLine = useCallback((scrollOffset: number) => {
    const vp = viewportRef.current
    const prefixArr = prefixRef.current
    const cur = currentLineRef.current
    const align = vp.height * ALIGN_POS
    const probe = vp.height * 0.4
    const base = prefixArr[cur] ?? 0
    let best = cur
    let bestDist = Number.POSITIVE_INFINITY
    for (let i = 0; i < lyricLinesRef.current.length; i++) {
      const rowY = (prefixArr[i] ?? 0) - base + align + scrollOffset
      const rowHeight = heightsRefLatest.current[i] ?? estimatedRef.current
      const dist = Math.abs(rowY + rowHeight / 2 - probe)
      if (dist < bestDist) {
        bestDist = dist
        best = i
      }
    }
    return best
  }, [])

  const panStateRef = useRef({ startScroll: 0, lastIndex: -1 })

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponderCapture: (evt, gesture) => {
          if (evt.nativeEvent.touches.length !== 1) return false
          return (
            Math.abs(gesture.dy) > 12 && Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.5
          )
        },
        onPanResponderTerminationRequest: () => true,
        onPanResponderGrant: () => {
          if (scrollTimerRef.current) {
            clearTimeout(scrollTimerRef.current)
            scrollTimerRef.current = null
          }
          panStateRef.current.startScroll = scroll.value
          panStateRef.current.lastIndex = -1
          setDragging(true)
        },
        onPanResponderMove: (_evt, gesture) => {
          const vp = viewportRef.current
          const prefixArr = prefixRef.current
          const lastIndex = Math.max(0, lyricLinesRef.current.length - 1)
          const total =
            (prefixArr[lastIndex] ?? 0) +
            (heightsRefLatest.current[lastIndex] ?? estimatedRef.current)
          const min = -Math.max(0, total - vp.height * 0.3)
          const max = Math.max(0, vp.height * 0.6)
          const next = Math.min(max, Math.max(min, panStateRef.current.startScroll + gesture.dy))
          scroll.value = next
          const handler = onDragChangeRef.current
          if (!handler) return
          const lineIndex = resolveDragLine(next)
          if (lineIndex !== panStateRef.current.lastIndex) {
            panStateRef.current.lastIndex = lineIndex
            handler(true, lineIndex)
          }
        },
        onPanResponderRelease: () => {
          const handler = onDragChangeRef.current
          if (handler) handler(false, panStateRef.current.lastIndex)
          panStateRef.current.lastIndex = -1
          if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current)
          scrollTimerRef.current = setTimeout(() => {
            scrollTimerRef.current = null
            scroll.value = withTiming(
              0,
              {
                duration: 640,
                easing: Easing.out(Easing.exp),
              },
              (finished) => {
                if (finished) runOnJS(setDragging)(false)
              }
            )
          }, 1200)
        },
        onPanResponderTerminate: () => {
          const handler = onDragChangeRef.current
          if (handler) handler(false, panStateRef.current.lastIndex)
          panStateRef.current.lastIndex = -1
          scroll.value = withTiming(0, {
            duration: 640,
            easing: Easing.out(Easing.exp),
          })
          setDragging(false)
        },
      }),
    [scroll, resolveDragLine]
  )

  const baseY = prefix[currentLine] ?? 0
  const waitBaseY = prefix[currentLine + 1] ?? baseY + estimatedHeight
  const ready = viewport.width > 0 && viewport.height > 0

  const renderRows = () => {
    const rowWidth = Math.max(0, viewport.width - LINE_PADDING_H * 2)
    const start = dragging ? 0 : Math.max(0, currentLine - WINDOW_ABOVE)
    const end = dragging
      ? lyricLines.length
      : Math.min(lyricLines.length, currentLine + WINDOW_BELOW + 1)
    const rows = []
    for (let index = start; index < end; index++) {
      const line = lyricLines[index]
      const d = index - currentLine
      const delay =
        d < -3
          ? 0
          : d > 7
            ? Math.pow(7 + 4, DELAY_POWER) * DELAY_UNIT
            : Math.pow(d + 4, DELAY_POWER) * DELAY_UNIT
      const duration =
        d < -3
          ? SPRING_DURATION_BASE
          : d > 7
            ? SPRING_DURATION_BASE + (8 + 4) * DURATION_STEP
            : SPRING_DURATION_BASE + (d + 4) * DURATION_STEP
      const targetY = waiting
        ? index <= currentLine
          ? Math.floor((prefix[index] ?? 0) - waitBaseY + alignY)
          : Math.floor((prefix[index] ?? 0) - waitBaseY + alignY + standHeight)
        : Math.floor((prefix[index] ?? 0) - baseY + alignY)
      rows.push(
        <QueLyricLine
          key={`${linesVersion}-${index}`}
          line={line}
          index={index}
          currentLine={currentLine}
          waiting={waiting}
          targetY={targetY}
          delay={delay}
          duration={duration}
          bounce={bounce}
          animate={d >= -4 && d <= 12}
          viewportHeight={viewport.height}
          maskBlur={maskBlur}
          width={rowWidth}
          fontSize={fontSize}
          fontSizeSp={fontSizeSp}
          lineHeight={lineHeight}
          lineSpacing={lineSpacing}
          textAlign={textAlign}
          fontWeight={fontWeight}
          fontFamily={fontFamily}
          shouldShowWordLyric={shouldShowWordLyric}
          word={wordLines[index] ?? null}
          nextWord={wordLines[index + 1] ?? null}
          nextLineTime={lyricLines[index + 1]?.time ?? 0}
          hasTranslation={hasTranslation}
          theme={theme}
          lyricColors={lyricColors}
          enablePress={enablePress}
          playbackRate={playbackRate}
          onPress={onPressLine}
          onLayoutHeight={handleLineHeight}
        />
      )
    }
    return (
      <Animated.View
        style={[StyleSheet.absoluteFill, scrollStyle]}
        pointerEvents="box-none"
      >
        {rows}
        <QueWaitDots
          visible={waiting && waitInfo != null}
          lightDuration={waitInfo?.lightDuration ?? 2500}
          playbackRate={playbackRate}
          lyricHeight={fontSize}
          alignY={alignY}
        />
      </Animated.View>
    )
  }

  const content = renderRows()

  return (
    <View
      style={styles.container}
      onLayout={handleLayout}
      {...panResponder.panHandlers}
    >
      {ready ? content : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  lineRow: {
    position: 'absolute',
    top: 0,
  },
  linePress: {
    width: '100%',
  },
  waitDots: {
    position: 'absolute',
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  fadeTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  fadeBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
})
