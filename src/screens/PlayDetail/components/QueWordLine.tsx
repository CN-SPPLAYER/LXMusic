import { memo, useEffect, useMemo } from 'react'
import { PixelRatio, View } from 'react-native'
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
  nextWords?: Word[] | null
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
uniform float itemWidthPx;
uniform float fillPx;
uniform float softnessPx;
uniform float unsungAlpha;
uniform float progressOpacity;
uniform float yOffset;
uniform float4 unsungColor;
uniform float4 progressColor;

half4 main(float2 p) {
  half4 c = word.eval(p - float2(0.0, yOffset));
  if (c.a < 1.0 / 255.0) {
    return half4(0.0);
  }
  float soft = max(softnessPx, 1.0);
  float m = smoothstep(fillPx - soft, fillPx, p.x);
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
  fontSize: number
  lineHeight: number
  typeface: ReturnType<typeof useQueTypeface>['typeface']
  fontKey: string
  bold: boolean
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
    fontSize,
    lineHeight,
    typeface,
    fontKey,
    bold,
    isCurrent,
    flowActive,
    opacityAnime,
    playedRgba,
    unplayedRgba,
    playbackRate,
  }: QueWordItemProps) => {
    const position = getCurrentPositionMsShared()
    const dpr = PixelRatio.get()
    const image = useMemo(
      () => getQueWordImage(item.text, fontSize, lineHeight, typeface, fontKey, bold, dpr),
      [item.text, fontSize, lineHeight, typeface, fontKey, bold, dpr]
    )
    const effect = getFillEffect()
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
      itemWidthPx: wordWidth,
      fillPx: progress.value,
      softnessPx: 16,
      unsungAlpha: isCurrent ? 0.4 : 0.26,
      progressOpacity: opacityAnime.value,
      yOffset: translateY.value,
      unsungColor: unplayedRgba,
      progressColor: playedRgba,
    }))

    if (!image || !effect) return null

    return (
      <Canvas
        style={{
          position: 'absolute',
          left: item.x,
          top: item.y,
          width: wordWidth,
          height: lineHeight,
        }}
      >
        <Rect x={0} y={0} width={wordWidth} height={lineHeight}>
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
      </Canvas>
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
    nextWords,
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

    useEffect(() => {
      if (!isCurrent || !typeface || !nextWords?.length) return
      const timer = setTimeout(() => {
        for (const word of nextWords) {
          if (!word.text) continue
          getQueWordImage(word.text, glyphSize, glyphHeight, typeface, fontKey, bold, dpr)
        }
      }, 0)
      return () => clearTimeout(timer)
    }, [isCurrent, typeface, fontKey, nextWords, glyphSize, glyphHeight, bold, dpr])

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
    const playedRgba = useMemo(() => toRgba(playedColor), [playedColor])
    const unplayedRgba = useMemo(() => toRgba(unplayedColor), [unplayedColor])
    const fallbackUnplayedColor = useMemo(
      () => toCssRgba(parseColor(unplayedColor), isCurrent ? 0.4 : 0.26),
      [unplayedColor, isCurrent]
    )

    if (!charData) return null

    if (!typeface || !layout || !effect) {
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
      <View style={{ width, height: layout.height }}>
        {layout.items.map((item, index) => (
          <QueWordItem
            key={`${index}-${item.text}-${item.startTime}`}
            item={item}
            lineTime={lineTime}
            fontSize={glyphSize}
            lineHeight={glyphHeight}
            typeface={typeface}
            fontKey={fontKey}
            bold={bold}
            isCurrent={isCurrent}
            flowActive={flowActive}
            opacityAnime={opacityAnime}
            playedRgba={playedRgba}
            unplayedRgba={unplayedRgba}
            playbackRate={playbackRate}
          />
        ))}
      </View>
    )
  }
)

export default QueWordLine
