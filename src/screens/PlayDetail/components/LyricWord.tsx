import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  View,
  type LayoutChangeEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type TextLayoutEventData,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import Text from '@/components/common/Text'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import { lyricAnimDriver } from './LyricAnimDriver'
import KaraokeLine from './KaraokeLine'
import QueWordLine from './QueWordLine'
import { setSpText } from '@/utils/pixelRatio'
import LyricDissolve from './LyricDissolve'
import { type Word } from '@/plugins/lyric'
import { useSettingValue } from '@/store/setting/hook'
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
  total?: number
  scrollWhenOverflow?: boolean
  rowLabel?: string
  style?: StyleProp<ViewStyle>
  allowDissolve?: boolean
  dissolveAt?: number
  freezeAt?: number
  readOpacity?: SharedValue<number>
  holdReadColor?: boolean
  preservePlayed?: boolean
}

interface LineWordProps extends LyricWordProps {
  total: number
  clipMode?: boolean
}

const WIDTH_EPSILON = 0.5

const LineWord = memo(
  ({
    text,
    lineTime,
    total,
    unplayedColor,
    playedColor,
    size,
    textAlign,
    fontWeight = '400',
    lineHeight,
    isActive = false,
  }: LineWordProps) => {
    const topRef = useRef<View>(null)
    const tailRef = useRef<View>(null)
    const tailInnerRef = useRef<View>(null)
    const entryIdRef = useRef(`${lineTime}-${Math.random().toString(36).slice(2, 8)}`)
    const [textWidth, setTextWidth] = useState(0)
    const debugOverlay = !!useSettingValue('player.debugLyricOverlay')
    const fontFamily = useLyricFontFamily()

    const containerAlign =
      textAlign === 'center' ? 'center' : textAlign === 'right' ? 'flex-end' : 'flex-start'

    const handleTextLayout = useCallback((e: LayoutChangeEvent) => {
      const w = e.nativeEvent.layout.width
      if (w <= 0) return
      lyricAnimDriver.updateLayout(entryIdRef.current, w, 0)
      setTextWidth((prev) => (Math.abs(prev - w) > WIDTH_EPSILON ? w : prev))
    }, [])

    useEffect(() => {
      if (!isActive) {
        topRef.current?.setNativeProps({ style: { width: 0, left: 0 } })
        return
      }
      lyricAnimDriver.register(entryIdRef.current, topRef, lineTime, total, tailRef, tailInnerRef)
      if (textWidth > 0) {
        lyricAnimDriver.updateLayout(entryIdRef.current, textWidth, 0)
      }
      return () => {
        lyricAnimDriver.unregister(entryIdRef.current)
      }
    }, [isActive, lineTime, total, textWidth])

    useEffect(() => {
      lyricAnimDriver.updateParams(entryIdRef.current, lineTime, total)
    }, [lineTime, total])

    const sharedStyle: TextStyle = {
      textAlign,
      fontWeight: fontWeight as TextStyle['fontWeight'],
      lineHeight,
      minHeight: lineHeight,
      textAlignVertical: 'top',
      includeFontPadding: false,
      fontFamily,
    }

    const clipWidth = textWidth > 0 ? textWidth : 99999

    return (
      <View style={{ position: 'relative', alignSelf: containerAlign }}>
        {debugOverlay && textWidth > 0 && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 0,
              width: textWidth,
              backgroundColor: 'rgba(255,0,0,0.30)',
            }}
          />
        )}
        <Text
          size={size}
          color={unplayedColor}
          style={[sharedStyle, isActive && textWidth > 0 ? { opacity: 0 } : null]}
          textBreakStrategy="simple"
          onLayout={handleTextLayout}
        >
          {text}
        </Text>
        <View
          ref={topRef}
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 0,
            overflow: 'hidden',
            backgroundColor: debugOverlay ? 'rgba(0,255,0,0.30)' : undefined,
          }}
        >
          <Text
            size={size}
            color={playedColor}
            style={[sharedStyle, { width: clipWidth }]}
            textBreakStrategy="simple"
            numberOfLines={1}
            ellipsizeMode="clip"
          >
            {text}
          </Text>
        </View>
        {isActive ? (
          <View
            ref={tailRef}
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              right: 0,
              overflow: 'hidden',
              backgroundColor: debugOverlay ? 'rgba(0,0,255,0.25)' : undefined,
            }}
          >
            <View
              ref={tailInnerRef}
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: clipWidth,
              }}
            >
              <Text
                size={size}
                color={unplayedColor}
                style={[sharedStyle, { width: clipWidth }]}
                textBreakStrategy="simple"
                numberOfLines={1}
                ellipsizeMode="clip"
              >
                {text}
              </Text>
            </View>
          </View>
        ) : null}
      </View>
    )
  }
)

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

