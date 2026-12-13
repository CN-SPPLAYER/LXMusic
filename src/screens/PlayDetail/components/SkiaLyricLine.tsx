import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { View, type LayoutChangeEvent } from 'react-native'
import {
  Canvas,
  Circle,
  FontStyle,
  Group,
  Skia,
  Text as SkiaText,
  type SkFont,
  type SkTypeface,
} from '@shopify/react-native-skia'
import { useDerivedValue } from 'react-native-reanimated'
import Text from '@/components/common/Text'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import { setSpText } from '@/utils/pixelRatio'

interface SkiaLyricLineProps {
  text: string
  chars: number[]
  lineEnd: number
  unplayedColor: string
  playedColor: string
  size: number
  lineHeight: number
  textAlign?: 'left' | 'center' | 'right'
  fontPath?: string
  fontFamily?: string
}

const PARTICLE_LIFE_MS = 420
const CHAR_FADE_MS = 260
const PARTICLE_COUNT = 3

const measure = (font: SkFont, value: string) => {
  try {
    const target = font as unknown as {
      measureText?: (input: string) => number | { width: number }
      getTextWidth?: (input: string) => number
    }
    const measured = target.measureText?.(value)
    if (typeof measured === 'number') return measured
    if (measured) return measured.width
    return target.getTextWidth?.(value) ?? 0
  } catch {
    return 0
  }
}

const SkiaParticle = memo(
  ({
    x,
    baseline,
    releaseMs,
    size,
    color,
    clock,
    index,
    particle,
  }: {
    x: number
    baseline: number
    releaseMs: number
    size: number
    color: string
    clock: ReturnType<typeof getCurrentPositionMsShared>
    index: number
    particle: number
  }) => {
    const seed = (index + 1) * 31 + (particle + 1) * 17
    const dx = ((seed % 11) - 5) * (size * 0.12)
    const dy = -size * (0.35 + (seed % 7) / 10)
    const progress = useDerivedValue(
      () => (clock.value - releaseMs) / PARTICLE_LIFE_MS
    )
    const cx = useDerivedValue(() => {
      const t = progress.value
      if (t <= 0 || t >= 1) return x
      return x + dx * t
    })
    const cy = useDerivedValue(() => {
      const t = progress.value
      if (t <= 0 || t >= 1) return baseline
      return baseline + dy * t + size * 0.6 * t * t
    })
    const opacity = useDerivedValue(() => {
      const t = progress.value
      if (t <= 0 || t >= 1) return 0
      return 1 - t
    })
    return (
      <Circle
        cx={cx}
        cy={cy}
        r={Math.max(1, size * 0.055)}
        color={color}
        opacity={opacity}
      />
    )
  }
)

const SkiaChar = memo(
  ({
    char,
    x,
    baseline,
    startMs,
    durMs,
    font,
    size,
    unplayedColor,
    playedColor,
    clock,
    index,
  }: {
    char: string
    x: number
    baseline: number
    startMs: number
    durMs: number
    font: SkFont
    size: number
    unplayedColor: string
    playedColor: string
    clock: ReturnType<typeof getCurrentPositionMsShared>
    index: number
  }) => {
    const unplayedOpacity = useDerivedValue(() => {
      const elapsed = clock.value - startMs
      if (elapsed <= 0) return 1
      return Math.max(0, 1 - elapsed / Math.max(1, durMs))
    })
    const playedOpacity = useDerivedValue(() => {
      const elapsed = clock.value - startMs
      if (elapsed <= 0) return 0
      const on = Math.min(1, elapsed / Math.max(1, durMs))
      const after = clock.value - (startMs + durMs)
      const fade = after <= 0 ? 1 : Math.max(0, 1 - after / CHAR_FADE_MS)
      return on * fade
    })
    return (
      <Group>
        <Group opacity={unplayedOpacity}>
          <SkiaText x={x} y={baseline} text={char} font={font} color={unplayedColor} />
        </Group>
        <Group opacity={playedOpacity}>
          <SkiaText x={x} y={baseline} text={char} font={font} color={playedColor} />
        </Group>
        {Array.from({ length: PARTICLE_COUNT }, (_, particle) => (
          <SkiaParticle
            key={particle}
            x={x}
            baseline={baseline}
            releaseMs={startMs + durMs}
            size={size}
            color={playedColor}
            clock={clock}
            index={index}
            particle={particle}
          />
        ))}
      </Group>
    )
  }
)

