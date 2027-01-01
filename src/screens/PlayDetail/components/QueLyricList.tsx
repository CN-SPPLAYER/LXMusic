import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  FlatList,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  Easing,
  runOnUI,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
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
import CreditAvatars from './CreditAvatars'
import Text from '@/components/common/Text'
import { lyricScrollOffset, lyricSpring } from '@/core/player/lyricTimeline'
import { buildSyncedWords } from './syncedWordLyric'
import LyricWord from './LyricWord'
import QueWordLine from './QueWordLine'
import InterludeDots, { isBreathingInterlude } from './InterludeDots'

const ALIGN_POS = 0.32
const RETURN_DELAY_MS = 5000
const ROW_PADDING_H = 24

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
  width: number
  lineSpacing: number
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
    width,
    lineSpacing,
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
    const [mainRows, setMainRows] = useState(0)
    const measureMain = useCallback((event: LayoutChangeEvent) => {
      setMainRows(Math.max(1, Math.round(event.nativeEvent.layout.height / lineHeight)))
    }, [lineHeight])
    const [highlighted, setHighlighted] = useState<Line | null>(isCurrent ? line : null)
    const leaving = !isCurrent && highlighted === line
    const emphasis = useSharedValue(isCurrent ? 1 : 0)
    const scale = useSharedValue(isCurrent ? 1.02 : 1)

    useLayoutEffect(() => {
      scale.value = withTiming(isCurrent ? 1.02 : 1, {
        duration: 640,
        easing: Easing.inOut(Easing.cubic),
      })
      if (isCurrent) {
        setHighlighted(line)
        emphasis.value = 1
      } else if (leaving) {
        emphasis.value = withTiming(0, { duration: 340 })
        const timer = setTimeout(() => setHighlighted(null), 370)
        return () => clearTimeout(timer)
      } else {
        emphasis.value = 0
      }
    }, [isCurrent, leaving, line, scale, emphasis])

    const rowY = useSharedValue(0)
    const springActive = useSharedValue(false)
    useAnimatedReaction(() => motion.value, (step, previous) => {
      cancelAnimation(rowY)
      const distance = step ? index - step.index : 0
      if (!step || distance < -3 || distance > 7) {
        springActive.value = false
        return
      }
      const { delay, duration, dampingRatio } = lyricSpring(distance, step.strength)
      if (!previous || !springActive.value) rowY.value = scrollY.value
      springActive.value = true
      const spring = withSpring(step.destination, { duration, dampingRatio }, finished => {
        if (finished) springActive.value = false
      })
      rowY.value = distance === 0 ? spring : withDelay(delay, spring)
    }, [index, motion, rowY, scrollY, springActive])
    const scaleStyle = useAnimatedStyle(() => ({
      transform: [{ translateY: springActive.value ? scrollY.value - rowY.value : 0 }, { scale: scale.value }],
    }))
    const baseStyle = useAnimatedStyle(() => ({ opacity: isCurrent ? 0 : leaving ? 1 - emphasis.value : 1 }))
    const playedStyle = useAnimatedStyle(() => ({ opacity: isCurrent ? 1 : emphasis.value }))

    const transformOrigin =
      textAlign === 'center'
        ? 'center center'
        : textAlign === 'right'
          ? 'right center'
          : 'left center'

    const inactiveTextColor = lyricColors ? lyricColors.inactive : theme['c-450']
    const playedColor = lyricColors?.active || '#ef6976'
    const unplayedColor = lyricColors?.wordUnplayed ?? theme['c-450']

    const translationTexts = useMemo(
      () => line.extendedLyrics.filter((lrc) => lrc.trim() !== ''),
      [line.extendedLyrics]
    )
    const isBlank = line.text.trim() === ''
    const contentWidth = width - ROW_PADDING_H * 2
    const showWordLine = shouldShowWordLyric && contentWidth > 0 && !!word?.length && !isBlank
    const translations = useMemo(
      () => translationTexts.map((text) => ({
        text,
        words: showWordLine && isCurrent ? buildSyncedWords(text, word) : null,
      })),
      [translationTexts, showWordLine, isCurrent, word]
    )
    const last = word?.[word.length - 1]
    const total = last ? Math.max(1, Math.min(last.startTime + last.time, nextLineTime - line.time)) : undefined
    const gapStart = word?.length
      ? line.time + word.reduce((end, part) => Math.max(end, part.startTime + part.time), 0)
      : -1
    const activeTranslation = lyricColors?.activeTranslation ?? playedColor
    const inactiveTranslation = lyricColors?.inactiveTranslation ?? unplayedColor
    const textStyle = { fontWeight, fontFamily, textAlign, includeFontPadding: false, textShadowRadius: 0, textShadowColor: 'transparent' }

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
        style={[styles.lineContent, { paddingHorizontal: ROW_PADDING_H }]}
      >
        <Animated.View style={[scaleStyle, { transformOrigin }]}>
          {isBlank ? (
            isBreathingInterlude(line.time, nextLineTime) ? (
              <InterludeDots
                startTimeMs={line.time}
                endTimeMs={nextLineTime}
                color={isCurrent ? playedColor : inactiveTextColor}
                fontSize={fontSize}
                lineHeight={lineHeight}
                align={textAlign}
              />
            ) : <View style={{ height: lineHeight * 0.6 }} />
          ) : (
            <View>
              <Animated.View style={baseStyle} onLayout={showWordLine ? measureMain : undefined}>
                <Text style={{ ...textStyle, fontSize, lineHeight, opacity: 0.4 }} color={unplayedColor} size={fontSizeSp}>
                  {line.text}
                </Text>
              </Animated.View>
              {isCurrent || leaving ? (
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, playedStyle]}>
                  {showWordLine && word ? (
                    <QueWordLine
                      key={line.time}
                      keepPlayed={leaving}
                      expectedRows={mainRows}
                      words={word}
                      fallback={
                        <LyricWord
                          text={line.text}
                          words={word}
                          lineTime={line.time}
                          size={fontSizeSp}
                          lineHeight={lineHeight}
                          textAlign={textAlign}
                          fontWeight={fontWeight}
                          isActive={isCurrent}
                          preservePlayed={leaving}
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
                  ) : (
                    <Text style={{ ...textStyle, fontSize, lineHeight }} color={playedColor} size={fontSizeSp}>
                      {line.text}
                    </Text>
                  )}
                </Animated.View>
              ) : null}
            </View>
          )}
          {translations.map(({ text, words }, i) => (
            <Animated.View key={i} style={{ paddingTop: 4 }}>
              <View style={{ height: lineHeight * 0.85, overflow: 'hidden' }}>
                <Animated.View style={baseStyle}>
                  <Text
                    style={{ ...textStyle, fontSize: fontSize / 1.25, lineHeight: lineHeight * 0.85, opacity: 0.4 }}
                    color={inactiveTranslation}
                    size={fontSizeSp / 1.25}
                    numberOfLines={1}
                    ellipsizeMode="clip"
                  >
                    {text}
                  </Text>
                </Animated.View>
                {isCurrent || leaving ? (
                  <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, playedStyle]}>
                    {words ? (
                      <LyricWord
                        text={text}
                        words={words}
                        lineTime={line.time}
                        total={total}
                        unplayedColor={inactiveTranslation}
                        playedColor={activeTranslation}
                        isActive={isCurrent}
                        size={fontSizeSp / 1.25}
                        lineHeight={lineHeight * 0.85}
                        textAlign={textAlign}
                        fontWeight={fontWeight}
                        numberOfLines={1}
                        scrollWhenOverflow={false}
                      />
                    ) : (
                      <Text
                        style={{ ...textStyle, fontSize: fontSize / 1.25, lineHeight: lineHeight * 0.85 }}
                        color={activeTranslation}
                        size={fontSizeSp / 1.25}
                        numberOfLines={1}
                        ellipsizeMode="clip"
                      >
                        {text}
                      </Text>
                    )}
                  </Animated.View>
                ) : null}
              </View>
            </Animated.View>
          ))}
          {!isBlank && isBreathingInterlude(gapStart, nextLineTime) ? (
            <InterludeDots startTimeMs={gapStart} endTimeMs={nextLineTime} color={playedColor}
              fontSize={fontSize} lineHeight={lineHeight} align={textAlign} />
          ) : null}
          <CreditAvatars text={line.text} align={textAlign} size={lineHeight} />
        </Animated.View>
      </View>
    )

    return (
      <View style={{ paddingVertical: lineSpacing * 0.5 }} onLayout={handleLayout}>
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
}: QueLyricListProps) {
  const theme = useTheme()
  const lyricColors = useLyricColors()
  const fontFamily = useLyricFontFamily()
  const maskBlur = useSettingValue('player.queLyricMaskBlur')
  const springValue = useSettingValue('player.queSpringValue')

  const listRef = useAnimatedRef<FlatList<Line>>()
  const scrollY = useSharedValue(0)
  const motion = useSharedValue<RowMotion | null>(null)
  const following = useSharedValue(false)
  const measuredTarget = useSharedValue(0)
  const moving = useSharedValue(false)
  const lastScrollY = useRef(0)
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

  const lineSpacing = fontSize * 0.9
  const estimatedHeight = lineHeight + lineSpacing
  const estimateFor = useCallback(
    (index: number) => {
      const line = lyricLines[index]
      if (!line) return estimatedHeight
      const transCount = line.extendedLyrics.filter((text) => text.trim() !== '').length
      const width = Math.max(fontSize, viewport.width - ROW_PADDING_H * 2)
      const units = line.text.replace(/[\x20-\x7e]{2}/g, 'x').length
      const rows = Math.max(1, Math.ceil(units * fontSize / width))
      return lineHeight * rows + transCount * (lineHeight * 0.85 + 4) + lineSpacing
    },
    [lyricLines, estimatedHeight, lineHeight, lineSpacing, viewport.width, fontSize]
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
      if (!listRef.current || index >= lyricLinesRef.current.length) return
      const target = lyricScrollOffset(offsetsRef.current, index)
      runOnUI((rowIndex: number, destination: number, animate: boolean, manualY: number, strength: number) => {
        'worklet'
        const start = following.value ? (moving.value ? scrollY.value : measuredTarget.value) : manualY
        cancelAnimation(scrollY)
        moving.value = animate && Math.abs(destination - start) >= 1
        motion.value = following.value && moving.value && Math.abs(destination - start) <= viewportHeight * 0.6
          ? { index: rowIndex, destination, strength }
          : null
        measuredTarget.value = destination
        following.value = true
        if (!moving.value) {
          scrollY.value = destination
          scrollTo(listRef, 0, Math.max(0, Math.min(destination, contentHeight.value - viewportHeight)), false)
          return
        }
        const { duration, dampingRatio } = lyricSpring(0, strength)
        scrollY.value = start
        scrollY.value = withSpring(destination, { duration, dampingRatio }, (finished) => {
          if (finished) moving.value = false
        })
      })(index, target, animated, lastScrollY.current, strengthRef.current)
    },
    [listRef, motion, scrollY, moving, measuredTarget, following, contentHeight, viewportHeight]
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
      lastDragLineRef.current = -1
      needJumpRef.current = false
      handleScrollToActive(currentLineRef.current, true)
      onDragChangeRef.current?.(false, currentLineRef.current)
    }, RETURN_DELAY_MS)
  }, [clearReturnTimer, handleScrollToActive])

  useLayoutEffect(() => {
    isPauseScrollRef.current = false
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
    if (isPauseScrollRef.current || !viewport.height) return
    if (activeLine >= lyricLines.length) return
    const animated = !needJumpRef.current
    needJumpRef.current = false
    handleScrollToActive(activeLine, animated)
  }, [activeLine, lyricLines, heights, maskBlur, handleScrollToActive, viewport.height])

  useEffect(() => {
    const index = currentLineRef.current
    if (isPauseScrollRef.current || needJumpRef.current || index >= offsets.length) return
    const target = lyricScrollOffset(offsets, index)
    runOnUI((y: number) => {
      'worklet'
      if (following.value && Math.abs(measuredTarget.value - y) >= 2) measuredTarget.value = y
    })(target)
  }, [offsets, following, measuredTarget])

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
      if (!Number.isFinite(height) || height <= 0) return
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
    moving.value = false
    clearReturnTimer()
  }, [clearReturnTimer, following, motion, scrollY, moving])

  const handleScrollEndDrag = useCallback(() => {
    if (isPauseScrollRef.current) scheduleReturn()
  }, [scheduleReturn])

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      lastScrollY.current = event.nativeEvent.contentOffset.y
      const handler = onDragChangeRef.current
      if (!handler || !isPauseScrollRef.current) return
      const vp = viewportRef.current
      const y = event.nativeEvent.contentOffset.y + vp.height * ALIGN_POS
      const arr = offsetsRef.current
      let best = 0
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] <= y) best = i
        else break
      }
      if (best !== lastDragLineRef.current) {
        lastDragLineRef.current = best
        handler(true, best)
      }
    },
    []
  )

  const renderItem = useCallback(
    ({ item, index }: { item: Line; index: number }) => (
      <QueLyricLine
        motion={motion}
        scrollY={scrollY}
        line={item}
        index={index}
        isCurrent={index === activeLine}
        width={viewport.width}
        lineSpacing={lineSpacing}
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
        onPress={onPressLine}
        onLayoutHeight={handleLineHeight}
      />
    ),
    [
      activeLine,
      motion,
      scrollY,
      viewport.width,
      lineSpacing,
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
      onPressLine,
      handleLineHeight,
    ]
  )

  const footerHeight = Math.max(viewport.height * 0.5, viewport.height * (1 - ALIGN_POS))
  const headerComponent = <View style={{ height: headerHeight }} />
  const footerComponent = <View style={{ height: footerHeight }} />

  const listNode = (
    <FlatList
      ref={listRef}
      data={lyricLines}
      renderItem={renderItem}
      keyExtractor={(item, index) => `${item.time}:${index}`}
      ListHeaderComponent={headerComponent}
      ListFooterComponent={footerComponent}
      getItemLayout={(_, index) => ({
        length: heights[index] ?? estimateFor(index),
        offset: offsets[index] ?? headerHeight + index * estimatedHeight,
        index,
      })}
      onContentSizeChange={handleContentSize}
      onScrollBeginDrag={handleScrollBeginDrag}
      onScrollEndDrag={handleScrollEndDrag}
      onMomentumScrollBegin={clearReturnTimer}
      onMomentumScrollEnd={handleScrollEndDrag}
      onTouchStart={clearReturnTimer}
      onTouchEnd={handleScrollEndDrag}
      onTouchCancel={handleScrollEndDrag}
      onScroll={handleScroll}
      scrollEventThrottle={16}
      initialNumToRender={22}
      maxToRenderPerBatch={22}
      windowSize={11}
      removeClippedSubviews={false}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    />
  )

  return (
    <View style={styles.container} onLayout={handleLayout}>
      {viewport.height > 0 && viewport.width > 0 ? (
        maskBlur ? (
          <MaskedView
            key={`${viewport.width}:${viewport.height}`}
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
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  lineContent: {
    width: '100%',
  },
})