const MeasuredLyricWord = ({
  text,
  words,
  lineTime,
  unplayedColor: idleColor,
  playedColor,
  size,
  textAlign,
  fontWeight = '400',
  lineHeight,
  numberOfLines,
  isActive = false,
  total,
  scrollWhenOverflow = false,
  style,
  allowDissolve = false,
  dissolveAt,
  freezeAt,
  readOpacity,
  holdReadColor = false,
  preservePlayed = false,
}: LyricWordProps) => {
  const unplayedColor = preservePlayed && freezeAt == null ? playedColor : idleColor
  const [boxWidth, setBoxWidth] = useState(0)
  const [textLines, setTextLines] = useState<TextLine[]>([])
  const [measured, setMeasured] = useState(false)
  const [textWidth, setTextWidth] = useState(0)
  const [singleLineWidth, setSingleLineWidth] = useState(0)
  const lyricPosition = getCurrentPositionMsShared()
  const measureTextRef = useRef('')
  const [keepHighlight, setKeepHighlight] = useState(isActive)
  const wasActiveRef = useRef(isActive)
  const highlightOpacity = useSharedValue(isActive || preservePlayed ? 1 : 0)
  useEffect(() => {
    if (preservePlayed) {
      wasActiveRef.current = true
      setKeepHighlight(true)
      highlightOpacity.value = 1
      return
    }
    if (isActive) {
      wasActiveRef.current = true
      setKeepHighlight(true)
      highlightOpacity.value = 1
      return
    }
    if (wasActiveRef.current) {
      wasActiveRef.current = false
      highlightOpacity.value = withTiming(0, {
        duration: 180,
        easing: Easing.out(Easing.cubic),
      })
      const timer = setTimeout(() => setKeepHighlight(false), 200)
      return () => clearTimeout(timer)
    }
    setKeepHighlight(false)
  }, [isActive, highlightOpacity, preservePlayed])
  const showHighlight = isActive || keepHighlight || preservePlayed
  const playedOpacity = useDerivedValue(() => highlightOpacity.value * (readOpacity?.value ?? 1))
  const usedPlayedColor = showHighlight ? playedColor : unplayedColor
  const dissolveEffect = !!useSettingValue('player.lyricDissolveEffect')
  const fontFamily = useLyricFontFamily()
  const [postActive, setPostActive] = useState(false)

  useEffect(() => {
    if (isActive || preservePlayed) {
      setPostActive(true)
      return
    }
    const timer = setTimeout(() => setPostActive(false), 1100)
    return () => clearTimeout(timer)
  }, [isActive, preservePlayed])

  const handleWrapLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    const w = nativeEvent.layout.width
    if (w <= 0) return
    setBoxWidth((prev) => (Math.abs(prev - w) > WIDTH_EPSILON ? w : prev))
  }, [])

  const singleLineKey = `${text}|${size}|${fontWeight}|${fontFamily ?? ''}`
  useEffect(() => {
    setSingleLineWidth(0)
    if (scrollWhenOverflow) setTextWidth(0)
  }, [singleLineKey, scrollWhenOverflow])

  const handleSingleLineTextLayout = useCallback(
    (e: NativeSyntheticEvent<TextLayoutEventData>) => {
      const w = e.nativeEvent.lines[0]?.width ?? 0
      if (w <= 0) return
      setSingleLineWidth((prev) => {
        if (prev > 0 && Math.abs(w - (Math.ceil(prev) + 1)) < 1.5) return prev
        return Math.abs(prev - w) > 0.5 ? w : prev
      })
    },
    []
  )

  useLayoutEffect(() => {
    if (scrollWhenOverflow || numberOfLines === 1) {
      setTextLines([{ text, start: 0, end: text.length }])
      setMeasured(true)
      measureTextRef.current = text
      return
    }
    if (boxWidth > 0) {
      const cached = measurementCache.get(
        `${text}:${size}:${fontWeight}:${fontFamily ?? ''}:${Math.round(boxWidth)}`
      )
      if (cached) {
        setTextLines(cached)
        setMeasured(true)
        measureTextRef.current = text
        return
      }
    }
    setTextLines([])
    setMeasured(false)
    measureTextRef.current = ''
  }, [text, size, fontWeight, fontFamily, boxWidth, numberOfLines, scrollWhenOverflow])

  const handleTextLayout = (e: NativeSyntheticEvent<TextLayoutEventData>) => {
    if (measureTextRef.current === text) return
    const reported = e.nativeEvent.lines
    if (!reported.length) return
    let cursor = 0
    const raw = reported.map((line) => {
      const start = cursor
      cursor += line.text.length
      return { text: line.text.replace(/\s+$/, ''), start, end: cursor, width: line.width }
    })
    const reportedLength = raw[raw.length - 1].end
    const lines =
      reportedLength === text.length
        ? raw
        : raw.map((line) => {
            const ratio = text.length / Math.max(1, reportedLength)
            const start = Math.round(line.start * ratio)
            const end = Math.round(line.end * ratio)
            return { ...line, start, end, text: text.slice(start, end).replace(/\s+$/, '') }
          })
    if (scrollWhenOverflow) setTextWidth(lines[0]?.width ?? 0)
    if (boxWidth > 0) {
      measurementCache.set(
        `${text}:${size}:${fontWeight}:${fontFamily ?? ''}:${Math.round(boxWidth)}`,
        lines
      )
    }
    setTextLines(lines)
    setMeasured(true)
    measureTextRef.current = text
  }

  const handleScrollWidthLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width
    if (w <= 0) return
    setTextWidth((prev) => (Math.abs(prev - w) > WIDTH_EPSILON ? w : prev))
  }, [])

  const wordRanges = useMemo(() => {
    let pos = 0
    return (words || []).map((w) => {
      const start = pos
      pos += w.text.length
      return { start, end: pos, word: w }
    })
  }, [words])

  const totalCharCount = wordRanges.length ? wordRanges[wordRanges.length - 1].end : 0
  const isWordsForThisText = totalCharCount > 0 && words != null && words.length > 0
  const wholeTotal = words?.length
    ? words[words.length - 1].startTime + words[words.length - 1].time
    : 4000

  const charStartMs = useMemo(() => {
    if (!isWordsForThisText || !words?.length) return null
    const arr: number[] = []
    let prevStart = 0
    for (const w of words) {
      const len = w.text.length
      if (!len) continue
      for (let i = 0; i < len; i++) {
        const time = Math.max(prevStart, w.startTime + (i / len) * w.time)
        prevStart = time
        arr.push(time)
      }
    }
    return arr.length ? arr : null
  }, [words, isWordsForThisText])

  const skiaLines = useMemo(() => {
    if (!charStartMs) return null
    return textLines.map((line) => {
      const chars = charStartMs
        .slice(line.start, line.start + line.text.length)
        .map((t) => t + lineTime)
      let lineEnd = 0
      for (const r of wordRanges) {
        if (r.end > line.start && r.start < line.end && r.end > r.start) {
          const fraction = (Math.min(line.end, r.end) - r.start) / (r.end - r.start)
          lineEnd = Math.max(lineEnd, r.word.startTime + r.word.time * fraction)
        }
      }
      const lastChar = chars.length ? chars[chars.length - 1] : 0
      return { chars, lineEnd: Math.max(lineEnd + lineTime, lastChar) }
    })
  }, [textLines, wordRanges, charStartMs, lineTime])

  const scrollX = useDerivedValue(() => {
    if (!scrollWhenOverflow || !isActive) return 0
    if (boxWidth <= 0 || textWidth <= boxWidth) return 0
    const distance = textWidth - boxWidth
    const fitFrac = Math.min(0.98, boxWidth / textWidth)
    const lineTotal = total ?? wholeTotal ?? 4000
    const relMs = lyricPosition.value - lineTime
    const scrollStartMs = fitFrac * lineTotal
    const scrollEndMs = lineTotal - 200
    const sp = Math.max(
      0,
      Math.min(1, (relMs - scrollStartMs) / Math.max(1, scrollEndMs - scrollStartMs))
    )
    return -distance * sp
  }, [scrollWhenOverflow, isActive, textWidth, boxWidth, lineTime, total, wholeTotal])

  const scrollStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: scrollX.value }],
  }))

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
    textShadowRadius: 0,
    textShadowColor: 'transparent',
    textAlign,
    fontWeight: fontWeight as TextStyle['fontWeight'],
    lineHeight,
    includeFontPadding: false,
    fontFamily,
  }

  const scrollJustify: 'flex-start' | 'center' | 'flex-end' =
    textWidth > 0 && !(boxWidth > 0 && textWidth > boxWidth)
      ? textAlign === 'center'
        ? 'center'
        : textAlign === 'right'
          ? 'flex-end'
          : 'flex-start'
      : 'flex-start'

  const isStale = measured && measureTextRef.current !== text

  const renderScrollLine = () => {
    const skia = skiaLines?.[0]
    if (showHighlight && skia && skia.chars.length === text.length && skia.lineEnd > 0) {
      const fallback = (
        <KaraokeLine
          text={text}
          chars={skia.chars}
          freezeAt={freezeAt}
          lineEnd={skia.lineEnd}
          unplayedColor={unplayedColor}
          playedColor={playedColor}
          size={size}
          textAlign={textAlign}
          fontWeight={fontWeight}
          lineHeight={lineHeight}
          rnWidth={singleLineWidth > 0 ? singleLineWidth : textWidth}
          highlightOpacity={playedOpacity}
        />
      )
      const fontSize = setSpText(size)
      const line = scrollWhenOverflow && words?.length && textWidth > 0 ? (
        <QueWordLine
          singleLine
          words={words}
          lineTime={lineTime}
          nextLineTime={freezeAt == null ? dissolveAt || Infinity : freezeAt + 0.001}
          width={textWidth}
          fontSize={fontSize}
          lineHeight={lineHeight ?? Math.ceil(fontSize * 1.3)}
          textAlign={textAlign ?? 'left'}
          fontWeight={fontWeight === '700' ? '700' : '400'}
          playedColor={playedColor}
          unplayedColor={unplayedColor}
          keepPlayed={preservePlayed || holdReadColor}
          holdReadColor={holdReadColor}
          readOpacity={readOpacity}
          fallback={fallback}
        />
      ) : fallback
      if (dissolveEffect) {
        return withDissolve(
          line,
          text,
          resolveEnd(skia.lineEnd, lineTime + (total ?? wholeTotal ?? 4000)),
          'scroll-line'
        )
      }
      return line
    }
    if (words?.length) {
      return (
        <LineWord
          text={text}
          words={null}
          lineTime={lineTime}
          total={total ?? wholeTotal ?? 4000}
          unplayedColor={unplayedColor}
          playedColor={usedPlayedColor}
          size={size}
          textAlign={textAlign}
          fontWeight={fontWeight}
          lineHeight={lineHeight}
          clipMode={true}
          isActive={showHighlight && !preservePlayed}
        />
      )
    }
    return (
      <Text
        size={size}
        color={usedPlayedColor}
        style={[sharedStyle, { width: textWidth > 0 ? textWidth : 99999 }]}
        textBreakStrategy="simple"
        numberOfLines={1}
        ellipsizeMode="clip"
      >
        {text}
      </Text>
    )
  }

  const resolveEnd = (skiaEnd: number | undefined, fallback: number) =>
    skiaEnd && skiaEnd > lineTime + 300 ? skiaEnd : fallback

  const withDissolve = (node: ReactNode, text: string, endMs: number, key: string) => {
    const dissolveEnd = dissolveAt && dissolveAt > lineTime ? dissolveAt : endMs
    if (!allowDissolve || !dissolveEffect || dissolveEnd <= 0) return node
    if (!isActive && !preservePlayed && !postActive) return node
    return (
      <LyricDissolve
        key={`${key}-${dissolveEnd}-${text}`}
        text={text}
        lineEnd={dissolveEnd}
        size={size}
        lineHeight={lineHeight ?? size * 1.3}
        color={playedColor}
        textAlign={textAlign}
        fontWeight={fontWeight}
        fontFamily={fontFamily}
      >
        {node}
      </LyricDissolve>
    )
  }

  if (numberOfLines === 1 && !scrollWhenOverflow) {
    return (
      <View onLayout={handleWrapLayout}>
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, top: 0, opacity: 0, width: 99999 }}
        >
          <Text
            key={singleLineKey}
            size={size}
            style={sharedStyle}
            textBreakStrategy="simple"
            numberOfLines={1}
            onTextLayout={handleSingleLineTextLayout}
          >
            {text}
          </Text>
        </View>
        {withDissolve(
          renderScrollLine(),
          text,
          resolveEnd(skiaLines?.[0]?.lineEnd, lineTime + (total ?? wholeTotal ?? 4000)),
          'scroll'
        )}
      </View>
    )
  }

  const renderLine = (line: TextLine, i: number) => {
    const skia = skiaLines?.[i]
    const endMs = resolveEnd(
      skia?.lineEnd,
      lineTime + lineRanges[i].lineStartTime + lineRanges[i].total
    )
    if (showHighlight && skia && skia.chars.length === line.text.length && skia.lineEnd > 0) {
      return withDissolve(
        <KaraokeLine
          key={i}
          text={line.text}
          chars={skia.chars}
          lineEnd={skia.lineEnd}
          unplayedColor={unplayedColor}
          playedColor={playedColor}
          size={size}
          textAlign={textAlign}
          fontWeight={fontWeight}
          lineHeight={lineHeight}
          rnWidth={line.width}
          highlightOpacity={playedOpacity}
        />,
        line.text,
        endMs,
        `line-${i}`
      )
    }
    return withDissolve(
      <LineWord
        key={i}
        text={line.text}
        words={null}
        lineTime={lineTime + lineRanges[i].lineStartTime}
        total={lineRanges[i].total}
        unplayedColor={unplayedColor}
        playedColor={usedPlayedColor}
        size={size}
        textAlign={textAlign}
        fontWeight={fontWeight}
        lineHeight={lineHeight}
        clipMode={true}
        isActive={showHighlight && !preservePlayed}
      />,
      line.text,
      endMs,
      `line-${i}`
    )
  }

  return (
    <View
      onLayout={handleWrapLayout}
      style={[scrollWhenOverflow ? { width: '100%' } : null, style]}
    >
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
              key={`${text}|${size}|${fontWeight}|${fontFamily ?? ''}`}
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
              {textLines.length > 0 ? (
                <View style={{ width: textWidth > 0 ? textWidth : 99999 }}>
                  {renderScrollLine()}
                </View>
              ) : (
                <Text
                  size={size}
                  color={unplayedColor}
                  style={[sharedStyle, { width: textWidth > 0 ? textWidth : 99999 }]}
                  textBreakStrategy="simple"
                  numberOfLines={1}
                  ellipsizeMode="clip"
                >
                  {text}
                </Text>
              )}
            </Animated.View>
          </View>
        </>
      ) : !measured || isStale ? (
        <>
          <Text size={size} color={unplayedColor} style={sharedStyle} textBreakStrategy="simple">
            {text}
          </Text>
          <View
            key={`m-${Math.round(boxWidth)}`}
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
      ) : textLines.length > 0 ? (
        textLines.map((line, i) => renderLine(line, i))
      ) : (
        <LineWord
          text={text}
          words={null}
          lineTime={lineTime}
          total={total ?? wholeTotal}
          unplayedColor={unplayedColor}
          playedColor={usedPlayedColor}
          size={size}
          textAlign={textAlign}
          fontWeight={fontWeight}
          lineHeight={lineHeight}
          isActive={showHighlight && !preservePlayed}
        />
      )}
    </View>
  )
}

const LyricWordEntry = (props: LyricWordProps) => <MeasuredLyricWord {...props} />

export default memo(LyricWordEntry)
