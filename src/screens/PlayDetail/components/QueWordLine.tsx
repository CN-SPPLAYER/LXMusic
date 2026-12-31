import { memo, useMemo, type ReactElement } from 'react'
import { PixelRatio } from 'react-native'
import {
  Canvas,
  ImageShader,
  Rect,
  Shader,
  Skia,
  type SkImage,
  type SkRuntimeEffect,
  type Uniforms,
} from '@shopify/react-native-skia'
import { useDerivedValue } from 'react-native-reanimated'
import { wordProgress } from '@/core/player/lyricTimeline'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import { useQueTypeface } from '@/core/queLyricFont'
import { getQueWordImage, measureQueWordWidth } from '@/core/queWordImage'
import { parseColor } from '@/utils/color'
import type { Word } from '@/plugins/lyric'

interface QueWordLineProps {
  words: Word[]
  lineTime: number
  nextLineTime: number
  fallback: ReactElement
  singleLine?: boolean
  width: number
  fontSize: number
  lineHeight: number
  textAlign: 'left' | 'center' | 'right'
  fontWeight: '700' | '400'
  isCurrent: boolean
  playedColor: string
  unplayedColor: string
}

interface LaidWord extends Word {
  x: number
  y: number
  w: number
}

const SOFTNESS = 16
const LIFT_PX = -3
const LIFT_PAD = 6

const FILL_SKSL = `
uniform shader word;
uniform float originX;
uniform float originY;
uniform float fillPx;
uniform float softnessPx;
uniform float unsungAlpha;
uniform float progressOpacity;
uniform float4 unsungColor;
uniform float4 progressColor;

half4 main(float2 p) {
  float2 local = p - float2(originX, originY);
  half4 c = word.eval(local);
  if (c.a < 1.0 / 255.0) {
    return half4(0.0);
  }
  float soft = max(softnessPx, 1.0);
  float m = smoothstep(fillPx - soft, fillPx, p.x - originX);
  float da = c.a * unsungAlpha * unsungColor.a;
  half4 dimmed = half4(unsungColor.rgb * da, da);
  float pa = progressColor.a * c.a;
  half4 progress = half4(progressColor.rgb * pa, pa);
  return mix(dimmed, progress, progressOpacity * (1.0 - m));
}
`

let fillEffect: SkRuntimeEffect | null | undefined
const getFillEffect = () => {
  if (fillEffect === undefined) {
    try {
      fillEffect = Skia.RuntimeEffect.Make(FILL_SKSL)
    } catch {
      fillEffect = null
    }
  }
  return fillEffect
}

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

const toRgba = (color: string): number[] => {
  const rgb = parseColor(color)
  return [rgb.r / 255, rgb.g / 255, rgb.b / 255, parseColorAlpha(color)]
}

const computeLiftOffset = (
  now: number,
  startMs: number,
  liftDuration: number,
  isCurrent: boolean
) => {
  'worklet'
  if (!isCurrent) return 0
  const elapsed = now - startMs
  if (elapsed <= 0) return 0
  const liftT = Math.min(1, elapsed / liftDuration)
  return LIFT_PX * (liftT >= 1 ? 1 : 1 - Math.pow(2, -10 * liftT))
}

interface QueWordItemProps {
  item: LaidWord
  lineTime: number
  lineHeight: number
  image: { image: SkImage; width: number; height: number }
  effect: SkRuntimeEffect
  isCurrent: boolean
  nextLineTime: number
  playedRgba: number[]
  unplayedRgba: number[]
}

