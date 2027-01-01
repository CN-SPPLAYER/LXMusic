import { memo } from 'react'
import type { SharedValue } from 'react-native-reanimated'
import { setSpText } from '@/utils/pixelRatio'
import SkiaWordLine from './SkiaWordLine'

interface KaraokeLineProps {
  text: string
  chars: number[]
  lineEnd: number
  size: number
  lineHeight?: number
  fontWeight?: string
  textAlign?: 'left' | 'center' | 'right'
  unplayedColor: string
  playedColor: string
  rnWidth?: number
  highlightOpacity?: SharedValue<number>
  skipMeasure?: boolean
  freezeAt?: number
  aheadMs?: number
}

const KaraokeLine = memo(
  ({
    text,
    chars,
    lineEnd,
    size,
    lineHeight,
    fontWeight = '400',
    textAlign,
    unplayedColor,
    playedColor,
    rnWidth = 0,
    highlightOpacity,
    freezeAt,
    aheadMs = 0,
  }: KaraokeLineProps) => {
    const fontSize = setSpText(size)
    const lineHeightPx = lineHeight ?? Math.round(fontSize * 1.3)
    return (
      <SkiaWordLine
        text={text}
        charStartMs={chars}
        lineEndTime={lineEnd}
        playedColor={playedColor}
        unplayedColor={unplayedColor}
        size={size}
        fontWeight={fontWeight}
        lineHeight={lineHeightPx}
        textAlign={textAlign}
        isActive
        rnWidth={rnWidth}
      />
    )
  }
)

export default KaraokeLine
