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
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  runOnJS,
  runOnUI,
  cancelAnimation,
  withTiming,
  withDelay,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated'
import MaskedView from '@react-native-masked-view/masked-view'
import LinearGradient from 'react-native-linear-gradient'
import { useLyricFontFamily } from '@/core/lyricFont'
import type { Line, Word, WordLines } from '@/plugins/lyric'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import useLyricColors, { type LyricColors } from '@/utils/hooks/useLyricColors'
import CreditAvatars, { creditNames } from './CreditAvatars'
import { lyricScrollOffset, lyricSpring, queSpringConfig, lyricReadOpacity, lyricRenderWindow } from '@/core/player/lyricTimeline'
import { buildSyncedWords } from './syncedWordLyric'
import LyricWord from './LyricWord'
import QueWordLine from './QueWordLine'
import InterludeDots, { isBreathingInterlude, wordInterludeStart } from './InterludeDots'
import PlayLine, { type PlayLineType } from './PlayLine'
import { useActiveLyricLine } from './useActiveLyricLine'

const ALIGN_POS = 0.42
const RETURN_DELAY_MS = 5000
const ROW_PADDING_H = 24
const IDLE_ALPHA = 0.26
const PREPARED_LINES = 2
const SCROLL_DURATION = 460
const LEAVE_DURATION = 320

interface QueLyricListProps {
  lyricLines: Line[]
  wordLines: WordLines
  offsetMs?: number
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
  start: number
  destination: number
  correction: number
  strength: number
}

interface QueLyricLineProps {
  motion: SharedValue<RowMotion | null>
  scrollY: SharedValue<number>
  line: Line
  index: number
  currentLine: Readonly<SharedValue<number>>
  clock: Readonly<SharedValue<number>>
  timed: boolean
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
    currentLine,
    clock,
    timed,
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
    const scale = useSharedValue(1)
    const lineOpacity = useSharedValue(IDLE_ALPHA)
    const leaving = useSharedValue(false)
    const isCurrent = useDerivedValue(() => currentLine.value === index, [currentLine, index])
    useAnimatedReaction(() => isCurrent.value, (current, previous) => {
      if (current === previous || (!current && previous == null)) return
      leaving.value = !current
      lineOpacity.value = current ? 1 : withTiming(IDLE_ALPHA, { duration: LEAVE_DURATION }, (finished) => {
        if (finished) leaving.value = false
      })
      scale.value = withTiming(current ? 1.02 : 1, { duration: SCROLL_DURATION, easing: Easing.out(Easing.cubic) })
    }, [isCurrent, lineOpacity, leaving, scale])

    const rowY = useSharedValue(0)
    const springActive = useSharedValue(false)
    useAnimatedReaction(() => motion.value, (step) => {
      const distance = step ? index - step.index : 0
      const delayed = distance > 1 && distance <= 7
      if (!step || (!delayed && !springActive.value)) {
        cancelAnimation(rowY)
        springActive.value = false
        return
      }
      const config = lyricSpring(delayed ? distance : 0, step.strength)
      if (!springActive.value) rowY.value = step.start
      else if (step.correction) rowY.value += step.correction
      springActive.value = true
      const duration = delayed ? config.duration : SCROLL_DURATION
      const spring = withSpring(step.destination, queSpringConfig(duration, step.destination - rowY.value, config.dampingRatio))
      rowY.value = delayed ? withDelay(Math.min(100, config.delay * 0.3), spring) : spring
    }, [index, motion, rowY, springActive])
    const scaleStyle = useAnimatedStyle(() => ({
      opacity: lineOpacity.value,
      transform: [{ translateY: springActive.value ? scrollY.value - rowY.value : 0 }, { scale: scale.value }],
    }), [lineOpacity, springActive, scrollY, rowY, scale])
    const transformOrigin = textAlign + ' center'

    const playedColor = lyricColors?.active || '#ef6976'
    const unplayedColor = lyricColors?.wordUnplayed ?? theme['c-450']

