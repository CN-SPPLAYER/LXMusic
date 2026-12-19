import { memo, useEffect, useMemo } from 'react'
import { PixelRatio, StyleSheet, View } from 'react-native'
import {
  Canvas,
  Group,
  ImageShader,
  Rect,
  Shader,
  Skia,
  type SkTypeface,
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
import { getQueWordImage, measureQueWordWidth } from '@/core/queWordImage'
import { QUE_LYRIC_FILL_SKSL } from '@/core/queShaders'
import { parseColor } from '@/utils/color'
import type { Word } from '@/plugins/lyric'

interface LaidWord extends Word {
  x: number
  y: number
  w: number
}

interface QueWordLineProps {
  words: Word[]
  lineTime: number
  width: number
  fontSize: number
  lineHeight: number
  textAlign: 'left' | 'center' | 'right'
  typeface: SkTypeface | null
  fontKey: string
  isCurrent: boolean
  opacityAnime: SharedValue<number>
  playedColor: string
  unplayedColor: string
  playbackRate: number
}

let fillEffect: ReturnType<typeof Skia.RuntimeEffect.Make> | null | undefined
const getFillEffect = () => {
  if (fillEffect === undefined) {
    try {
      fillEffect = Skia.RuntimeEffect.Make(QUE_LYRIC_FILL_SKSL)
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
  typeface: SkTypeface | null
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
    const startMs = lineTime + item.startTime
    const wordWidth = Math.max(item.w, 1)

    useAnimatedReaction(
      () => isCurrent && position.value > startMs,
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

    useEffect(() => {
      if (isCurrent) return
      translateY.value = withTiming(0, {
        duration: 640,
        easing: Easing.inOut(Easing.cubic),
      })
    }, [isCurrent, translateY])

    const uniforms = useDerivedValue(() => {
      const nowPosition = position.value - startMs
      const duration = Math.max(1, item.time / Math.max(0.1, playbackRate))
      const fill = nowPosition > 0 ? Math.min(1, nowPosition / duration) * (wordWidth + 16) : 0
      const op = opacityAnime.value
      return {
        itemWidthPx: wordWidth,
        fillPx: fill,
        softnessPx: 16,
        unsungAlpha: 0.26 + op * 0.14,
        progressOpacity: op,
        yOffset: translateY.value,
        unsungColor: unplayedRgba,
        progressColor: playedRgba,
      }
    }, [startMs, item.time, wordWidth, playbackRate, playedRgba, unplayedRgba])

    if (!image || !effect) return null

    return (
      <Group transform={[{ translateX: item.x }, { translateY: item.y }]}>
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
      </Group>
    )
  }
)

const QueWordLine = memo(
  ({
    words,
    lineTime,
    width,
    fontSize,
    lineHeight,
    textAlign,
    typeface,
    fontKey,
    isCurrent,
    opacityAnime,
    playedColor,
    unplayedColor,
    playbackRate,
  }: QueWordLineProps) => {
    const layout = useMemo(() => {
      if (width <= 0 || !words.length) return { items: [] as LaidWord[], height: lineHeight }
      const items: LaidWord[] = []
      const rows: { start: number; end: number; width: number }[] = []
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

    if (!layout.items.length || !effect) {
      return <View style={{ height: lineHeight }} />
    }

    return (
      <View style={{ width, height: layout.height }}>
        <Canvas style={{ width, height: layout.height }}>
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
        </Canvas>
      </View>
    )
  }
)

export default QueWordLine
