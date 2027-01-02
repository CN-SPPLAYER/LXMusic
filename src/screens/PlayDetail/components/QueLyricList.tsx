import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  interpolateColor,
  useSharedValue,
  Easing,
  runOnUI,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  runOnJS,
  cancelAnimation,
  withTiming,
  withDelay,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated'
import MaskedView from '@react-native-masked-view/masked-view'
import LinearGradient from 'react-native-linear-gradient'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import { useLyricFontFamily } from '@/core/lyricFont'
import type { Line, Word, WordLines } from '@/plugins/lyric'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import useLyricColors, { type LyricColors } from '@/utils/hooks/useLyricColors'
import CreditAvatars from './CreditAvatars'
import Text from '@/components/common/Text'
import { lyricScrollOffset, lyricSpring, queSpringConfig, lyricReadOpacity, lyricRenderWindow } from '@/core/player/lyricTimeline'
import { buildSyncedWords } from './syncedWordLyric'
import LyricWord from './LyricWord'
import QueWordLine from './QueWordLine'
import InterludeDots, { isBreathingInterlude } from './InterludeDots'
import PlayLine, { type PlayLineType } from './PlayLine'

const ALIGN_POS = 0.42
const RETURN_DELAY_MS = 5000
const ROW_PADDING_H = 24
const IDLE_ALPHA = 0.26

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
  active?: boolean
  isSmallWindow?: boolean
  rowPaddingH?: number
  rowPaddingV?: number
  enablePlayLine?: boolean
  onPlayLine?: (time: number) => void
}

interface RowMotion {
  index: number
  destination: number
  strength: number
}

interface QueLyricLineProps {
  motion: SharedValue<RowMotion | null>
  scrollY: SharedValue<number>
  line: Line
  index: number
  isCurrent: boolean
  active: boolean
  width: number
  rowPaddingH: number
  rowPaddingV: number
  fontSize: number
  fontSizeSp: number
  lineHeight: number
  textAlign: 'left' | 'center' | 'right'
  fontWeight: '700' | '400'
  fontFamily: string
  shouldShowWordLyric: boolean
  word: Word[] | null
  nextLineTime: number
  theme: ReturnType<typeof useTheme>
  lyricColors: LyricColors | null
  enablePress: boolean
  onPress: (index: number) => void
  onLayoutHeight: (index: number, height: number) => void
}

