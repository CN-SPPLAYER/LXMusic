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
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native'
import Animated, {
  Easing,
  cancelAnimation,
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
const LINE_PADDING_H = 10
const WINDOW_ABOVE = 6
const WINDOW_BELOW = 14
const AUTO_RETURN_MS = 5000
const RETURN_DURATION_MS = 560
const RETURN_EASING = Easing.bezier(0.22, 1, 0.36, 1)
const DRAG_START_DISTANCE = 4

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
  playbackRate: number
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
    playbackRate,
    onLayoutHeight,
  }: QueLyricLineProps) => {
    const isCurrent = index === currentLine
    const flowActive = isCurrent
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
        if (nextOpacity === 1) opacityAnime.value = 1
        else {
          opacityAnime.value = withTiming(0, {
            duration: 320,
            easing: Easing.linear,
          })
        }
      }
    }, [isCurrent, waiting, scale, opacityAnime])

    const scaleStyle = useAnimatedStyle(() => ({
      transform: [{ scale: scale.value }],
    }))

    const rowStyle = useAnimatedStyle(() => {
      const fade = maskBlur
        ? Math.min(Math.max(y.value / (viewportHeight * FADE_TOP), 0), 1) *
          Math.min(Math.max((viewportHeight - y.value) / (viewportHeight * FADE_BOTTOM), 0), 1)
        : 1
      return {
        opacity: fade,
        transform: [{ translateY: y.value }],
      }
    })

    const isBlank = line.text.trim() === ''
    const wordMatchesText = useMemo(() => {
      if (!word || word.length === 0) return false
      const wordText = word.map((item) => item.text).join('')
      return wordText === line.text
    }, [word, line.text])
    const hasWord = shouldShowWordLyric && !!word && word.length > 0 && wordMatchesText
    const showFlow = hasWord && flowActive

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
          <Animated.View style={[scaleStyle, { transformOrigin: 'left bottom' }]}>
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
                opacityAnime={opacityAnime}
                playedColor={playedColor}
                unplayedColor={unplayedColor}
                textColor={textColor}
                playbackRate={playbackRate}
              />
            ) : isBlank ? (
              <View style={{ height: lineHeight }} />
            ) : (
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
        {body}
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
  textAlign: 'left' | 'center' | 'right'
  viewportWidth: number
}

