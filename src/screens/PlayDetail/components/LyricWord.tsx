import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  View,
  type LayoutChangeEvent,
  type NativeSyntheticEvent,
  type TextLayoutEventData,
  type TextStyle,
} from 'react-native'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  interpolateColor,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import Text from '@/components/common/Text'
import SplitLyricText from './SplitLyricText'
import SkiaWordLine from './SkiaWordLine'
import { type Word } from '@/plugins/lyric'
import { wordProgressRatio } from '@/plugins/wordLineTable'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import { setSpText } from '@/utils/pixelRatio'
import { useLyricFontFamily } from '@/core/lyricFont'

interface LyricWordProps {
  text: string
  words: Word[] | null
  lineTime: number
  unplayedColor: string
  playedColor: string
  size: number
  textAlign: 'left' | 'center' | 'right' | undefined
  fontWeight?: string
  lineHeight?: number
  numberOfLines?: number
  isActive?: boolean
  playedActive?: boolean
  interludeStart?: number
  total?: number
  scrollWhenOverflow?: boolean
  rowLabel?: string
  progressWords?: Word[] | null
  positionMs?: Readonly<SharedValue<number>>
  readOpacity?: Readonly<SharedValue<number>>
}

interface LineWordProps extends LyricWordProps {
  total: number
  clipMode?: boolean
}
const LineWord = memo(({
  text, lineTime, total, unplayedColor, playedColor, size, textAlign,
  fontWeight = '400', lineHeight, isActive = false, playedActive = isActive, interludeStart = 0,
  progressWords = null, positionMs, readOpacity,
}: LineWordProps) => {
  const [measurement, setMeasurement] = useState({ text, size, fontWeight, width: 0 })
  const width = measurement.text === text && measurement.size === size && measurement.fontWeight === fontWeight
    ? measurement.width : 0
  const position = positionMs ?? getCurrentPositionMsShared()
  const playedOpacity = useSharedValue(playedActive ? 1 : 0)
  useAnimatedReaction(
    () => {
      if (!playedActive) return 0
      if (interludeStart > 0 && position.value >= interludeStart) return 0
      return 1
    },
    (target, previous) => {
      if (target === previous) return
      playedOpacity.value = target ? 1 : withTiming(0, { duration: 90 })
    },
    [playedActive, interludeStart]
  )
  const clip = useDerivedValue(() => {
    'worklet'
    if (progressWords?.length) {
      return width * wordProgressRatio(progressWords, position.value - lineTime)
    }
    const progress = total > 0 ? (position.value - lineTime) / total : 0
    return width * Math.max(0, Math.min(1, progress))
  }, [position, lineTime, total, width, progressWords])
  const visibleOpacity = useDerivedValue(() => readOpacity ? readOpacity.value : playedOpacity.value)
  const style: TextStyle = { textAlign, fontWeight: fontWeight as TextStyle['fontWeight'], lineHeight }
  const alignSelf = textAlign === 'center' ? 'center' : textAlign === 'right' ? 'flex-end' : 'flex-start'
  return (
    <View style={{ alignSelf }}>
      {isActive && width > 0 ? (
        <SplitLyricText text={text} width={width} clip={clip} size={size}
          style={style} played={playedColor} unplayed={unplayedColor} playedOpacity={visibleOpacity} />
      ) : (
        <Text size={size} color={unplayedColor} style={style} textBreakStrategy="simple"
          onLayout={e => setMeasurement({ text, size, fontWeight, width: Math.ceil(e.nativeEvent.layout.width) })}>
          {text}
        </Text>
      )}
    </View>
  )
})

interface TextLine {
  text: string
  start: number
  end: number
  width?: number
}

interface LineRange {
  lineStartTime: number
  total: number
}

const measurementCache = new Map<string, TextLine[]>()

const StaticLyricWord = memo(function StaticLyricWord({
  text,
  size,
  textAlign,
  fontWeight,
  lineHeight,
  color,
}: {
  text: string
  size: number
  textAlign?: TextStyle['textAlign']
  fontWeight: TextStyle['fontWeight']
  lineHeight?: number
  color: string
}) {
  return (
    <Text
      size={size}
      color={color}
      style={{ textAlign, fontWeight, lineHeight }}
      textBreakStrategy="simple"
    >
      {text}
    </Text>
  )
})

