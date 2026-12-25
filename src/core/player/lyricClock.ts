import { makeMutable, useFrameCallback, type SharedValue } from 'react-native-reanimated'

const positionShared = makeMutable(0)
const basePosition = makeMutable(0)
const baseTime = makeMutable(0)
const rateShared = makeMutable(1)
const playingShared = makeMutable(false)

export function getCurrentPositionMsShared(): SharedValue<number> {
  return positionShared
}

const SYNC_DRIFT_TOLERANCE_MS = 150

const startClock = (positionMs: number, rate: number) => {
  const now = Date.now()
  basePosition.value = positionMs
  baseTime.value = now
  rateShared.value = rate
  playingShared.value = true
  positionShared.value = positionMs
}

export function stopLyricClock(positionMs: number) {
  const now = Date.now()
  basePosition.value = positionMs
  baseTime.value = now
  playingShared.value = false
  positionShared.value = positionMs
}

export function forceResyncLyricClock(positionMs: number, isPlay: boolean, rate: number) {
  if (!isPlay) {
    stopLyricClock(positionMs)
    return
  }
  startClock(positionMs, rate)
}

export function syncLyricClock(positionMs: number, isPlay: boolean, rate: number) {
  if (!isPlay) {
    stopLyricClock(positionMs)
    return
  }
  if (!playingShared.value) {
    startClock(positionMs, rate)
    return
  }
  const now = Date.now()
  const current = basePosition.value + (now - baseTime.value) * rateShared.value
  const drift = positionMs - current
  if (Math.abs(drift) > SYNC_DRIFT_TOLERANCE_MS) {
    startClock(positionMs, rate)
    return
  }
  if (drift === 0 && Math.abs(rate - rateShared.value) < 0.001) return
  basePosition.value += drift / 4
  baseTime.value = now
  rateShared.value = rate
}

export function tickLyricClock() {
  'worklet'
  if (!playingShared.value) return
  const now = Date.now()
  positionShared.value = basePosition.value + (now - baseTime.value) * rateShared.value
}

export function useLyricClockTicker() {
  useFrameCallback(() => {
    'worklet'
    tickLyricClock()
  })
}
