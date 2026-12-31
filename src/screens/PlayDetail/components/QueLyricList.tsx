import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  withSpring,
} from 'react-native-reanimated'
import MaskedView from '@react-native-masked-view/masked-view'
import LinearGradient from 'react-native-linear-gradient'
import { useLyricFontFamily } from '@/core/lyricFont'
import type { Line, Word, WordLines } from '@/plugins/lyric'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import useLyricColors, { type LyricColors } from '@/utils/hooks/useLyricColors'
import { AnimatedColorText } from '@/components/common/Text'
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

interface QueLyricLineProps {
  line: Line
  index: number
  currentLine: number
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
  nextWord: Word[] | null
  nextLineTime: number
  playbackRate: number
  springValue: number
  theme: ReturnType<typeof useTheme>
  lyricColors: LyricColors | null
  enablePress: boolean
  onPress: (index: number) => void
  onLayoutHeight: (index: number, height: number) => void
}

const QueLyricLine = memo(
  ({
    line,
    index,
    currentLine,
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
    nextWord,
    nextLineTime,
    playbackRate,
    springValue,
    theme,
    lyricColors,
    enablePress,
    onPress,
    onLayoutHeight,
  }: QueLyricLineProps) => {
    const isCurrent = index === currentLine
    const scale = useSharedValue(isCurrent ? 1.04 : 1)
    const progressOpacity = useSharedValue(1)

    useEffect(() => {
      scale.value = withSpring(isCurrent ? 1.04 : 1, {
        damping: Math.max(8, 16 - springValue * 1.5),
        stiffness: 170,
        mass: 0.7,
      })
    }, [isCurrent, scale, springValue])

    const scaleStyle = useAnimatedStyle(() => ({
      transform: [{ scale: scale.value }],
    }))

    const transformOrigin =
      textAlign === 'center'
        ? 'center center'
        : textAlign === 'right'
          ? 'right center'
          : 'left center'

    const activeTextColor =
      lyricColors?.active ||
      (theme.isDark ? theme['c-font'] : theme['c-primary-font-active'])
    const inactiveTextColor = lyricColors ? lyricColors.inactive : theme['c-450']
    const transColor = isCurrent
      ? (lyricColors?.activeTranslation ?? theme['c-primary'])
      : lyricColors
        ? lyricColors.inactiveTranslation
        : theme['c-450']
    const playedColor = lyricColors?.active || '#ef6976'
    const unplayedColor = lyricColors?.wordUnplayed ?? theme['c-450']

    const translationTexts = useMemo(
      () => line.extendedLyrics.filter((lrc) => lrc.trim() !== ''),
      [line.extendedLyrics]
    )
    const isBlank = line.text.trim() === ''
    const wordMatchesText = useMemo(() => {
      if (!word || word.length === 0) return false
      return word.map((item) => item.text).join('') === line.text
    }, [word, line.text])
    const hasWord = shouldShowWordLyric && wordMatchesText && width > 0
    const showWordLine = hasWord && index >= currentLine && index <= currentLine + 3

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
          {showWordLine ? (
            <QueWordLine
              text={line.text}
              words={word ?? []}
              lineTime={line.time}
              nextLineTime={nextLineTime}
              nextWords={nextWord}
              width={Math.max(0, width - ROW_PADDING_H * 2)}
              fontSize={fontSize}
              fontSizeSp={fontSizeSp}
              lineHeight={lineHeight}
              textAlign={textAlign}
              fontWeight={fontWeight}
              isCurrent={isCurrent}
              flowActive={isCurrent}
              opacityAnime={progressOpacity}
              playedColor={playedColor}
              unplayedColor={unplayedColor}
              textColor={isCurrent ? activeTextColor : inactiveTextColor}
              playbackRate={playbackRate}
            />
          ) : isBlank ? (
            isBreathingInterlude(line.time, nextLineTime) ? (
              <InterludeDots
                startTimeMs={line.time}
                endTimeMs={nextLineTime}
                color={isCurrent ? playedColor : inactiveTextColor}
                fontSize={fontSize}
                lineHeight={lineHeight}
                align={textAlign}
              />
            ) : (
              <View style={{ height: lineHeight * 0.6 }} />
            )
          ) : (
            <AnimatedColorText
              style={{
                fontSize,
                lineHeight,
                fontWeight,
                fontFamily,
                includeFontPadding: false,
                textAlign,
              }}
              color={isCurrent ? activeTextColor : inactiveTextColor}
              size={fontSize}
              animate={false}
            >
              {line.text}
            </AnimatedColorText>
          )}
        </Animated.View>
        {translationTexts.map((lrc, i) => (
          <AnimatedColorText
            key={i}
            style={{
              fontSize: fontSize / 1.25,
              lineHeight: lineHeight * 0.85,
              fontWeight,
              fontFamily,
              includeFontPadding: false,
              textAlign,
              paddingTop: 4,
            }}
            color={transColor}
            size={fontSize}
            animate={false}
          >
            {lrc}
          </AnimatedColorText>
        ))}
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
  const playbackRate = useSettingValue('player.playbackRate') || 1
  const maskBlur = useSettingValue('player.queLyricMaskBlur')
  const springValue = useSettingValue('player.queSpringValue')

  const listRef = useRef<FlatList<Line>>(null)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const [layoutVersion, setLayoutVersion] = useState(0)
  const heightsRef = useRef<number[]>([])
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
  const hasTranslation = useMemo(
    () => lyricLines.some((line) => line.extendedLyrics.some((lrc) => lrc.trim() !== '')),
    [lyricLines]
  )
  const estimatedHeight = useMemo(
    () =>
      lineHeight * (hasTranslation ? 1.85 : 1) +
      (hasTranslation ? 4 : 0) +
      lineSpacing,
    [lineHeight, hasTranslation, lineSpacing]
  )

  const estimateFor = useCallback(
    (index: number) => {
      const line = lyricLinesRef.current[index]
      if (!line) return estimatedHeight
      const hasTrans = line.extendedLyrics.some((lrc) => lrc.trim() !== '')
      return (
        lineHeight * (hasTrans ? 1.85 : 1) + (hasTrans ? 4 : 0) + lineSpacing
      )
    },
    [estimatedHeight, lineHeight, lineSpacing]
  )
  const estimateRef = useRef(estimateFor)
  estimateRef.current = estimateFor

  const headerHeight = Math.max(0, viewport.height * ALIGN_POS)

  const offsets = useMemo(() => {
    const arr: number[] = []
    let sum = headerHeight
    for (let i = 0; i < lyricLines.length; i++) {
      arr.push(sum)
      sum += heightsRef.current[i] ?? estimateFor(i)
    }
    return arr
  }, [lyricLines, layoutVersion, estimateFor, headerHeight])
  const offsetsRef = useRef(offsets)
  offsetsRef.current = offsets

  const handleScrollToActive = useCallback(
    (index: number, animated = true) => {
      const list = listRef.current
      if (!list || index < 0 || index >= lyricLinesRef.current.length) return
      try {
        list.scrollToIndex({ index, animated, viewPosition: ALIGN_POS })
      } catch {
        const offset = offsetsRef.current[index]
        if (offset != null) list.scrollToOffset({ offset, animated })
      }
    },
    []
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
      handleScrollToActive(currentLineRef.current, true)
      onDragChangeRef.current?.(false, currentLineRef.current)
    }, RETURN_DELAY_MS)
  }, [clearReturnTimer, handleScrollToActive])

  useEffect(() => {
    isPauseScrollRef.current = false
    needJumpRef.current = true
    clearReturnTimer()
    heightsRef.current = []
    setLayoutVersion((v) => v + 1)
    const raf = requestAnimationFrame(() => {
      handleScrollToActive(currentLineRef.current, false)
    })
    return () => {
      cancelAnimationFrame(raf)
      clearReturnTimer()
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
    }
  }, [lyricLines, clearReturnTimer, handleScrollToActive])

  useEffect(() => {
    if (isPauseScrollRef.current) return
    if (activeLine < 0 || activeLine >= lyricLines.length) return
    const animated = !needJumpRef.current
    needJumpRef.current = false
    handleScrollToActive(activeLine, animated)
  }, [activeLine, lyricLines.length, handleScrollToActive])

  useEffect(() => {
    clearReturnTimer()
  }, [activeLine, clearReturnTimer])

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
      if (height <= 0) return
      const prev = heightsRef.current[index]
      if (prev != null && Math.abs(prev - height) < 2) return
      heightsRef.current[index] = height
      scheduleLayoutUpdate()
    },
    [scheduleLayoutUpdate]
  )

  const handleScrollToIndexFailed = useCallback(
    (info: { index: number; averageItemLength: number }) => {
      if (isPauseScrollRef.current) return
      const offset = offsetsRef.current[info.index] ?? 0
      listRef.current?.scrollToOffset({ offset, animated: false })
      setTimeout(() => {
        if (!isPauseScrollRef.current) handleScrollToActive(info.index, true)
      }, 120)
    },
    [handleScrollToActive]
  )

  const handleScrollBeginDrag = useCallback(() => {
    isPauseScrollRef.current = true
    clearReturnTimer()
  }, [clearReturnTimer])

  const handleScrollEndDrag = useCallback(() => {
    scheduleReturn()
  }, [scheduleReturn])

  const handleMomentumScrollEnd = useCallback(() => {
    if (isPauseScrollRef.current) scheduleReturn()
  }, [scheduleReturn])

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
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
        line={item}
        index={index}
        currentLine={activeLine}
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
        nextWord={wordLines[index + 1] ?? null}
        nextLineTime={lyricLines[index + 1]?.time ?? Infinity}
        playbackRate={playbackRate}
        springValue={springValue}
        theme={theme}
        lyricColors={lyricColors}
        enablePress={enablePress}
        onPress={onPressLine}
        onLayoutHeight={handleLineHeight}
      />
    ),
    [
      activeLine,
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
      playbackRate,
      springValue,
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
      keyExtractor={(_, index) => String(index)}
      ListHeaderComponent={headerComponent}
      ListFooterComponent={footerComponent}
      getItemLayout={(_, index) => ({
        length: heightsRef.current[index] ?? estimateFor(index),
        offset: offsets[index] ?? headerHeight + index * estimatedHeight,
        index,
      })}
      onScrollToIndexFailed={handleScrollToIndexFailed}
      onScrollBeginDrag={handleScrollBeginDrag}
      onScrollEndDrag={handleScrollEndDrag}
      onMomentumScrollEnd={handleMomentumScrollEnd}
      onScroll={handleScroll}
      scrollEventThrottle={80}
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
