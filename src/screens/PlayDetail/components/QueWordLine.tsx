import { memo, useMemo } from 'react'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import type { Word } from '@/plugins/lyric'
import KaraokeLine from './KaraokeLyric'

interface QueWordLineProps {
  text: string
  words: Word[]
  lineTime: number
  fontSizeSp: number
  lineHeight: number
  textAlign: 'left' | 'center' | 'right'
  fontWeight: '700' | '400'
  isCurrent: boolean
  opacityAnime: SharedValue<number>
  playedColor: string
  unplayedColor: string
  playbackRate: number
}

const QueWordLine = memo(
  ({
    text,
    words,
    lineTime,
    fontSizeSp,
    lineHeight,
    textAlign,
    fontWeight,
    opacityAnime,
    playedColor,
    unplayedColor,
    playbackRate,
  }: QueWordLineProps) => {
    const data = useMemo(() => {
      const glyphs = Array.from(text)
      const chars: number[] = []
      for (const word of words) {
        const wordGlyphs = Array.from(word.text)
        if (wordGlyphs.length === 0) continue
        const start = lineTime + word.startTime
        const duration = Math.max(1, word.time / Math.max(0.1, playbackRate))
        for (let i = 0; i < wordGlyphs.length; i++) {
          chars.push(start + (i / wordGlyphs.length) * duration)
        }
      }
      if (chars.length !== glyphs.length) return null
      const last = words[words.length - 1]
      const lineEnd = last
        ? lineTime + last.startTime + last.time / Math.max(0.1, playbackRate)
        : lineTime + 4000
      return { chars, lineEnd }
    }, [text, words, lineTime, playbackRate])

    const opacityStyle = useAnimatedStyle(() => ({
      opacity: 0.26 + opacityAnime.value * 0.74,
    }))

    if (!data) return null

    return (
      <Animated.View style={opacityStyle}>
        <KaraokeLine
          text={text}
          chars={data.chars}
          lineEnd={data.lineEnd}
          unplayedColor={unplayedColor}
          playedColor={playedColor}
          size={fontSizeSp}
          textAlign={textAlign}
          fontWeight={fontWeight}
          lineHeight={lineHeight}
          highlightOpacity={opacityAnime}
          skipMeasure
          aheadMs={150}
        />
      </Animated.View>
    )
  }
)

export default QueWordLine