const QueLyricLine = memo(
  ({
    motion,
    scrollY,
    line,
    index,
    isCurrent,
    active,
    width,
    rowPaddingH,
    rowPaddingV,
    fontSize,
    fontSizeSp,
    lineHeight,
    textAlign,
    fontWeight,
    fontFamily,
    shouldShowWordLyric,
    word,
    nextLineTime,
    theme,
    lyricColors,
    enablePress,
    onPress,
    onLayoutHeight,
  }: QueLyricLineProps) => {
    const [highlighted, setHighlighted] = useState<Line | null>(isCurrent ? line : null)
    const leaving = !isCurrent && highlighted === line
    const emphasis = useSharedValue(isCurrent ? 1 : 0)
    const scale = useSharedValue(isCurrent ? 1.02 : 1)
    const lineOpacity = useSharedValue(IDLE_ALPHA)
    const enteredRef = useRef(false)

    useLayoutEffect(() => {
      const first = !enteredRef.current
      enteredRef.current = true
      if (isCurrent) {
        lineOpacity.value = first
          ? withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) })
          : 1
        scale.value = withTiming(1.02, {
          duration: 640,
          easing: Easing.inOut(Easing.cubic),
        })
        setHighlighted(line)
        emphasis.value = 1
      } else if (leaving) {
        lineOpacity.value = withTiming(IDLE_ALPHA, {
          duration: 320,
          easing: Easing.out(Easing.cubic),
        })
        scale.value = withTiming(1, {
          duration: 640,
          easing: Easing.inOut(Easing.cubic),
        })
        emphasis.value = withTiming(0, { duration: 320 })
        const timer = setTimeout(() => setHighlighted(null), 330)
        return () => clearTimeout(timer)
      } else {
        lineOpacity.value = IDLE_ALPHA
        scale.value = 1
        emphasis.value = 0
      }
    }, [isCurrent, leaving, line, scale, emphasis, lineOpacity])

    const rowY = useSharedValue(0)
    const springActive = useSharedValue(false)
    useAnimatedReaction(() => motion.value, (step, previous) => {
      const distance = step ? index - step.index : 0
      if (!step || distance < -3 || distance > 7) {
        cancelAnimation(rowY)
        springActive.value = false
        return
      }
      const config = lyricSpring(distance, step.strength)
      const delay = distance === 0 ? 0 : config.delay
      const duration = distance === 0 ? 360 : config.duration
      if (!previous || !springActive.value) rowY.value = scrollY.value
      springActive.value = true
      const spring = withSpring(step.destination, queSpringConfig(duration, step.destination - rowY.value, config.dampingRatio))
      rowY.value = delay ? withDelay(delay, spring) : spring
    }, [index, motion, rowY, scrollY, springActive])
    const scaleStyle = useAnimatedStyle(() => ({
      opacity: lineOpacity.value,
      transform: [{ translateY: springActive.value ? scrollY.value - rowY.value : 0 }, { scale: scale.value }],
    }))
    const clock = getCurrentPositionMsShared()

    const transformOrigin =
      textAlign === 'center'
        ? 'center center'
        : textAlign === 'right'
          ? 'right center'
          : 'left center'

    const playedColor = lyricColors?.active || '#ef6976'
    const unplayedColor = lyricColors?.wordUnplayed ?? theme['c-450']

    const translationTexts = useMemo(
      () => line.extendedLyrics.filter((lrc) => lrc.trim() !== ''),
      [line.extendedLyrics]
    )
    const isBlank = line.text.trim() === '' && line.extendedLyrics.every((lrc) => lrc.trim() === '')
    const contentWidth = width - rowPaddingH * 2
    const showWordLine = shouldShowWordLyric && contentWidth > 0 && !!word?.length && !isBlank
    const translations = useMemo(
      () => translationTexts.map((text) => ({
        text,
        words: showWordLine && (isCurrent || leaving) ? buildSyncedWords(text, word) : null,
      })),
      [translationTexts, showWordLine, isCurrent, leaving, word]
    )
    const last = word?.[word.length - 1]
    const total = last ? Math.max(1, Math.min(last.startTime + last.time, nextLineTime - line.time)) : undefined
    const gapStart = word?.length
      ? line.time + word.reduce((end, part) => Math.max(end, part.startTime + part.time), 0)
      : -1
    const interludeStart = isBreathingInterlude(gapStart, nextLineTime) ? gapStart : 0
    const fadeStart = interludeStart > 0 ? gapStart : Infinity
    const readOpacity = useDerivedValue(
      () => (isCurrent ? 1 : emphasis.value) * lyricReadOpacity(clock.value, fadeStart),
      [isCurrent, fadeStart, emphasis, clock]
    )
    const activeTranslation = lyricColors?.activeTranslation ?? playedColor
    const inactiveTranslation = lyricColors?.inactiveTranslation ?? unplayedColor
    const textStyle = { fontWeight, fontFamily, textAlign, includeFontPadding: false, textShadowRadius: 0, textShadowColor: 'transparent' }

    const plainColor = useAnimatedStyle(() => ({
      color: interpolateColor(readOpacity.value, [0, 1], [unplayedColor, playedColor]),
      opacity: 1,
    }))
    const translationColor = useAnimatedStyle(() => ({
      color: interpolateColor(readOpacity.value, [0, 1], [inactiveTranslation, activeTranslation]),
      opacity: 1,
    }))
    const timed = (isCurrent || leaving) && active
    const handleLayout = useCallback(
      (event: LayoutChangeEvent) => {
        onLayoutHeight(index, event.nativeEvent.layout.height)
      },
      [onLayoutHeight, index]
    )

    const handlePress = useCallback(() => {
      onPress(index)
    }, [onPress, index])

    const content = (
      <View
        style={[styles.lineContent, { paddingHorizontal: rowPaddingH }]}
      >
        <Animated.View style={[scaleStyle, { transformOrigin }]}>
          <CreditAvatars text={line.text} align={textAlign} size={fontSize} fontFamily={fontFamily} fontWeight={fontWeight}
            color={isCurrent ? playedColor : unplayedColor} lineHeight={lineHeight}>
          {isBlank ? (
            isBreathingInterlude(line.time, nextLineTime) ? (
              <InterludeDots
                startTimeMs={line.time}
                endTimeMs={nextLineTime}
                playedColor={playedColor}
                unplayedColor={unplayedColor}
                fontSize={fontSize}
                lineHeight={lineHeight}
                align={textAlign}
                offsetY={rowPaddingV * 0.4}
              />
            ) : <View style={{ height: lineHeight * 0.6 }} />
          ) : (
            timed && showWordLine && word ? (
              <QueWordLine
                keepPlayed
                readOpacity={readOpacity}
                words={word}
                fallback={
                  <LyricWord
                    text={line.text}
                    words={word}
                    lineTime={line.time}
                    total={total}
                    size={fontSizeSp}
                    lineHeight={lineHeight}
                    textAlign={textAlign}
                    fontWeight={fontWeight}
                    isActive={isCurrent}
                    interludeStart={interludeStart}
                    playedColor={playedColor}
                    unplayedColor={unplayedColor}
                  />
                }
                lineTime={line.time}
                nextLineTime={nextLineTime}
                width={contentWidth}
                fontSize={fontSize}
                lineHeight={lineHeight}
                textAlign={textAlign}
                fontWeight={fontWeight}
                playedColor={playedColor}
                unplayedColor={unplayedColor}
              />
            ) : timed ? (
              <Animated.Text style={[textStyle, { fontSize, lineHeight }, plainColor]}>{line.text}</Animated.Text>
            ) : (
              <Text style={{ ...textStyle, fontSize, lineHeight, opacity: 1 }} color={unplayedColor} size={fontSizeSp}>
                {line.text}
              </Text>
            )
          )}
          </CreditAvatars>
          {translations.map(({ text, words }, i) => (
            <View key={i} style={{ paddingTop: 4, overflow: 'hidden' }}>
              {timed && words ? (
                <LyricWord
                  text={text}
                  words={words}
                  lineTime={line.time}
                  total={total}
                  unplayedColor={inactiveTranslation}
                  playedColor={activeTranslation}
                  isActive={isCurrent || leaving}
                  playedActive={isCurrent}
                  interludeStart={interludeStart}
                  size={fontSizeSp / 1.25}
                  lineHeight={lineHeight * 0.85}
                  textAlign={textAlign}
                  fontWeight={fontWeight}
                  numberOfLines={1}
                />
              ) : timed ? (
                <Animated.Text style={[textStyle, { fontSize: fontSize / 1.25, lineHeight: lineHeight * 0.85 }, translationColor]} numberOfLines={1} ellipsizeMode="clip">
                  {text}
                </Animated.Text>
              ) : (
                <Text style={{ ...textStyle, fontSize: fontSize / 1.25, lineHeight: lineHeight * 0.85, opacity: 1 }} color={inactiveTranslation} size={fontSizeSp / 1.25} numberOfLines={1} ellipsizeMode="clip">
                  {text}
                </Text>
              )}
            </View>
          ))}
          {!isBlank && isBreathingInterlude(gapStart, nextLineTime) ? (
            <InterludeDots startTimeMs={gapStart} endTimeMs={nextLineTime} playedColor={playedColor}
              unplayedColor={unplayedColor} fontSize={fontSize} lineHeight={lineHeight} offsetY={rowPaddingV * 0.4} />
          ) : null}
        </Animated.View>
      </View>
    )

    return (
      <View style={{ paddingVertical: rowPaddingV }} onLayout={handleLayout}>
        {enablePress ? (
          <Pressable onPress={handlePress} style={{ width: '100%' }}>
            {content}
          </Pressable>
        ) : (
          content
        )}
      </View>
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
  active = true,
  isSmallWindow = false,
  rowPaddingH = ROW_PADDING_H,
  rowPaddingV,
  enablePlayLine = false,
  onPlayLine,
}: QueLyricListProps) {
  const theme = useTheme()
  const lyricColors = useLyricColors()
  const fontFamily = useLyricFontFamily()
  const maskBlur = useSettingValue('player.queLyricMaskBlur')
  const springSetting = useSettingValue('player.queSpringValue')
  const springValue = typeof springSetting === 'number' ? springSetting : 2
  const resolvedRowPaddingV = rowPaddingV ?? fontSize * 0.625

  const listRef = useAnimatedRef<Animated.ScrollView>()
  const playLineRef = useRef<PlayLineType>(null)
  const scrollY = useSharedValue(0)
  const actualScrollY = useSharedValue(0)
  const motion = useSharedValue<RowMotion | null>(null)
  const following = useSharedValue(false)
  const measuredTarget = useSharedValue(0)
  const moving = useSharedValue(false)
  const [scrollAnchor, setScrollAnchor] = useState<number | null>(null)
  const contentHeight = useSharedValue(0)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const viewportHeight = viewport.height
  const handleContentSize = useCallback((_width: number, height: number) => {
    if (Number.isFinite(height)) contentHeight.value = height
  }, [contentHeight])
  const strengthRef = useRef(springValue)
  strengthRef.current = springValue
  useAnimatedReaction(
    () => {
      if (!following.value) return null
      const y = moving.value ? scrollY.value : measuredTarget.value
      return Number.isFinite(y) ? Math.max(0, Math.min(contentHeight.value - viewportHeight, y)) : 0
    },
    (y, previous) => {
      if (y != null && y !== previous) scrollTo(listRef, 0, Math.max(0, y), false)
    }
  )
  const [layoutVersion, setLayoutVersion] = useState(0)
  const heights = useMemo<number[]>(() => [], [lyricLines, fontFamily, fontWeight, fontSize, lineHeight, viewport.width])
  const isPauseScrollRef = useRef(false)
  const returnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastDragLineRef = useRef(-1)
  const needJumpRef = useRef(true)

  const currentLineRef = useRef(activeLine)
  currentLineRef.current = activeLine
  const lyricLinesRef = useRef(lyricLines)
  lyricLinesRef.current = lyricLines
  const viewportRef = useRef(viewport)
  viewportRef.current = viewport
  const onDragChangeRef = useRef(onDragChange)
  onDragChangeRef.current = onDragChange

  const estimatedHeight = lineHeight + resolvedRowPaddingV * 2
  const estimateFor = useCallback(
    (index: number) => {
      const line = lyricLines[index]
      if (!line) return estimatedHeight
      const transCount = line.extendedLyrics.filter((text) => text.trim() !== '').length
      const width = Math.max(fontSize, viewport.width - rowPaddingH * 2)
      const units = line.text.replace(/[\x20-\x7e]{2}/g, 'x').length
      const rows = Math.max(1, Math.ceil(units * fontSize / width))
      return lineHeight * rows + transCount * (lineHeight * 0.85 + 4) + resolvedRowPaddingV * 2
    },
    [lyricLines, estimatedHeight, lineHeight, resolvedRowPaddingV, rowPaddingH, viewport.width, fontSize]
  )

  const headerHeight = Math.max(0, viewport.height * ALIGN_POS)

  const offsets = useMemo(() => {
    const arr: number[] = []
    let sum = headerHeight
    for (let i = 0; i < lyricLines.length; i++) {
      arr.push(sum)
      sum += heights[i] ?? estimateFor(i)
    }
    return arr
  }, [lyricLines, heights, layoutVersion, estimateFor, headerHeight])
  const offsetsRef = useRef(offsets)
  offsetsRef.current = offsets

  const handleScrollToActive = useCallback(
    (index: number, animated = true) => {
      if (!listRef.current || index < 0 || index >= lyricLinesRef.current.length) return
      const target = lyricScrollOffset(offsetsRef.current, index)
      runOnUI((rowIndex: number, destination: number, animate: boolean, strength: number) => {
        'worklet'
        const start = actualScrollY.value
        const requested = destination
        destination = Math.max(0, Math.min(destination, contentHeight.value - viewportHeight))
        const wasMoving = moving.value
        moving.value = animate && Math.abs(destination - start) >= 1
        motion.value = following.value && moving.value && Math.abs(destination - start) <= viewportHeight * 0.6
          ? { index: rowIndex, destination, strength }
          : null
        measuredTarget.value = requested
        following.value = true
        if (!moving.value) {
          scrollY.value = destination
          scrollTo(listRef, 0, Math.max(0, Math.min(destination, contentHeight.value - viewportHeight)), false)
          return
        }
        if (!wasMoving) scrollY.value = start
        const duration = 360
        const dampingRatio = 1 - 0.5 * (0.2 + strength * 0.05)
        scrollY.value = withSpring(destination, queSpringConfig(duration, destination - start, dampingRatio), (finished) => {
          if (finished) moving.value = false
        })
      })(index, target, animated, strengthRef.current)
    },
    [listRef, motion, scrollY, actualScrollY, moving, measuredTarget, following, contentHeight, viewportHeight]
  )

  const clearReturnTimer = useCallback(() => {
    if (returnTimerRef.current) {
      clearTimeout(returnTimerRef.current)
      returnTimerRef.current = null
    }
  }, [])

  const scheduleReturn = useCallback(() => {
    clearReturnTimer()
    returnTimerRef.current = setTimeout(() => {
      returnTimerRef.current = null
      isPauseScrollRef.current = false
      setScrollAnchor(null)
      const anchor = lastDragLineRef.current
      lastDragLineRef.current = -1
      needJumpRef.current = false
      playLineRef.current?.setVisible(false)
      handleScrollToActive(currentLineRef.current, anchor < 0 || Math.abs(anchor - currentLineRef.current) <= 8)
      onDragChangeRef.current?.(false, currentLineRef.current)
    }, RETURN_DELAY_MS)
  }, [clearReturnTimer, handleScrollToActive])

  useLayoutEffect(() => {
    isPauseScrollRef.current = false
    setScrollAnchor(null)
    lastDragLineRef.current = -1
    clearReturnTimer()
    return clearReturnTimer
  }, [lyricLines, clearReturnTimer])

  useLayoutEffect(() => {
    needJumpRef.current = true
    return () => {
      following.value = false
      motion.value = null
      cancelAnimation(scrollY)
      moving.value = false
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
      retryTimerRef.current = null
    }
  }, [heights, viewport.height, maskBlur, following, motion, scrollY, moving])

  useEffect(() => {
    if (!active || isPauseScrollRef.current || !viewport.height) return
    if (activeLine >= lyricLines.length) return
    const animated = !needJumpRef.current
    needJumpRef.current = false
    handleScrollToActive(activeLine, animated)
  }, [active, activeLine, lyricLines, heights, maskBlur, handleScrollToActive, viewport.height])

  useEffect(() => {
    const index = currentLineRef.current
    if (!active || isPauseScrollRef.current || needJumpRef.current || index >= offsets.length) return
    const target = lyricScrollOffset(offsets, index)
    if (Math.abs(measuredTarget.value - target) >= 2) handleScrollToActive(index, true)
  }, [active, offsets, measuredTarget, handleScrollToActive])

  useEffect(() => {
    if (!enablePlayLine) return
    playLineRef.current?.updateLyricLines(lyricLines)
    playLineRef.current?.updateLayoutInfo({
      spaceHeight: offsets[0] ?? headerHeight,
      lineHeights: lyricLines.map((_, i) => heights[i] ?? estimateFor(i)),
    })
  }, [enablePlayLine, lyricLines, offsets, heights, estimateFor, headerHeight])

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
    if (retryTimerRef.current) return
    retryTimerRef.current = setTimeout(() => {
      retryTimerRef.current = null
      setLayoutVersion((v) => v + 1)
    }, 120)
  }, [])

  const handleLineHeight = useCallback(
    (index: number, height: number) => {
      if (!Number.isFinite(height) || height < 0) return
      const prev = heights[index]
      if (prev != null && Math.abs(prev - height) < 2) return
      heights[index] = height
      scheduleLayoutUpdate()
    },
    [heights, scheduleLayoutUpdate]
  )

  const handleScrollBeginDrag = useCallback(() => {
    lastDragLineRef.current = -1
    isPauseScrollRef.current = true
    following.value = false
    motion.value = null
    cancelAnimation(scrollY)
    scrollY.value = actualScrollY.value
    moving.value = false
    playLineRef.current?.setVisible(true)
    clearReturnTimer()
  }, [clearReturnTimer, following, motion, scrollY, actualScrollY, moving])

  const handleScrollEndDrag = useCallback(() => {
    if (isPauseScrollRef.current) scheduleReturn()
  }, [scheduleReturn])

  const handleScroll = useCallback(
    (offsetY: number) => {
      const handler = onDragChangeRef.current
      if (!isPauseScrollRef.current) return
      const vp = viewportRef.current
      playLineRef.current?.updateScrollInfo({
        contentOffset: { y: offsetY },
        layoutMeasurement: { height: vp.height },
      } as NativeSyntheticEvent<NativeScrollEvent>['nativeEvent'])
      const y = offsetY + vp.height * ALIGN_POS
      const arr = offsetsRef.current
      let best = 0
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] <= y) best = i
        else break
      }
      if (best !== lastDragLineRef.current) {
        lastDragLineRef.current = best
        setScrollAnchor(Math.floor(best / 8) * 8)
        handler?.(true, best)
      }
    },
    []
  )

  const handleLinePress = useCallback(
    (index: number) => {
      handleScrollToActive(index, true)
      onPressLine(index)
    },
    [handleScrollToActive, onPressLine]
  )

  const handlePlayLine = useCallback(
    (time: number) => {
      onPlayLine?.(time)
    },
    [onPlayLine]
  )

  const renderItem = useCallback(
    ({ item, index }: { item: Line; index: number }) => (
      <QueLyricLine
        motion={motion}
        scrollY={actualScrollY}
        line={item}
        index={index}
        isCurrent={index === activeLine}
        active={active}
        width={viewport.width}
        rowPaddingH={rowPaddingH}
        rowPaddingV={resolvedRowPaddingV}
        fontSize={fontSize}
        fontSizeSp={fontSizeSp}
        lineHeight={lineHeight}
        textAlign={textAlign}
        fontWeight={fontWeight}
        fontFamily={fontFamily}
        shouldShowWordLyric={shouldShowWordLyric}
        word={wordLines[index] ?? null}
        nextLineTime={lyricLines[index + 1]?.time ?? Infinity}
        theme={theme}
        lyricColors={lyricColors}
        enablePress={enablePress}
        onPress={handleLinePress}
        onLayoutHeight={handleLineHeight}
      />
    ),
    [
      activeLine,
      active,
      motion,
      actualScrollY,
      viewport.width,
      rowPaddingH,
      resolvedRowPaddingV,
      fontSize,
      fontSizeSp,
      lineHeight,
      textAlign,
      fontWeight,
      fontFamily,
      shouldShowWordLyric,
      wordLines,
      lyricLines,
      theme,
      lyricColors,
      enablePress,
      handleLinePress,
      handleLineHeight,
    ]
  )

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: event => {
      actualScrollY.value = event.contentOffset.y
      if (!following.value) runOnJS(handleScroll)(event.contentOffset.y)
    },
    onBeginDrag: () => {
      following.value = false
      motion.value = null
      cancelAnimation(scrollY)
      moving.value = false
      runOnJS(handleScrollBeginDrag)()
    },
  })

  const [first, end] = lyricRenderWindow(lyricLines.length, scrollAnchor ?? activeLine, viewportHeight, estimatedHeight)
  const bottom = offsets.length ? offsets[offsets.length - 1] + (heights[offsets.length - 1] ?? estimateFor(offsets.length - 1)) : headerHeight
  const footerHeight = Math.max(viewport.height * 0.5, viewport.height * (1 - ALIGN_POS)) + (isSmallWindow ? 160 : 0)
  const headerComponent = <View style={{ height: offsets[first] ?? headerHeight }} />
  const footerComponent = <View style={{ height: footerHeight + bottom - (offsets[end] ?? bottom) }} />

  const listNode = (
    <Animated.ScrollView
      ref={listRef}
      onContentSizeChange={handleContentSize}
      onScrollEndDrag={handleScrollEndDrag}
      onMomentumScrollBegin={clearReturnTimer}
      onMomentumScrollEnd={handleScrollEndDrag}
      onTouchStart={clearReturnTimer}
      onTouchEnd={handleScrollEndDrag}
      onTouchCancel={handleScrollEndDrag}
      onScroll={scrollHandler}
      scrollEventThrottle={16}
      removeClippedSubviews={false}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {headerComponent}
      {lyricLines.slice(first, end).map((item, offset) => <View key={`${item.time}:${first + offset}`} collapsable={false}>{renderItem({ item, index: first + offset })}</View>)}
      {footerComponent}
    </Animated.ScrollView>
  )

  const content = viewport.height > 0 && viewport.width > 0 ? (
    maskBlur ? (
      <MaskedView
        style={StyleSheet.absoluteFill}
        maskElement={
          <LinearGradient
            style={StyleSheet.absoluteFill}
            colors={[
              'rgba(0,0,0,0)',
              'rgba(0,0,0,1)',
              'rgba(0,0,0,1)',
              'rgba(0,0,0,0)',
            ]}
            locations={[0, 0.16, 0.82, 1]}
          />
        }
      >
        {listNode}
      </MaskedView>
    ) : (
      listNode
    )
  ) : null

  return (
    <View style={styles.container} onLayout={handleLayout}>
      {enablePlayLine ? (
        <>
          {content}
          <PlayLine ref={playLineRef} onPlayLine={handlePlayLine} />
        </>
      ) : content}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  lineContent: {
    width: '100%',
  },
})