const SkiaLyricLine = memo(
  ({
    text,
    chars,
    lineEnd,
    unplayedColor,
    playedColor,
    size,
    lineHeight,
    textAlign,
    fontPath,
    fontFamily,
  }: SkiaLyricLineProps) => {
    const clock = getCurrentPositionMsShared()
    const [typeface, setTypeface] = useState<SkTypeface | null>(null)
    const [boxWidth, setBoxWidth] = useState(0)

    useEffect(() => {
      if (!fontPath) {
        setTypeface(null)
        return
      }
      let cancelled = false
      Skia.Data.fromURI(`file://${fontPath}`)
        .then((data) => {
          if (cancelled) return
          setTypeface(Skia.Typeface.MakeFreeTypeFaceFromData(data))
        })
        .catch(() => {
          if (!cancelled) setTypeface(null)
        })
      return () => {
        cancelled = true
      }
    }, [fontPath])

    const fontSize = useMemo(() => setSpText(size), [size])
    const systemTypeface = useMemo(() => {
      try {
        return Skia.FontMgr.System().matchFamilyStyle('sans-serif', FontStyle.Normal)
      } catch {
        return null
      }
    }, [])
    const font = useMemo(() => {
      try {
        const face = typeface ?? systemTypeface
        if (!face) return null
        return Skia.Font(face, fontSize)
      } catch {
        return null
      }
    }, [typeface, systemTypeface, fontSize])

    const baseline = useMemo(() => {
      if (!font) return fontSize
      try {
        const metrics = font.getMetrics()
        return -metrics.ascent + Math.max(0, (lineHeight - fontSize * 1.3) / 2)
      } catch {
        return fontSize
      }
    }, [font, fontSize, lineHeight])

    const glyphs = useMemo(() => {
      const out: { char: string; index: number }[] = []
      let index = 0
      for (const char of text) {
        out.push({ char, index })
        index += char.length
      }
      return out
    }, [text])

    const advances = useMemo(
      () => (font ? glyphs.map((glyph) => measure(font, glyph.char)) : []),
      [glyphs, font]
    )
    const offsets = useMemo(() => {
      const out: number[] = []
      let sum = 0
      for (const advance of advances) {
        out.push(sum)
        sum += advance
      }
      return out
    }, [advances])
    const total = useMemo(() => advances.reduce((sum, advance) => sum + advance, 0), [advances])

    const handleLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
      const width = nativeEvent.layout.width
      if (width <= 0) return
      setBoxWidth((prev) => (Math.abs(prev - width) > 0.5 ? width : prev))
    }, [])

    const align =
      textAlign === 'center' ? 'center' : textAlign === 'right' ? 'flex-end' : 'flex-start'
    const startX =
      textAlign === 'center'
        ? (boxWidth - total) / 2
        : textAlign === 'right'
          ? boxWidth - total
          : 0

    if (!font || chars.length !== text.length || total <= 0) {
      return (
        <Text
          size={size}
          color={unplayedColor}
          numberOfLines={1}
          ellipsizeMode="clip"
          style={{ textAlign, lineHeight, includeFontPadding: false, fontFamily }}
        >
          {text}
        </Text>
      )
    }

    return (
      <View
        onLayout={handleLayout}
        pointerEvents="none"
        style={{ alignSelf: align, height: lineHeight, width: '100%' }}
      >
        {boxWidth > 0 ? (
          <Canvas style={{ width: boxWidth, height: lineHeight }}>
            {glyphs.map((glyph, index) => {
              const startMs = chars[glyph.index]
              const nextIndex = glyph.index + glyph.char.length
              const endMs = nextIndex < chars.length ? chars[nextIndex] : lineEnd
              return (
                <SkiaChar
                  key={index}
                  char={glyph.char}
                  x={startX + offsets[index]}
                  baseline={baseline}
                  startMs={startMs}
                  durMs={Math.max(1, endMs - startMs)}
                  font={font}
                  size={fontSize}
                  unplayedColor={unplayedColor}
                  playedColor={playedColor}
                  clock={clock}
                  index={glyph.index}
                />
              )
            })}
          </Canvas>
        ) : null}
      </View>
    )
  }
)

export default SkiaLyricLine