const QueWordItem = memo(
  ({
    item,
    lineTime,
    lineHeight,
    image,
    effect,
    isCurrent,
    nextLineTime,
    playedRgba,
    unplayedRgba,
  }: QueWordItemProps) => {
    const position = getCurrentPositionMsShared()
    const wordWidth = Math.max(item.w, 1)
    const fullWidth = wordWidth + SOFTNESS
    const startMs = lineTime + item.startTime
    const wordDuration = item.time
    const liftDuration = 240 + item.time * 10

    const y = useDerivedValue(() => {
      if (!isCurrent) return item.y
      const now = position.value
      return item.y + computeLiftOffset(now, startMs, liftDuration, now < nextLineTime)
    }, [item.y, startMs, liftDuration, isCurrent, nextLineTime])

    const uniforms = useDerivedValue(() => {
      const progress = wordProgress(isCurrent,
        isCurrent ? position.value : 0, startMs, wordDuration, nextLineTime
      )
      return {
        originX: item.x,
        originY: y.value,
        fillPx: progress * fullWidth,
        softnessPx: SOFTNESS,
        unsungAlpha: isCurrent ? 0.4 : 0.26,
        progressOpacity: progress > 0 ? 1 : 0,
        unsungColor: unplayedRgba,
        progressColor: playedRgba,
      }
    }, [
      item.x,
      fullWidth,
      startMs,
      wordDuration,
      isCurrent,
      nextLineTime,
      y,
      playedRgba,
      unplayedRgba,
    ])

    return (
      <Rect x={item.x} y={y} width={wordWidth} height={lineHeight}>
        <Shader source={effect} uniforms={uniforms as unknown as Uniforms}>
          <ImageShader
            image={image.image}
            tx="clamp"
            ty="clamp"
            fit="fill"
            rect={{ x: 0, y: 0, width: wordWidth, height: lineHeight }}
          />
        </Shader>
      </Rect>
    )
  }
)

const QueWordLine = memo(
  ({
    words,
    lineTime,
    nextLineTime,
    singleLine = false,
    fallback,
    width,
    fontSize,
    lineHeight,
    textAlign,
    fontWeight,
    isCurrent,
    playedColor,
    unplayedColor,
  }: QueWordLineProps) => {
    const bold = fontWeight === '700'
    const { typeface, fontKey } = useQueTypeface(bold)
    const dpr = PixelRatio.get()

    const layout = useMemo(() => {
      if (!typeface || width <= 0 || !words.length) return null
      const items: LaidWord[] = []
      const rows: Array<{ start: number; end: number; width: number }> = []
      let cursorX = 0
      let rowStart = 0
      let row = 0
      for (const word of words) {
        let wordWidth = measureQueWordWidth(word.text, fontSize, typeface, bold)
        if (wordWidth <= 0) wordWidth = measureQueWordWidth(' ', fontSize, typeface, bold)
        if (wordWidth <= 0) wordWidth = fontSize * 0.3
        if (!singleLine && wordWidth > width) return null
        if (!singleLine && cursorX > 0 && cursorX + wordWidth > width) {
          rows.push({ start: rowStart, end: items.length, width: cursorX })
          cursorX = 0
          row++
          rowStart = items.length
        }
        items.push({ ...word, x: cursorX, y: row * lineHeight + LIFT_PAD, w: wordWidth })
        cursorX += wordWidth
      }
      rows.push({ start: rowStart, end: items.length, width: cursorX })
      for (const rowInfo of rows) {
        const offset =
          textAlign === 'center'
            ? Math.max(0, (width - rowInfo.width) / 2)
            : textAlign === 'right'
              ? Math.max(0, width - rowInfo.width)
              : 0
        for (let i = rowInfo.start; i < rowInfo.end; i++) {
          items[i].x += offset
        }
      }
      return {
        items,
        height: (row + 1) * lineHeight + LIFT_PAD,
        width: singleLine ? Math.max(width, cursorX) : width,
      }
    }, [words, width, fontSize, lineHeight, textAlign, typeface, bold, singleLine])

    const effect = getFillEffect()

    const wordImages = useMemo(() => {
      if (!typeface || !layout) return null
      const list: Array<{ image: SkImage; width: number; height: number }> = []
      for (const item of layout.items) {
        const img = getQueWordImage(item.text, fontSize, lineHeight, typeface, fontKey, bold, dpr)
        if (!img) return null
        list.push(img)
      }
      return list
    }, [typeface, layout, fontSize, lineHeight, fontKey, bold, dpr])

    const playedRgba = useMemo(() => toRgba(playedColor), [playedColor])
    const unplayedRgba = useMemo(() => toRgba(unplayedColor), [unplayedColor])

    if (!layout || !effect || !wordImages) return fallback

    return (
      <Canvas style={{ width: layout.width, height: layout.height, marginTop: -LIFT_PAD }}>
        {layout.items.map((item, index) => (
          <QueWordItem
            key={`${index}-${item.text}-${item.startTime}`}
            item={item}
            lineTime={lineTime}
            lineHeight={lineHeight}
            image={wordImages[index]}
            effect={effect}
            isCurrent={isCurrent}
            nextLineTime={nextLineTime}
            playedRgba={playedRgba}
            unplayedRgba={unplayedRgba}
          />
        ))}
      </Canvas>
    )
  }
)

export default QueWordLine