const MeasuredLyricWord = ({
  text,
  words,
  lineTime,
  unplayedColor,
  playedColor,
  size,
  textAlign,
  fontWeight = '400',
  lineHeight,
  numberOfLines,
  isActive = false,
  total,
  scrollWhenOverflow = false,
  rowLabel = '',
  playedActive = isActive,
  interludeStart = 0,
  positionMs,
  readOpacity,
}: LyricWordProps) => {
  const [boxWidth, setBoxWidth] = useState(0)
  const [measurement, setMeasurement] = useState<{ key: string; lines: TextLine[] } | null>(null)
  const [measuredScroll, setMeasuredScroll] = useState({ text, size, fontWeight, width: 0 })
  const textWidth = measuredScroll.text === text && measuredScroll.size === size && measuredScroll.fontWeight === fontWeight
    ? measuredScroll.width : 0
  const usedPlayedColor = isActive ? playedColor : unplayedColor
  const position = positionMs ?? getCurrentPositionMsShared()
  const fontFamily = useLyricFontFamily()
  const fallbackColor = useAnimatedStyle(() => ({
    color: interpolateColor(readOpacity?.value ?? 0, [0, 1], [unplayedColor, playedColor]),
  }), [readOpacity, unplayedColor, playedColor])

  const handleWrapLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    const w = Math.round(nativeEvent.layout.width)
    setBoxWidth((prev) => (prev !== w ? w : prev))
  }, [])

  const measurementKey = JSON.stringify([text, size, fontFamily, fontWeight, lineHeight, boxWidth])
  const textLines = useMemo<TextLine[]>(() => {
    if (scrollWhenOverflow) return [{ text, start: 0, end: text.length }]
    if (numberOfLines === 1 || boxWidth <= 0) return []
    if (measurement?.key === measurementKey) return measurement.lines
    return measurementCache.get(measurementKey) ?? []
  }, [text, scrollWhenOverflow, numberOfLines, boxWidth, measurement, measurementKey])

  const handleTextLayout = (e: NativeSyntheticEvent<TextLayoutEventData>) => {
    if (boxWidth <= 0) return
    let cursor = 0
    const lines = e.nativeEvent.lines.map((line) => {
      const t = line.text
      const start = cursor
      cursor += t.length
      return { text: t.replace(/\s+$/, ''), start, end: cursor, width: line.width }
    })
    if (lines.length === 0) return
    if (cursor !== text.length) return
    if (measurementCache.size >= 256) measurementCache.delete(measurementCache.keys().next().value!)
    measurementCache.set(measurementKey, lines)
    setMeasurement({ key: measurementKey, lines })
  }

  const handleScrollWidthLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width
    if (w <= 0) return
    setMeasuredScroll({ text, size, fontWeight, width: w })
  }, [text, size, fontWeight])

  const wordRanges = useMemo(() => {
    let pos = 0
    return (words || []).map((w) => {
      const start = pos
      pos += w.text.length
      return { start, end: pos, word: w }
    })
  }, [words])

  const totalCharCount = wordRanges.length ? wordRanges[wordRanges.length - 1].end : 0
  const isWordsForThisText =
    totalCharCount > 0 &&
    totalCharCount === text.length &&
    words?.map((word) => word.text).join('') === text
  const followWords = !isWordsForThisText && words?.length ? words : null
  const wholeTotal = words?.length
    ? words.reduce((end, word) => Math.max(end, word.startTime + word.time), 0)
    : 4000

  const charTimes = useMemo(() => {
    if (!isWordsForThisText || !words?.length) return null
    const starts: number[] = []
    const ends: number[] = []
    for (const word of words) {
      const start = lineTime + word.startTime
      const length = word.text.length
      for (let i = 0; i < length; i++) {
        starts.push(start + word.time * i / length)
        ends.push(start + word.time * (i + 1) / length)
      }
    }
    return { starts, ends }
  }, [words, isWordsForThisText, lineTime])

  const skiaLines = useMemo(() => {
    if (!charTimes) return null
    return textLines.map((line) => {
      const end = line.start + line.text.length
      const chars = charTimes.starts.slice(line.start, end)
      const ends = charTimes.ends.slice(line.start, end)
      return { chars, ends, lineEnd: ends.reduce((latest, time) => Math.max(latest, time), lineTime) }
    })
  }, [textLines, charTimes, lineTime])

  const scrollStyle = useAnimatedStyle(() => {
    if (!scrollWhenOverflow || !isActive || boxWidth <= 0 || textWidth <= boxWidth) {
      return { transform: [{ translateX: 0 }] }
    }
    const duration = total ?? wholeTotal
    const start = Math.min(boxWidth / textWidth, 0.8) * duration
    const progress = (position.value - lineTime - start) / Math.max(1, duration - start)
    return { transform: [{ translateX: -(textWidth - boxWidth) * Math.max(0, Math.min(1, progress)) }] }
  }, [scrollWhenOverflow, isActive, boxWidth, textWidth, lineTime, total, wholeTotal, position])

  const lineRanges = useMemo<LineRange[]>(() => {
    if (!textLines.length) return []
    if (isWordsForThisText) {
      return textLines.map((line) => {
        const lineWords = wordRanges
          .filter((r) => r.start >= line.start && r.start < line.end)
          .map((r) => r.word)
        const startTime = lineWords[0]?.startTime ?? 0
        const total = lineWords.length
          ? lineWords[lineWords.length - 1].startTime +
            lineWords[lineWords.length - 1].time -
            startTime
          : 0
        return { lineStartTime: startTime, total: total > 0 ? total : 4000 }
      })
    }
    if (words != null && words.length > 0) {
      const totalDuration = total ?? wholeTotal ?? 4000
      const totalLen = textLines.reduce((s, l) => s + l.text.length, 0) || 1
      let acc = 0
      return textLines.map((line) => {
        const ratio = line.text.length / totalLen
        const lineTotal = totalDuration * ratio
        const lineStartTime = acc
        acc += lineTotal
        return { lineStartTime, total: lineTotal }
      })
    }
    const totalDuration = total ?? wholeTotal ?? 4000
    const lineCount = textLines.length
    return textLines.map((_, i) => ({
      lineStartTime: (totalDuration / lineCount) * i,
      total: totalDuration / lineCount,
    }))
  }, [textLines, wordRanges, isWordsForThisText, total, wholeTotal, words])

  const sharedStyle: TextStyle = {
    textShadowColor: 'transparent',
    textShadowRadius: 0,
    textAlign,
    fontWeight: fontWeight as TextStyle['fontWeight'],
    lineHeight,
  }

  const scrollJustify: 'flex-start' | 'center' | 'flex-end' =
    textWidth > 0 && !(boxWidth > 0 && textWidth > boxWidth)
      ? textAlign === 'center'
        ? 'center'
        : textAlign === 'right'
          ? 'flex-end'
          : 'flex-start'
      : 'flex-start'

  if (numberOfLines === 1 && !scrollWhenOverflow) {
    if (!isWordsForThisText && !words?.length) {
      return (
        <Text
          size={size}
          color={words?.length ? unplayedColor : usedPlayedColor}
          style={sharedStyle}
          textBreakStrategy="simple"
        >
          {text}
        </Text>
      )
    }
    if (charTimes && isActive) {
      return (
        <SkiaWordLine text={text} charStartMs={charTimes.starts} charEndMs={charTimes.ends}
          lineEndTime={lineTime + wholeTotal} unplayedColor={unplayedColor} playedColor={playedColor}
          size={size} textAlign={textAlign} fontWeight={fontWeight} lineHeight={lineHeight} isActive
          playedActive={playedActive} interludeStart={interludeStart} positionMs={positionMs} readOpacity={readOpacity} />
      )
    }
    return (
      <View>
        <LineWord
          text={text}
          words={null}
          progressWords={followWords}
          lineTime={lineTime}
          total={total ?? wholeTotal}
          unplayedColor={unplayedColor}
          playedColor={usedPlayedColor}
          size={size}
          textAlign={textAlign}
          fontWeight={fontWeight}
          lineHeight={lineHeight}
          clipMode={true}
          isActive={isActive}
          playedActive={playedActive}
          interludeStart={interludeStart}
          positionMs={positionMs}
          readOpacity={readOpacity}
          rowLabel={rowLabel}
        />
      </View>
    )
  }

  const renderScrollLine = () => {
    const skia = skiaLines?.[0]
    if (isActive && skia && skia.chars.length === text.length && skia.lineEnd > 0) {
      return (
        <SkiaWordLine
          text={text}
          charStartMs={skia.chars}
          charEndMs={skia.ends}
          lineEndTime={skia.lineEnd}
          unplayedColor={unplayedColor}
          playedColor={usedPlayedColor}
          size={size}
          textAlign={textAlign}
          fontWeight={fontWeight}
          lineHeight={lineHeight}
          isActive={isActive}
          playedActive={playedActive}
          interludeStart={interludeStart}
          positionMs={positionMs}
          readOpacity={readOpacity}
          rnWidth={textWidth > 0 ? textWidth : undefined}
          fallbackWidth={99999}
        />
      )
    }
    if (words?.length) {
      return (
        <LineWord
          text={text}
          words={null}
          progressWords={followWords}
          lineTime={lineTime}
          total={total ?? wholeTotal ?? 4000}
          unplayedColor={unplayedColor}
          playedColor={usedPlayedColor}
          size={size}
          textAlign={textAlign}
          fontWeight={fontWeight}
          lineHeight={lineHeight}
          clipMode={true}
          isActive={isActive}
          playedActive={playedActive}
          interludeStart={interludeStart}
          positionMs={positionMs}
          readOpacity={readOpacity}
          rowLabel={rowLabel}
        />
      )
    }
    return (
      <Text
        size={size}
        color={usedPlayedColor}
        style={[sharedStyle, { width: textWidth > 0 ? textWidth : 99999 }]}
        textBreakStrategy="simple"
      >
        {text}
      </Text>
    )
  }

  const renderLine = (line: TextLine, i: number) => {
    const skia = skiaLines?.[i]
    if (isActive && skia && skia.chars.length === line.text.length && skia.lineEnd > 0) {
      return (
        <SkiaWordLine
          key={i}
          text={line.text}
          charStartMs={skia.chars}
          charEndMs={skia.ends}
          lineEndTime={skia.lineEnd}
          unplayedColor={unplayedColor}
          playedColor={usedPlayedColor}
          size={size}
          textAlign={textAlign}
          fontWeight={fontWeight}
          lineHeight={lineHeight}
          isActive={isActive}
          playedActive={playedActive}
          interludeStart={interludeStart}
          positionMs={positionMs}
          readOpacity={readOpacity}
          rnWidth={line.width}
        />
      )
    }
    return (
      <LineWord
        key={i}
        text={line.text}
        words={null}
        progressWords={followWords}
        lineTime={followWords ? lineTime : lineTime + lineRanges[i].lineStartTime}
        total={followWords ? total ?? wholeTotal ?? 4000 : lineRanges[i].total}
        unplayedColor={unplayedColor}
        playedColor={usedPlayedColor}
        size={size}
        textAlign={textAlign}
        fontWeight={fontWeight}
        lineHeight={lineHeight}
        clipMode={true}
        isActive={isActive}
        playedActive={playedActive}
        interludeStart={interludeStart}
        positionMs={positionMs}
        readOpacity={readOpacity}
        rowLabel={rowLabel}
      />
    )
  }

  return (
    <View onLayout={handleWrapLayout} style={scrollWhenOverflow ? { width: '100%' } : undefined}>
      {scrollWhenOverflow ? (
        <>
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              opacity: 0,
              width: 9999,
              alignItems: 'flex-start',
            }}
            pointerEvents="none"
          >
            <Text
              key={`${text}:${size}:${fontWeight}`}
              size={size}
              style={sharedStyle}
              textBreakStrategy="simple"
              onLayout={handleScrollWidthLayout}
            >
              {text}
            </Text>
          </View>
          <View style={{ overflow: 'hidden', width: boxWidth > 0 ? boxWidth : '100%' }}>
            <Animated.View
              style={[{ flexDirection: 'row', justifyContent: scrollJustify }, scrollStyle]}
            >
              {textWidth > 0 && textLines.length > 0 ? (
                <View style={{ width: textWidth > 0 ? textWidth : 99999 }}>
                  {renderScrollLine()}
                </View>
              ) : readOpacity && !words?.length ? (
                <Animated.Text numberOfLines={1} textBreakStrategy="simple"
                  style={[sharedStyle, { width: textWidth || boxWidth || '100%', fontFamily, fontSize: setSpText(size) }, fallbackColor]}>
                  {text}
                </Animated.Text>
              ) : (
                <Text
                  size={size}
                  color={words?.length ? unplayedColor : usedPlayedColor}
                  numberOfLines={1}
                  style={[sharedStyle, { width: boxWidth || '100%', textShadowRadius: 0, textShadowColor: 'transparent' }]}
                  textBreakStrategy="simple"
                >
                  {text}
                </Text>
              )}
            </Animated.View>
          </View>
        </>
      ) : !textLines.length ? (
        <>
          <Text size={size} color={unplayedColor} style={sharedStyle} textBreakStrategy="simple">
            {text}
          </Text>
          <View
            key={measurementKey}
            style={{ position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 }}
            pointerEvents="none"
          >
            <Text
              size={size}
              style={sharedStyle}
              textBreakStrategy="simple"
              onTextLayout={handleTextLayout}
            >
              {text}
            </Text>
          </View>
        </>
      ) : (
        <View style={boxWidth > 0 ? { width: boxWidth } : undefined}>
          {textLines.map(renderLine)}
        </View>
      )}
    </View>
  )
}

const LyricWordEntry = (props: LyricWordProps) => {
  const active = !!props.isActive
  const [leaving, setLeaving] = useState(false)
  const prevActiveRef = useRef(active)
  if (active) {
    prevActiveRef.current = true
    if (leaving) setLeaving(false)
  } else if (prevActiveRef.current) {
    prevActiveRef.current = false
    setLeaving(true)
  }
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(false), 90)
    return () => clearTimeout(timer)
  }, [leaving])
  const visualActive = active || leaving
  if (visualActive || props.numberOfLines === 1 || props.scrollWhenOverflow) {
    return <MeasuredLyricWord {...props} isActive={visualActive} playedActive={active} />
  }
  return (
    <StaticLyricWord
      text={props.text}
      size={props.size}
      textAlign={props.textAlign}
      fontWeight={(props.fontWeight ?? '400') as TextStyle['fontWeight']}
      lineHeight={props.lineHeight}
      color={props.unplayedColor}
    />
  )
}

export default memo(LyricWordEntry)
