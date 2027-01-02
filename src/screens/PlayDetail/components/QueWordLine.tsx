import { memo, useMemo, type ReactElement } from 'react'
import {
  Canvas,
  Text,
  LinearGradient,
  Skia,
  type SkFont,
} from '@shopify/react-native-skia'
import Animated, { useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated'
import { timedWordProgress, lyricReadOpacity } from '@/core/player/lyricTimeline'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import { useQueTypeface } from '@/core/queLyricFont'
import { parseColor } from '@/utils/color'
import type { Word } from '@/plugins/lyric'

interface QueWordLineProps {
  words: Word[]
  lineTime: number
  nextLineTime: number
  fallback: ReactElement
  singleLine?: boolean
  compact?: boolean
  animated?: boolean
  width: number
  fontSize: number
  lineHeight: number
  textAlign: 'left' | 'center' | 'right'
  fontWeight: '700' | '400'
  playedColor: string
  unplayedColor: string
  keepPlayed?: boolean
  holdReadColor?: boolean
  readOpacity?: Readonly<SharedValue<number>>
  positionMs?: Readonly<SharedValue<number>>
  scrollWhenOverflow?: boolean
  enableLift?: boolean
  unplayedAlpha?: number
}

interface LaidWord extends Word {
  x: number
  y: number
  w: number
}

const SKIA_NATIVE_TRUE = 1 as unknown as boolean
const SOFTNESS = 16
const LIFT_PX = -3
const LIFT_PAD = 6

const parseColorAlpha = (color: string): number => {
  const trimmed = color.trim()
  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1)
    if (hex.length === 8) {
      const alpha = parseInt(hex.slice(6, 8), 16)
      return Number.isNaN(alpha) ? 1 : alpha / 255
    }
    if (hex.length === 4) {
      const alpha = parseInt(hex[3] + hex[3], 16)
      return Number.isNaN(alpha) ? 1 : alpha / 255
    }
    return 1
  }
  const matched = trimmed.match(/rgba?\(([^)]+)\)/)
  if (!matched) return 1
  const parts = matched[1].split(',').map((part) => parseFloat(part))
  if (parts.length < 4 || Number.isNaN(parts[3])) return 1
  return Math.min(1, Math.max(0, parts[3]))
}

export const computeLiftOffset = (
  now: number,
  startMs: number,
  liftDuration: number,
  endMs: number
) => {
  'worklet'
  const elapsed = Math.min(now, endMs) - startMs
  if (elapsed <= 0) return 0
  const liftT = Math.min(1, elapsed / Math.max(1, liftDuration))
  const lift = LIFT_PX * (liftT >= 1 ? 1 : 1 - Math.pow(2, -10 * liftT))
  const reset = Math.max(0, Math.min(1, (now - endMs) / 640))
  const eased = reset < 0.5 ? 4 * reset ** 3 : 1 - (-2 * reset + 2) ** 3 / 2
  return reset >= 1 || !lift ? 0 : lift * (1 - eased)
}

interface QueWordItemProps {
  item: LaidWord
  lineTime: number
  font: SkFont
  nextLineTime: number
  colors: SharedValue<number[][]>
  position: Readonly<SharedValue<number>>
  readOpacity?: Readonly<SharedValue<number>>
  keepPlayed: boolean
  enableLift: boolean
}

const QueWordItem = memo(
  ({
    item,
    lineTime,
    font,
    nextLineTime,
    colors,
    position,
    readOpacity,
    keepPlayed,
    enableLift,
  }: QueWordItemProps) => {
    const wordWidth = Math.max(item.w, 1)
    const fullWidth = wordWidth + SOFTNESS
    const offset = item.startTime
    const startMs = lineTime + offset
    const wordDuration = item.time
    const liftDuration = Math.max(1, Math.min(240, item.time))

    const y = useDerivedValue(() => {
      if (!enableLift) return item.y
      const opacity = readOpacity?.value ?? 1
      if (opacity === 0) return item.y
      return item.y + opacity * computeLiftOffset(position.value, startMs, liftDuration, nextLineTime)
    }, [item.y, startMs, liftDuration, nextLineTime, enableLift, position, readOpacity])

    const edge = useDerivedValue(() => {
      const now = keepPlayed ? Math.min(position.value, nextLineTime - 0.001) : position.value
      const progress = timedWordProgress(now, lineTime, nextLineTime, offset, wordDuration)
      return item.x + progress * fullWidth
    }, [position, keepPlayed, item.x, fullWidth, lineTime, nextLineTime, offset, wordDuration])
    const start = useDerivedValue(() => ({ x: edge.value - SOFTNESS, y: 0 }))
    const end = useDerivedValue(() => ({ x: edge.value, y: 0 }))

    return (
      <Text text={item.text} font={font} x={item.x} y={y}>
        <LinearGradient start={start} end={end} colors={colors} />
      </Text>
    )
  }
)