    const translationTexts = useMemo(
      () => line.extendedLyrics.filter((lrc) => lrc.trim() !== ''),
      [line.extendedLyrics]
    )
    const isBlank = line.text.trim() === '' && line.extendedLyrics.every((lrc) => lrc.trim() === '')
    const isCredit = useMemo(() => creditNames(line.text).length > 0, [line.text])
    const contentWidth = Math.max(0, width - rowPaddingH * 2)
    const showWordLine = shouldShowWordLyric && contentWidth > 0 && !!word?.length && !isBlank
    const translations = useMemo(
      () => translationTexts.map((text) => ({
        text,
        words: showWordLine && timed ? buildSyncedWords(text, word) : null,
      })),
      [translationTexts, showWordLine, timed, word]
    )
    const last = word?.[word.length - 1]
    const total = last ? Math.max(1, Math.min(last.startTime + last.time, nextLineTime - line.time)) : undefined
    const interludeStart = useMemo(
      () => wordInterludeStart(line.time, nextLineTime, word),
      [line.time, nextLineTime, word]
    )
    const fadeStart = interludeStart ?? (isCredit ? nextLineTime : Infinity)
    const hasReadColor = !isCredit || !shouldShowWordLyric || showWordLine
    const readOpacity = useDerivedValue(
      () => hasReadColor && currentLine.value >= index && (isCurrent.value || leaving.value)
        ? lyricReadOpacity(clock.value, fadeStart) : 0,
      [hasReadColor, currentLine, index, isCurrent, leaving, fadeStart, clock]
    )
    const sungPosition = useDerivedValue(() => {
      if (currentLine.value < index) return line.time - 1
      return Math.min(clock.value, nextLineTime - 0.001)
    }, [clock, currentLine, index, line.time, nextLineTime])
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
          <CreditAvatars text={line.text} align={textAlign} size={fontSize} width={contentWidth}>
            {(textWidth) => isBlank ? (
              isBreathingInterlude(line.time, nextLineTime) ? (
                <InterludeDots
                  startTimeMs={line.time}
                  endTimeMs={nextLineTime}
                  playedColor={playedColor}
                  unplayedColor={unplayedColor}
                  fontSize={fontSizeSp}
                  lineHeight={lineHeight}
                  align={textAlign}
                  positionMs={clock}
                  offsetY={rowPaddingV * 0.4}
                />
              ) : <View style={{ height: lineHeight * 0.6 }} />
            ) : (
              showWordLine && word ? (
                <QueWordLine
                  keepPlayed
                  animated={timed}
                  readOpacity={readOpacity}
                  positionMs={sungPosition}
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
                      isActive={timed}
                      readOpacity={readOpacity}
                      positionMs={sungPosition}
                      playedColor={playedColor}
                      unplayedColor={unplayedColor}
                    />
                  }
                  lineTime={line.time}
                  nextLineTime={nextLineTime}
                  width={textWidth}
                  compact={isCredit}
                  fontSize={fontSize}
                  lineHeight={lineHeight}
                  textAlign={textAlign}
                  fontWeight={fontWeight}
                  playedColor={playedColor}
                  unplayedColor={unplayedColor}
                />
              ) : (
                <Animated.Text style={[textStyle, { fontSize, lineHeight }, plainColor]}>
                  {line.text}
                </Animated.Text>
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
                  isActive
                  readOpacity={readOpacity}
                  positionMs={sungPosition}
                  size={fontSizeSp / 1.25}
                  lineHeight={lineHeight * 0.85}
                  textAlign={textAlign}
                  fontWeight={fontWeight}
                  numberOfLines={1}
                />
              ) : (
                <Animated.Text style={[textStyle, { fontSize: fontSize / 1.25, lineHeight: lineHeight * 0.85 }, translationColor]} numberOfLines={1} ellipsizeMode="clip">
                  {text}
                </Animated.Text>
              )}
            </View>
          ))}
          {!isBlank && interludeStart != null ? (
            <InterludeDots startTimeMs={interludeStart} endTimeMs={nextLineTime} playedColor={playedColor}
              unplayedColor={unplayedColor} fontSize={fontSizeSp} lineHeight={lineHeight} align={textAlign} positionMs={clock} offsetY={rowPaddingV * 0.4} />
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
  offsetMs,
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
  const { currentLine, windowLine, position, source, clockGeneration } = useActiveLyricLine(lyricLines, offsetMs)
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
  const dragging = useSharedValue(false)
  const scrollCorrection = useSharedValue(0)
  const scrollDestination = useSharedValue(0)
  const contentHeight = useSharedValue(0)
  const [scrollAnchor, setScrollAnchor] = useState<number | null>(null)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const viewportHeight = viewport.height
  const handleContentSize = useCallback((_width: number, height: number) => {
    if (Number.isFinite(height)) contentHeight.value = height
  }, [contentHeight])

  useAnimatedReaction(
    () => {
      if (!active || !viewportHeight || dragging.value) return null
      const y = scrollY.value + scrollCorrection.value
      return Math.max(0, Math.min(y, contentHeight.value - viewportHeight))
    },
    (y, previous) => {
      if (y != null && y !== previous) scrollTo(listRef, 0, y, false)
    },
    [active, viewportHeight, dragging, scrollY, scrollCorrection, contentHeight, listRef]
  )
  const [layoutVersion, setLayoutVersion] = useState(0)
  const heights = useMemo<number[]>(() => [], [lyricLines, fontFamily, fontWeight, fontSize, lineHeight, viewport.width, rowPaddingH, resolvedRowPaddingV])
  const isPauseScrollRef = useRef(false)
  const returnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastDragLineRef = useRef(-1)

  const windowLineRef = useRef(windowLine)
  windowLineRef.current = windowLine
  const viewportRef = useRef(viewport)
  viewportRef.current = viewport
  const onDragChangeRef = useRef(onDragChange)
  onDragChangeRef.current = onDragChange

  const estimatedHeight = lineHeight + resolvedRowPaddingV * 2
  const [first, end] = lyricRenderWindow(lyricLines.length, scrollAnchor ?? windowLine, viewportHeight, estimatedHeight)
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

  const headerHeight = viewportHeight * ALIGN_POS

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

  const geometry = useSharedValue({ offsets, source, first, end })
  useLayoutEffect(() => {
    geometry.value = { offsets, source, first, end }
  }, [geometry, offsets, source, first, end])

  useAnimatedReaction(
    () => {
      const index = currentLine.value
      const layout = geometry.value
      const mounted = layout.source === source && (index < 0 || (index >= layout.first && index < layout.end))
      return {
        index,
        source: layout.source,
        mounted,
        target: lyricScrollOffset(layout.offsets, index),
        generation: clockGeneration.value,
        follow: active && viewportHeight > 0 && !dragging.value,
        viewportHeight,
      }
    },
    (next, previous) => {
      if (!next.follow || !next.mounted) return
      const sameTimeline = previous != null && previous.source === next.source && previous.generation === next.generation
      if (sameTimeline && previous.follow && previous.mounted && previous.viewportHeight === next.viewportHeight && next.index === previous.index) {
        if (next.target !== previous.target) {
          scrollCorrection.value = withTiming(next.target - scrollDestination.value, { duration: LEAVE_DURATION, easing: Easing.out(Easing.cubic) })
        }
        return
      }
      const correction = scrollCorrection.value
      const start = previous?.follow ? scrollY.value + correction : actualScrollY.value
      const distance = Math.abs(next.target - start)
      const advancing = previous?.follow && next.index > previous.index
      const resume = previous?.follow === false && previous.viewportHeight === next.viewportHeight
      const animate = sameTimeline && distance >= 1 && (advancing || (resume && distance < next.viewportHeight))
      scrollCorrection.value = 0
      scrollDestination.value = next.target
      motion.value = animate && advancing ? { index: next.index, start, destination: next.target, correction, strength: springValue } : null
      if (animate) {
        if (scrollY.value !== start) scrollY.value = start
        const dampingRatio = lyricSpring(0, springValue).dampingRatio
        scrollY.value = withSpring(next.target, queSpringConfig(SCROLL_DURATION, distance, dampingRatio))
      } else {
        scrollY.value = next.target
      }
    },
    [currentLine, geometry, source, clockGeneration, active, viewportHeight, dragging, actualScrollY, scrollY, scrollCorrection, scrollDestination, motion, springValue]
  )

  const clearReturnTimer = useCallback(() => {
    if (returnTimerRef.current == null) return
    clearTimeout(returnTimerRef.current)
    returnTimerRef.current = null
  }, [])

  const resumeFollowing = useCallback(() => {
    clearReturnTimer()
    if (!isPauseScrollRef.current) return
    isPauseScrollRef.current = false
    runOnUI(() => {
      'worklet'
      scrollCorrection.value = 0
      scrollY.value = actualScrollY.value
      dragging.value = false
    })()
    lastDragLineRef.current = -1
    setScrollAnchor(null)
    playLineRef.current?.setVisible(false)
    onDragChangeRef.current?.(false, windowLineRef.current)
  }, [clearReturnTimer, dragging, scrollCorrection, scrollY, actualScrollY])

  const scheduleReturn = useCallback(() => {
    clearReturnTimer()
    returnTimerRef.current = setTimeout(resumeFollowing, RETURN_DELAY_MS)
  }, [clearReturnTimer, resumeFollowing])

  useLayoutEffect(() => {
    resumeFollowing()
    return clearReturnTimer
  }, [source, resumeFollowing, clearReturnTimer])

  useLayoutEffect(() => () => {
    if (retryTimerRef.current != null) clearTimeout(retryTimerRef.current)
    retryTimerRef.current = null
  }, [heights])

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
    playLineRef.current?.setVisible(true)
    clearReturnTimer()
  }, [clearReturnTimer])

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
      onPressLine(index)
      if (isPauseScrollRef.current) resumeFollowing()
    },
    [onPressLine, resumeFollowing]
  )

  const handlePlayLine = useCallback(
    (time: number) => {
      onPlayLine?.(time)
      if (isPauseScrollRef.current) resumeFollowing()
    },
    [onPlayLine, resumeFollowing]
  )

  const renderItem = useCallback(
    ({ item, index }: { item: Line; index: number }) => (
      <QueLyricLine
        motion={motion}
        scrollY={scrollY}
        line={item}
        index={index}
        currentLine={currentLine}
        clock={position}
        timed={active && Math.abs(index - windowLine) <= PREPARED_LINES}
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
      windowLine,
      currentLine,
      position,
      active,
      motion,
      scrollY,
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
      if (dragging.value) runOnJS(handleScroll)(event.contentOffset.y)
    },
    onBeginDrag: () => {
      dragging.value = true
      motion.value = null
      cancelAnimation(scrollY)
      runOnJS(handleScrollBeginDrag)()
    },
  })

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
      {lyricLines.slice(first, end).map((item, offset) => <View key={`${source}:${first + offset}`} collapsable={false}>{renderItem({ item, index: first + offset })}</View>)}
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
