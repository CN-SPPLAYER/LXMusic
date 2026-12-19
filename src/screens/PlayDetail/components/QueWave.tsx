import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { BlurMask, Canvas, Path, Skia } from '@shopify/react-native-skia'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { getPlayerSessionId } from '@/utils/audioFx'
import {
  acquireQueWave,
  isQueWaveSupported,
  queWaveEmitter,
  releaseQueWave,
} from '@/utils/nativeModules/queWave'
import { parseColor } from '@/utils/color'

const BANDS = 96
const WAVE_HEIGHT = 80
const WAVE_BOTTOM = 78
const WAVE_BLUR = 3
const WAVE_INTERVAL_MS = 50

const hsvToCss = (h: number, s: number, v: number, a: number) => {
  const i = Math.floor(h * 6)
  const f = h * 6 - i
  const p = v * (1 - s)
  const q = v * (1 - f * s)
  const t = v * (1 - (1 - f) * s)
  const mod = i % 6
  const [r, g, b] =
    mod === 0
      ? [v, t, p]
      : mod === 1
        ? [q, v, p]
        : mod === 2
          ? [p, v, t]
          : mod === 3
            ? [p, q, v]
            : mod === 4
              ? [t, p, v]
              : [v, p, q]
  return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`
}

const toWaveColor = (color: string) => {
  const { r, g, b } = parseColor(color)
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const delta = max - min
  let hue = 0
  if (delta > 0) {
    if (max === rn) hue = ((gn - bn) / delta) % 6
    else if (max === gn) hue = (bn - rn) / delta + 2
    else hue = (rn - gn) / delta + 4
    hue /= 6
    if (hue < 0) hue += 1
  }
  const sat = max === 0 ? 0 : delta / max
  const value = max * 0.5 + 0.5
  return hsvToCss(hue, sat, value, 0.7)
}

const QueWave = memo(({ active }: { active: boolean }) => {
  const enabled = useSettingValue('player.queWaveDisplay')
  const musicInfo = usePlayerMusicInfo()
  const theme = useTheme()
  const [bands, setBands] = useState<number[]>(() => new Array(BANDS).fill(0))
  const [width, setWidth] = useState(0)
  const lastUpdateRef = useRef(0)
  const supported = isQueWaveSupported()
  const musicId = musicInfo?.id ?? ''
  const color = useMemo(() => toWaveColor(theme['c-primary']), [theme])

  useEffect(() => {
    if (!enabled || !active || !supported) return
    let cancelled = false
    let acquired = false
    const subscription = queWaveEmitter?.addListener('QueWaveSpectrum', (data: number[]) => {
      if (!Array.isArray(data) || data.length !== BANDS) return
      const now = Date.now()
      if (now - lastUpdateRef.current < WAVE_INTERVAL_MS) return
      lastUpdateRef.current = now
      setBands(data)
    })
    const start = async () => {
      const sessionId = await getPlayerSessionId()
      if (cancelled || !sessionId || sessionId <= 0) return
      acquired = true
      await acquireQueWave(sessionId, BANDS)
      if (cancelled) acquired = false
    }
    void start()
    return () => {
      cancelled = true
      subscription?.remove()
      if (acquired) releaseQueWave()
    }
  }, [enabled, active, supported, musicId])

  const path = useMemo(() => {
    if (width <= 0) return null
    const barWidth = width / (BANDS - 1)
    const pathValue = Skia.Path.Make()
    pathValue.moveTo(0, WAVE_HEIGHT)
    for (let i = 0; i < BANDS - 1; i++) {
      const current = bands[i] ?? 0
      const next = bands[i + 1] ?? current
      const value = (current + next) / 2
      pathValue.lineTo((i + 0.5) * barWidth, WAVE_HEIGHT - value * WAVE_HEIGHT)
    }
    pathValue.lineTo(width, WAVE_HEIGHT)
    pathValue.close()
    return pathValue
  }, [bands, width])

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width
    if (nextWidth <= 0) return
    setWidth((prev) => (Math.abs(prev - nextWidth) < 0.5 ? prev : nextWidth))
  }

  if (!enabled) return null

  return (
    <View pointerEvents="none" style={styles.container} onLayout={handleLayout}>
      {path ? (
        <Canvas style={{ width, height: WAVE_HEIGHT }}>
          <Path path={path} color={color} style="fill">
            <BlurMask blur={WAVE_BLUR} style="normal" respectCTM />
          </Path>
        </Canvas>
      ) : null}
    </View>
  )
})

export default QueWave

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: WAVE_BOTTOM,
    height: WAVE_HEIGHT,
  },
})