const QueWordLine = memo(
  ({
    words,
    lineTime,
    nextLineTime,
    singleLine = false,
    compact = false,
    animated = true,
    fallback,
    width,
    fontSize,
    lineHeight,
    textAlign,
    fontWeight,
    playedColor,
    unplayedColor,
    keepPlayed = false,
    holdReadColor = false,
    readOpacity,
    positionMs,
    scrollWhenOverflow = false,
    enableLift = true,
    unplayedAlpha = 1,
  }: QueWordLineProps) => {
    const bold = fontWeight === '700'
    const { typeface, syntheticBold } = useQueTypeface(bold)

    const layout = useMemo(() => {
      if (!typeface || width <= 0 || !words.length) return null
      const font = Skia.Font(typeface, fontSize)
      font.setSubpixel(SKIA_NATIVE_TRUE)
      if (syntheticBold) font.setEmbolden(SKIA_NATIVE_TRUE)
      const { ascent, descent } = font.getMetrics()
      const baseline = (lineHeight - descent - ascent) / 2 + LIFT_PAD
      const items: LaidWord[] = []
      const rows: Array<{ start: number; end: number; width: number }> = []
      let cursorX = 0
      let rowStart = 0
      let row = 0
      const place = (word: Word, wordWidth: number) => {
        if (!singleLine && cursorX > 0 && cursorX + wordWidth > width) {
          rows.push({ start: rowStart, end: items.length, width: cursorX })
          cursorX = 0
          row++
          rowStart = items.length
        }
        items.push({ ...word, x: cursorX, y: row * lineHeight + baseline, w: wordWidth })
        cursorX += wordWidth
      }
      for (const word of words) {
        const advance = font.getTextWidth(word.text)
        if (!Number.isFinite(advance) || advance <= 0) return null
        if (singleLine || advance <= width) {
          place(word, advance)
          continue
        }
        let text = ''
        let span = 0
        let consumed = 0
        const flush = () => {
          const startTime = word.startTime + word.time * consumed / advance
          consumed += span
          place({ text, startTime, time: word.time * span / advance }, span)
          text = ''
          span = 0
        }
        for (const char of word.text) {
          const w = font.getTextWidth(char)
          if (!Number.isFinite(w) || w > width) return null
          if (span && span + w > width) flush()
          text += char
          span += w
        }
        if (span) flush()
      }
      rows.push({ start: rowStart, end: items.length, width: cursorX })
      const layoutWidth = compact ? Math.min(width, Math.ceil(rows.reduce((max, row) => Math.max(max, row.width), 0))) : width
      for (const rowInfo of rows) {
        const offset =
          textAlign === 'center'
            ? Math.max(0, (layoutWidth - rowInfo.width) / 2)
            : textAlign === 'right'
              ? Math.max(0, layoutWidth - rowInfo.width)
              : 0
        for (let i = rowInfo.start; i < rowInfo.end; i++) {
          items[i].x += offset
        }
      }
      return {
        font,
        items,
        height: (row + 1) * lineHeight + LIFT_PAD,
        width: singleLine ? Math.max(width, cursorX) : layoutWidth,
      }
    }, [words, width, fontSize, lineHeight, textAlign, typeface, syntheticBold, singleLine, compact])

    const position = positionMs ?? getCurrentPositionMsShared()
    const lastEnd = lineTime + words.reduce((end, word) => Math.max(end, word.startTime + word.time), 0)
    const scrollEnd = Math.min(nextLineTime, lastEnd)
    const scrollStyle = useAnimatedStyle(() => {
      if (!scrollWhenOverflow || !layout || layout.width <= width) {
        return { transform: [{ translateX: 0 }] }
      }
      const duration = Math.max(1, scrollEnd - lineTime)
      const start = Math.min(width / layout.width, 0.8) * duration
      const progress = Math.max(0, Math.min(1, (position.value - lineTime - start) / Math.max(1, duration - start)))
      return { transform: [{ translateX: -(layout.width - width) * progress }] }
    }, [scrollWhenOverflow, layout, width, lineTime, scrollEnd, position])

    const colors = useMemo(() => [playedColor, unplayedColor].map((color, index) => {
      const rgb = parseColor(color)
      return [rgb.r / 255, rgb.g / 255, rgb.b / 255, parseColorAlpha(color) * (index ? unplayedAlpha : 1)]
    }), [playedColor, unplayedColor, unplayedAlpha])
    const fadeStart = holdReadColor ? Infinity : Number.isFinite(nextLineTime) && nextLineTime - lastEnd > 2500 ? lastEnd : nextLineTime
    const fadedColors = useDerivedValue(() => {
      const opacity = readOpacity ? readOpacity.value : lyricReadOpacity(position.value, fadeStart)
      return [colors[0].map((channel, index) => colors[1][index] + (channel - colors[1][index]) * opacity), colors[1]]
    }, [position, fadeStart, colors, readOpacity])

    if (!layout) return fallback

    const scrolling = scrollWhenOverflow && layout.width > width
    const canvas = (
      <Canvas style={{ width: layout.width, height: layout.height, marginTop: scrolling ? 0 : -LIFT_PAD }}>
        {layout.items.map((item, index) => animated ? (
          <QueWordItem
            key={`${index}-${item.text}-${item.startTime}`}
            item={item}
            lineTime={lineTime}
            font={layout.font}
            nextLineTime={nextLineTime}
            colors={fadedColors}
            position={position}
            readOpacity={readOpacity}
            keepPlayed={keepPlayed}
            enableLift={enableLift}
          />
        ) : (
          <Text key={index} text={item.text} font={layout.font} x={item.x} y={item.y} color={unplayedColor} />
        ))}
      </Canvas>
    )

    if (!scrolling) return canvas

    return (
      <Animated.View style={[scrollStyle, { width: layout.width, height: layout.height, marginTop: -LIFT_PAD }]}>
        {canvas}
      </Animated.View>
    )
  }
)

export default QueWordLine