const QueWaitDots = memo(
  ({
    visible,
    lightDuration,
    playbackRate,
    lyricHeight,
    alignY,
    textAlign,
    viewportWidth,
  }: QueWaitDotsProps) => {
    const opacity = useSharedValue(0)
    const scale = useSharedValue(0)
    const light = useSharedValue(0)

    useEffect(() => {
      if (visible) {
        opacity.value = 0
        scale.value = 0
        light.value = 0
        opacity.value = withDelay(
          100,
          withTiming(1, { duration: 460, easing: Easing.out(Easing.cubic) })
        )
        scale.value = withDelay(
          100,
          withTiming(1, { duration: 460, easing: Easing.out(Easing.cubic) })
        )
        light.value = withDelay(
          560,
          withTiming(3, {
            duration: Math.max(200, lightDuration / Math.max(0.1, playbackRate)),
            easing: Easing.linear,
          })
        )
      } else {
        opacity.value = withTiming(0, { duration: 320 })
        scale.value = withTiming(0, { duration: 320 })
      }
    }, [visible, lightDuration, playbackRate, opacity, scale, light])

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
        light.value,
        [0, 0.4],
        ['rgba(255,255,255,0.6)', 'rgba(255,255,255,1)']
      ),
    }))
    const dot1Style = useAnimatedStyle(() => ({
      backgroundColor: interpolateColor(
        light.value,
        [1, 1.4],
        ['rgba(255,255,255,0.6)', 'rgba(255,255,255,1)']
      ),
    }))
    const dot2Style = useAnimatedStyle(() => ({
      backgroundColor: interpolateColor(
        light.value,
        [2, 2.4],
        ['rgba(255,255,255,0.6)', 'rgba(255,255,255,1)']
      ),
    }))
    const dotBase = {
      width: dotSize,
      height: dotSize,
      borderRadius: dotSize / 2,
    }
    const dotsWidth = dotSize * 4
    const left =
      textAlign === 'right'
        ? Math.max(LINE_PADDING_H, viewportWidth - LINE_PADDING_H - dotsWidth)
        : textAlign === 'center'
          ? Math.max(LINE_PADDING_H, (viewportWidth - dotsWidth) / 2)
          : LINE_PADDING_H
    const transformOrigin =
      textAlign === 'center'
        ? 'center bottom'
        : textAlign === 'right'
          ? 'right bottom'
          : 'left bottom'

    return (
      <Animated.View
        pointerEvents="none"
        style={[
          styles.waitDots,
          {
            left,
            width: dotsWidth,
            height: dotSize,
            gap: dotSize * 0.5,
            transformOrigin,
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

  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const [layoutVersion, setLayoutVersion] = useState(0)
  const [linesVersion, setLinesVersion] = useState(0)
  const [waitingLine, setWaitingLine] = useState(-1)
  const [dragging, setDragging] = useState(false)
  const [dragCenter, setDragCenter] = useState<number | null>(null)
  const [returning, setReturning] = useState(false)

  const heightsRef = useRef<number[]>([])
  const scroll = useSharedValue(0)
  const rafRef = useRef<number | null>(null)
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dragCenterRef = useRef<number | null>(null)
  const returningRef = useRef(false)

  useEffect(() => {
    heightsRef.current = []
    scroll.value = 0
    setDragging(false)
    setDragCenter(null)
    setReturning(false)
    dragCenterRef.current = null
    returningRef.current = false
    setWaitingLine(-1)
    setLayoutVersion((v) => v + 1)
    setLinesVersion((v) => v + 1)
  }, [lyricLines, scroll])

  const currentLine =
    activeLine >= 0 && activeLine < lyricLines.length ? activeLine : 0
  const waiting = waitingLine === currentLine

  const lineSpacing = fontSize * 1.25
  const standHeight = fontSize * 2
  const hasTranslation = useMemo(
    () => lyricLines.some((line) => line.extendedLyrics.some((lrc) => lrc.trim() !== '')),
    [lyricLines]
  )
  const estimatedHeight =
    lineHeight + (hasTranslation ? lineHeight * 0.75 + 5 : 0) + lineSpacing

  const prefix = useMemo(() => {
    const arr = new Array<number>(lyricLines.length)
    let sum = 0
    for (let i = 0; i < lyricLines.length; i++) {
      arr[i] = sum
      sum += heightsRef.current[i] ?? estimatedHeight
    }
    return arr
  }, [lyricLines, estimatedHeight, layoutVersion])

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
      if (deferredLayoutTimerRef.current) clearTimeout(deferredLayoutTimerRef.current)
    }
  }, [])

  const scrollStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scroll.value }],
  }))

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout
    if (width <= 0 || height <= 0) return
    containerRef.current?.measureInWindow((_x, y) => {
      containerTopRef.current = y
    })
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

  const deferredLayoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleLineHeight = useCallback(
    (index: number, height: number) => {
      if (height <= 0) return
      const prev = heightsRef.current[index]
      if (prev == null) {
        heightsRef.current[index] = height
        if (deferredLayoutTimerRef.current == null) {
          deferredLayoutTimerRef.current = setTimeout(() => {
            deferredLayoutTimerRef.current = null
            scheduleLayoutUpdate()
          }, 450)
        }
        return
      }
      if (Math.abs(prev - height) <= 3) return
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
  const draggingRef = useRef(dragging)
  draggingRef.current = dragging
  const enablePressRef = useRef(enablePress)
  enablePressRef.current = enablePress
  const onPressLineRef = useRef(onPressLine)
  onPressLineRef.current = onPressLine
  const containerRef = useRef<View>(null)
  const containerTopRef = useRef(0)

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

  const resolveTapLine = useCallback(
    (localY: number) => {
      const vp = viewportRef.current
      const prefixArr = prefixRef.current
      const cur = currentLineRef.current
      const align = vp.height * ALIGN_POS
      const base = prefixArr[cur] ?? 0
      const offset = scroll.value
      for (let i = 0; i < lyricLinesRef.current.length; i++) {
        const rowY = (prefixArr[i] ?? 0) - base + align + offset
        const rowHeight = heightsRefLatest.current[i] ?? estimatedRef.current
        if (localY >= rowY && localY <= rowY + rowHeight) return i
      }
      return -1
    },
    [scroll]
  )

  const finishReturn = useCallback(() => {
    dragCenterRef.current = null
    returningRef.current = false
    setDragging(false)
    setReturning(false)
    setDragCenter(null)
  }, [])

  const startReturn = useCallback(() => {
    returningRef.current = true
    setReturning(true)
    scroll.value = withTiming(
      0,
      { duration: RETURN_DURATION_MS, easing: RETURN_EASING },
      (finished) => {
        if (finished) runOnJS(finishReturn)()
      }
    )
  }, [scroll, finishReturn])

  const runReturn = useCallback(() => {
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current)
      scrollTimerRef.current = null
    }
    startReturn()
  }, [startReturn])

  const scheduleReturn = useCallback(() => {
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current)
    scrollTimerRef.current = setTimeout(() => {
      scrollTimerRef.current = null
      startReturn()
    }, AUTO_RETURN_MS)
  }, [startReturn])

  const panStateRef = useRef({
    startScroll: 0,
    lastIndex: -1,
    moved: false,
    horizontal: false,
    dragStartDy: 0,
  })

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: (evt) => evt.nativeEvent.touches.length === 1,
        onMoveShouldSetPanResponderCapture: () => false,
        onShouldBlockNativeResponder: () => false,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          if (scrollTimerRef.current) {
            clearTimeout(scrollTimerRef.current)
            scrollTimerRef.current = null
          }
          if (returningRef.current) {
            cancelAnimation(scroll)
            scroll.value = 0
            returningRef.current = false
            dragCenterRef.current = null
            setReturning(false)
            setDragCenter(null)
            setDragging(false)
          }
          const ps = panStateRef.current
          ps.startScroll = scroll.value
          ps.lastIndex = -1
          ps.moved = false
          ps.horizontal = false
          ps.dragStartDy = 0
        },
        onPanResponderMove: (_evt, gesture) => {
          const ps = panStateRef.current
          if (ps.horizontal) return
          if (!ps.moved) {
            if (
              Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.2 &&
              Math.abs(gesture.dx) > DRAG_START_DISTANCE
            ) {
              ps.horizontal = true
              return
            }
            if (Math.abs(gesture.dy) < DRAG_START_DISTANCE) return
            ps.moved = true
            ps.dragStartDy = gesture.dy
            setDragging(true)
          }
          const vp = viewportRef.current
          const prefixArr = prefixRef.current
          const lastIndex = Math.max(0, lyricLinesRef.current.length - 1)
          const total =
            (prefixArr[lastIndex] ?? 0) +
            (heightsRefLatest.current[lastIndex] ?? estimatedRef.current)
          const min = -Math.max(0, total - vp.height * 0.3)
          const max = Math.max(0, vp.height * 0.6)
          const delta = gesture.dy - ps.dragStartDy
          const next = Math.min(max, Math.max(min, ps.startScroll + delta))
          scroll.value = next
          const lineIndex = resolveDragLine(next)
          const center = dragCenterRef.current
          if (center == null || Math.abs(lineIndex - center) >= 2) {
            dragCenterRef.current = lineIndex
            setDragCenter(lineIndex)
          }
          const handler = onDragChangeRef.current
          if (!handler) return
          if (lineIndex !== ps.lastIndex) {
            ps.lastIndex = lineIndex
            handler(true, lineIndex)
          }
        },
        onPanResponderRelease: (evt, gesture) => {
          const ps = panStateRef.current
          const handler = onDragChangeRef.current
          if (ps.horizontal) {
            ps.horizontal = false
            if (draggingRef.current || Math.abs(scroll.value) > 1) scheduleReturn()
            return
          }
          if (ps.moved) {
            if (handler) handler(false, ps.lastIndex)
            ps.lastIndex = -1
            ps.moved = false
            scheduleReturn()
            return
          }
          if (enablePressRef.current) {
            const localY = gesture.y0 - containerTopRef.current
            const lineIndex = resolveTapLine(localY)
            if (lineIndex >= 0) onPressLineRef.current(lineIndex)
          }
          if (draggingRef.current || Math.abs(scroll.value) > 1) scheduleReturn()
        },
        onPanResponderTerminate: () => {
          const handler = onDragChangeRef.current
          const ps = panStateRef.current
          if (ps.horizontal) {
            ps.horizontal = false
            if (draggingRef.current || Math.abs(scroll.value) > 1) scheduleReturn()
            return
          }
          if (handler) handler(false, ps.lastIndex)
          ps.lastIndex = -1
          ps.moved = false
          if (draggingRef.current || Math.abs(scroll.value) > 1) runReturn()
        },
      }),
    [scroll, resolveDragLine, resolveTapLine, scheduleReturn, runReturn]
  )

  const baseY = prefix[currentLine] ?? 0
  const waitBaseY = prefix[currentLine + 1] ?? baseY + estimatedHeight
  const ready = viewport.width > 0 && viewport.height > 0

  const renderRows = () => {
    const rowWidth = Math.max(0, viewport.width - LINE_PADDING_H * 2)
    const baseStart = Math.max(0, currentLine - WINDOW_ABOVE)
    const baseEnd = Math.min(lyricLines.length, currentLine + WINDOW_BELOW + 1)
    const indexSet = new Set<number>()
    if (dragging && dragCenter != null && returning) {
      const dragStart = Math.max(0, dragCenter - 8)
      const dragEnd = Math.min(lyricLines.length, dragCenter + 11)
      const start = Math.min(baseStart, dragStart)
      const end = Math.max(baseEnd, dragEnd)
      for (let index = start; index < end; index++) indexSet.add(index)
    } else {
      for (let index = baseStart; index < baseEnd; index++) indexSet.add(index)
      if (dragging && dragCenter != null) {
        const dragStart = Math.max(0, dragCenter - 8)
        const dragEnd = Math.min(lyricLines.length, dragCenter + 11)
        for (let index = dragStart; index < dragEnd; index++) indexSet.add(index)
      }
    }
    const indices = [...indexSet].sort((a, b) => a - b)
    const rows = []
    for (const index of indices) {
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
          playbackRate={playbackRate}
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
          textAlign={textAlign}
          viewportWidth={viewport.width}
        />
      </Animated.View>
    )
  }

  const content = renderRows()

  return (
    <View
      ref={containerRef}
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
