import { memo, useCallback, useMemo, useState } from 'react'
import {
  Text as RNText,
  View,
  type NativeSyntheticEvent,
  type TextLayoutEventData,
} from 'react-native'
import type { SharedValue } from 'react-native-reanimated'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import { useLyricFontFamily } from '@/core/lyricFont'
import { useQueTypeface } from '@/core/queLyricFont'
import type { Word } from '@/plugins/lyric'
import SkiaWordLine from './SkiaWordLine'

interface QueWordLineProps {
  text: string
  words: Word[]
  lineTime: number
  nextLineTime?: number
  nextWords?: Word[] | null
  width: number
  fontSize: number
  fontSizeSp: number
  lineHeight: number
  textAlign: 'left' | 'center' | 'right'
  fontWeight: '700' | '400'
  isCurrent: boolean
  flowActive: boolean
  opacityAnime: SharedValue<number>
  playedColor: string
  unplayedColor: string
  textColor: string
  playbackRate: number
}

interface TextLine {
  text: string
  start: number
  end: number
  width: number
}

const QueWordLine = memo(
  ({text,
    words,
    lineTime,
    width,
    fontSize,
    lineHeight,
    textAlign,
    fontWeight,
    isCurrent,
    playedColor,
    unplayedColor,
  }: QueWordLineProps) => {
    const fontFamily = useLyricFontFamily()
    const { typeface } = useQueTypeface(fontWeight === '700')
    const layoutKey = `${text}|${width}|${fontSize}|${lineHeight}|${fontWeight}|${fontFamily}`
    const [layout, setLayout] = useState<{ key: string; lines: TextLine[] }>({
      key: '',
      lines: [],
    })

    const charStartMs = useMemo(() => {
      if (!words.length) return []
      const times: number[] = []
      let prevStart = 0
      for (const word of words) {
        const length = word.text.length
        if (!length) continue
        for (let i = 0; i < length; i++) {
          const time = Math.max(prevStart, word.startTime + (i / length) * word.time)
          prevStart = time
          times.push(time + lineTime)
        }
      }
      return times
    }, [words, lineTime])

    const wordRanges = useMemo(() => {
      let pos = 0
      return words.map((word) => {
        const start = pos
        pos += word.text.length
        return { start, end: pos, word }
      })
    }, [words])

    const handleTextLayout = useCallback(
      (event: NativeSyntheticEvent<TextLayoutEventData>) => {
        const reported = event.nativeEvent.lines
        if (!reported.length) return
        let cursor = 0
        const raw = reported.map((line) => {
          const start = cursor
          cursor += line.text.length
          const trimmed = line.text.replace(/\s+$/, '')
          return { text: trimmed, start, end: start + trimmed.length, width: line.width }
        })
        const reportedLength = raw.length ? raw[raw.length - 1].start + reported[raw.length - 1].text.length : 0
        const lines =
          reportedLength === text.length
            ? raw
            : raw.map((line) => {
                const ratio = text.length / Math.max(1, reportedLength)
                const start = Math.round(line.start * ratio)
                const end = Math.round(line.end * ratio)
                const trimmed = text.slice(start, end).replace(/\s+$/, '')
                return { text: trimmed, start, end: start + trimmed.length, width: line.width }
              })
        setLayout({ key: layoutKey, lines })
      },
      [layoutKey, text]
    )

    const lines = layout.key === layoutKey ? layout.lines : null
    const baseOpacity = isCurrent ? 0.4 : 0.26

    return (
      <View style={{ width }}>
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, top: 0, width, opacity: 0 }}
        >
          <RNText
            key={layoutKey}
            style={{
              width,
              fontSize,
              lineHeight,
              fontWeight,
              fontFamily,
              includeFontPadding: false,
              textAlign,
            }}
            textBreakStrategy="simple"
            onTextLayout={handleTextLayout}
          >
            {text}
          </RNText>
        </View>
        {lines ? (
          lines.map((line, index) => {
            const chars = charStartMs.slice(line.start, line.end)
            let lineEnd = chars.length ? chars[chars.length - 1] + 1 : lineTime + 1
            for (const range of wordRanges) {
              if (range.end > line.start && range.start < line.end) {
                lineEnd = Math.max(lineEnd, lineTime + range.word.startTime + range.word.time)
              }
            }
            return (
              <SkiaWordLine
                key={index}
                text={line.text}
                charStartMs={chars}
                lineEndTime={lineEnd}
                playedColor={playedColor}
                unplayedColor={unplayedColor}
                fontSize={fontSize}
                fontWeight={fontWeight}
                lineHeight={lineHeight}
                textAlign={textAlign}
                isActive
                rnWidth={line.width}
                fallbackWidth={line.width}
                fontFamily={fontFamily}
                typeface={typeface}
                baseOpacity={baseOpacity}
                aheadMs={120}
              />
            )
          })
        ) : (
          <RNText
            style={{
              width,
              fontSize,
              lineHeight,
              fontWeight,
              fontFamily,
              includeFontPadding: false,
              textAlign,
              color:
                getCurrentPositionMsShared().value + 120 >= lineTime
                  ? playedColor
                  : unplayedColor,
              opacity: baseOpacity,
            }}
            textBreakStrategy="simple"
          >
            {text}
          </RNText>
        )}
      </View>
    )
  }
)

export default QueWordLine
