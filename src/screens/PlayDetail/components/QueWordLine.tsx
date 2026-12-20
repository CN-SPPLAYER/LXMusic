import { memo, useMemo } from 'react'
import { PixelRatio } from 'react-native'
import {
  Canvas,
  ImageShader,
  Rect,
  Shader,
  Skia,
  type Uniforms,
} from '@shopify/react-native-skia'
import {
  Easing,
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import { useQueTypeface } from '@/core/queLyricFont'
import { getQueWordImage, measureQueWordWidth } from '@/core/queWordImage'
import { parseColor, toCssRgba } from '@/utils/color'
import type { Word } from '@/plugins/lyric'
import KaraokeLine from './KaraokeLyric'

interface QueWordLineProps {
  text: string
  words: Word[]
  lineTime: number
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
  playbackRate: number
}

interface LaidWord extends Word {
  x: number
  y: number
  w: number
}

const WORD_AHEAD_MS = 150

const FILL_SKSL = `
uniform shader word;
uniform float originX;
uniform float originY;
uniform float itemWidthPx;
uniform float fillPx;
uniform float softnessPx;
uniform float unsungAlpha;
uniform float progressOpacity;
uniform float yOffset;
uniform float4 unsungColor;
uniform float4 progressColor;

half4 main(float2 p) {
  float2 local = p - float2(originX, originY + yOffset);
  half4 c = word.eval(local);
  if (c.a < 1.0 / 255.0) {
    return half4(0.0);
  }
  float soft = max(softnessPx, 1.0);
  float m = smoothstep(fillPx - soft, fillPx, p.x - originX);
  float da = c.a * unsungAlpha;
  half4 dimmed = half4(unsungColor.rgb * da, da);
  half4 progress = half4(progressColor.rgb * c.a, c.a);
  return mix(dimmed, progress, progressOpacity * (1.0 - m));
}
`

let fillEffect: ReturnType<typeof Skia.RuntimeEffect.Make> | null | undefined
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

const toRgba = (color: string): number[] => {
  const rgb = parseColor(color)
  return [rgb.r / 255, rgb.g / 255, rgb.b / 255, 1]
}

interface QueWordItemProps {
  item: LaidWord
  lineTime: number
  lineHeight: number
  image: NonNullable<ReturnType<typeof getQueWordImage>>
  effect: NonNullable<ReturnType<typeof Skia.RuntimeEffect.Make>>
  isCurrent: boolean
  flowActive: boolean
  opacityAnime: SharedValue<number>
  playedRgba: number[]
  unplayedRgba: number[]
  playbackRate: number
}

const QueWordItem = memo(
  ({
    item,
    lineTime,
    lineHeight,
    image,
    effect,
    isCurrent,
    flowActive,
    opacityAnime,
    playedRgba,
    unplayedRgba,
    playbackRate,
  }: QueWordItemProps) => {
    const position = getCurrentPositionMsShared()
    const translateY = useSharedValue(0)
    const progress = useSharedValue(0)
    const wordWidth = Math.max(item.w, 1)
    const startMs = lineTime + item.startTime
    const wordDuration = Math.max(1, item.time / Math.max(0.1, playbackRate))
    const fullWidth = wordWidth + 16

    useAnimatedReaction(
      () => flowActive && position.value + WORD_AHEAD_MS > startMs,
      (active, prev) => {
        if (active === prev) return
        if (active) {
          const elapsed = Math.max(0, position.value + WORD_AHEAD_MS - startMs)
          const done = Math.min(1, elapsed / wordDuration)
          const startFill = done * fullWidth
          progress.value = startFill
          if (done < 1) {
            progress.value = withTiming(fullWidth, {
              duration: Math.max(1, wordDuration * (1 - done) * (fullWidth / wordWidth)),
              easing: Easing.linear,
            })
          }
        } else {
          progress.value = withTiming(0, { duration: 160 })
        }
      },
      [flowActive, startMs, wordDuration, fullWidth, wordWidth]
    )

    useAnimatedReaction(
      () => isCurrent && position.value + WORD_AHEAD_MS > startMs,
      (active, prev) => {
        if (active === prev) return
        if (active) {
          translateY.value = withTiming(-3, {
            duration: 240 + item.time * 10,
            easing: Easing.out(Easing.exp),
          })
        } else {
          translateY.value = withTiming(0, {
            duration: 640,
            easing: Easing.inOut(Easing.cubic),
          })
        }
      },
      [isCurrent, startMs, item.time]
    )

    const uniforms = useDerivedValue(() => ({
      originX: item.x,
      originY: item.y,
      itemWidthPx: wordWidth,
      fillPx: progress.value,
      softnessPx: 16,
      unsungAlpha: isCurrent ? 0.4 : 0.26,
      progressOpacity: opacityAnime.value,
      yOffset: translateY.value,
      unsungColor: unplayedRgba,
      progressColor: playedRgba,
    }))

    return (
      <Rect x={item.x} y={item.y} width={wordWidth} height={lineHeight}>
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
    text,
    words,
    lineTime,
    width,
    fontSize,
    fontSizeSp,
    lineHeight,
    textAlign,
    fontWeight,
    isCurrent,
    flowActive,
    opacityAnime,
    playedColor,
    unplayedColor,
    playbackRate,
  }: QueWordLineProps) => {
    const bold = fontWeight === '700'
    const { typeface, fontKey } = useQueTypeface(bold)
    const fontScale = PixelRatio.getFontScale()
    const glyphSize = fontSize * fontScale
    const glyphHeight = lineHeight * fontScale
    const dpr = PixelRatio.get()

    const charData = useMemo(() => {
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

    const layout = useMemo(() => {
      if (!typeface || width <= 0 || !words.length) return null
      const items: LaidWord[] = []
      const rows: Array<{ start: number; end: number; width: number }> = []
      let cursorX = 0
      let rowStart = 0
      let row = 0
      for (const word of words) {
        let wordWidth = measureQueWordWidth(word.text, glyphSize, typeface, bold)
        if (wordWidth <= 0 && word.text.trim() === '') {
          wordWidth = measureQueWordWidth(' ', glyphSize, typeface, bold)
        }
        if (cursorX > 0 && cursorX + wordWidth > width) {
          rows.push({ start: rowStart, end: items.length, width: cursorX })
          cursorX = 0
          row++
          rowStart = items.length
        }
        items.push({ ...word, x: cursorX, y: row * glyphHeight, w: wordWidth })
        cursorX += wordWidth
      }
      rows.push({ start: rowStart, end: items.length, width: cursorX })
      for (const rowInfo of rows) {
        const offset =
          textAlign === 'center'
            ? (width - rowInfo.width) / 2
            : textAlign === 'right'
              ? width - rowInfo.width
              : 0
        const safeOffset = Math.max(0, offset)
        for (let i = rowInfo.start; i < rowInfo.end; i++) {
          items[i].x += safeOffset
        }
      }
      return { items, height: (row + 1) * glyphHeight }
    }, [words, width, glyphSize, glyphHeight, textAlign, typeface, bold])

    const effect = getFillEffect()
    const wordImages = useMemo(() => {
      if (!typeface || !layout) return null
      const list = layout.items.map((item) =>
        getQueWordImage(item.text, glyphSize, glyphHeight, typeface, fontKey, bold, dpr)
      )
      return list.every(Boolean) ? (list as NonNullable<ReturnType<typeof getQueWordImage>>[]) : null
    }, [typeface, layout, glyphSize, glyphHeight, fontKey, bold, dpr])
    const playedRgba = useMemo(() => toRgba(playedColor), [playedColor])
    const unplayedRgba = useMemo(() => toRgba(unplayedColor), [unplayedColor])
    const fallbackUnplayedColor = useMemo(
      () => toCssRgba(parseColor(unplayedColor), isCurrent ? 0.4 : 0.26),
      [unplayedColor, isCurrent]
    )

    if (!charData) return null

    if (!typeface || !layout || !effect || !wordImages) {
      return (
        <KaraokeLine
          text={text}
          chars={charData.chars}
          lineEnd={charData.lineEnd}
          unplayedColor={fallbackUnplayedColor}
          playedColor={playedColor}
          size={fontSizeSp}
          textAlign={textAlign}
          fontWeight={fontWeight}
          lineHeight={lineHeight}
          highlightOpacity={opacityAnime}
          skipMeasure
          aheadMs={WORD_AHEAD_MS}
        />
      )
    }

    return (
      <Canvas style={{ width, height: layout.height }}>
        {layout.items.map((item, index) => (
          <QueWordItem
            key={`${index}-${item.text}-${item.startTime}`}
            item={item}
            lineTime={lineTime}
            lineHeight={glyphHeight}
            image={wordImages[index]}
            effect={effect}
            isCurrent={isCurrent}
            flowActive={flowActive}
            opacityAnime={opacityAnime}
            playedRgba={playedRgba}
            unplayedRgba={unplayedRgba}
            playbackRate={playbackRate}
          />
        ))}
      </Canvas>
    )
  }
)

export default QueWordLine
