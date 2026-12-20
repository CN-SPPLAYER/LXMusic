import { memo, useMemo } from 'react'
import { PixelRatio, View } from 'react-native'
import {
  Canvas,
  ImageShader,
  Rect,
  Shader,
  Skia,
  type Uniforms,
} from '@shopify/react-native-skia'
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import { useQueTypeface } from '@/core/queLyricFont'
import { getQueWordImage, measureQueWordWidth } from '@/core/queWordImage'
import { parseColor } from '@/utils/color'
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
  float pa = c.a * progressOpacity;
  half4 dimmed = half4(unsungColor.rgb * da, da);
  half4 progress = half4(progressColor.rgb * pa, pa);
  return mix(dimmed, progress, 1.0 - m);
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
  isCurrent: boolean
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
    isCurrent,
    opacityAnime,
    playedRgba,
    unplayedRgba,
    playbackRate,
  }: QueWordItemProps) => {
    const position = getCurrentPositionMsShared()
    const dpr = PixelRatio.get()
    const image = useMemo(
      () => getQueWordImage(item.text, fontSize, lineHeight, typeface, fontKey, dpr),
      [item.text, fontSize, lineHeight, typeface, fontKey, dpr]
    )
    const effect = getFillEffect()
    const translateY = useSharedValue(0)
    const progress = useSharedValue(0)
    const wordWidth = Math.max(item.w, 1)
    const startMs = lineTime + item.startTime

    useAnimatedReaction(
      () => isCurrent && position.value + WORD_AHEAD_MS > startMs,
      (active, prev) => {
        if (active === prev) return
        if (active) {
          translateY.value = withTiming(-3, {
            duration: 240 + item.time * 10,
            easing: Easing.out(Easing.exp),
          })
          progress.value = withTiming(wordWidth + 16, {
            duration: Math.max(
              1,
              (item.time / Math.max(0.1, playbackRate)) * ((wordWidth + 16) / wordWidth)
            ),
            easing: Easing.linear,
          })
        } else {
          translateY.value = withTiming(0, {
            duration: 640,
            easing: Easing.inOut(Easing.cubic),
          })
          progress.value = withTiming(0, { duration: 160 })
        }
      },
      [isCurrent, startMs, item.time, wordWidth, playbackRate]
    )

    const uniforms = useDerivedValue(() => ({
      itemWidthPx: wordWidth,
      fillPx: progress.value,
      softnessPx: 16,
      unsungAlpha: 0.26 + opacityAnime.value * 0.14,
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
    opacityAnime,
    playedColor,
    unplayedColor,
    playbackRate,
  }: QueWordLineProps) => {
    const { typeface, fontKey } = useQueTypeface(fontWeight === '700')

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
        let wordWidth = measureQueWordWidth(word.text, fontSize, typeface)
        if (wordWidth <= 0 && word.text.trim() === '') {
          wordWidth = measureQueWordWidth(' ', fontSize, typeface)
        }
        if (cursorX > 0 && cursorX + wordWidth > width) {
          rows.push({ start: rowStart, end: items.length, width: cursorX })
          cursorX = 0
          row++
          rowStart = items.length
        }
        items.push({ ...word, x: cursorX, y: row * lineHeight, w: wordWidth })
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
      return { items, height: (row + 1) * lineHeight }
    }, [words, width, fontSize, lineHeight, textAlign, typeface])

    const effect = getFillEffect()
    const playedRgba = useMemo(() => toRgba(playedColor), [playedColor])
    const unplayedRgba = useMemo(() => toRgba(unplayedColor), [unplayedColor])
    const opacityStyle = useAnimatedStyle(() => ({
      opacity: 0.26 + opacityAnime.value * 0.74,
    }))

    if (!charData) return null

    if (!typeface || !layout || !effect) {
      return (
        <Animated.View style={opacityStyle}>
          <KaraokeLine
            text={text}
            chars={charData.chars}
            lineEnd={charData.lineEnd}
            unplayedColor={unplayedColor}
            playedColor={playedColor}
            size={fontSizeSp}
            textAlign={textAlign}
            fontWeight={fontWeight}
            lineHeight={lineHeight}
            highlightOpacity={opacityAnime}
            skipMeasure
            aheadMs={WORD_AHEAD_MS}
          />
        </Animated.View>
      )
    }

    return (
      <Animated.View style={opacityStyle}>
        <View style={{ width, height: layout.height }}>
          {layout.items.map((item, index) => (
            <QueWordItem
              key={`${index}-${item.text}-${item.startTime}`}
              item={item}
              lineTime={lineTime}
              fontSize={fontSize}
              lineHeight={lineHeight}
              typeface={typeface}
              fontKey={fontKey}
              isCurrent={isCurrent}
              opacityAnime={opacityAnime}
              playedRgba={playedRgba}
              unplayedRgba={unplayedRgba}
              playbackRate={playbackRate}
            />
          ))}
        </View>
      </Animated.View>
    )
  }
)

export default QueWordLine
