import {
  makeMutable,
  cancelAnimation,
  withTiming,
  Easing,
  type SharedValue,
} from 'react-native-reanimated'

let currentPositionMsShared: SharedValue<number> | null = null

export function getCurrentPositionMsShared(): SharedValue<number> {
  if (!currentPositionMsShared) {
    currentPositionMsShared = makeMutable(0)
  }
  return currentPositionMsShared
}

const CLOCK_RUNWAY_MS = 60_000
const CLOCK_SNAP_DRIFT_MS = 150
const CLOCK_DEADBAND_MS = 0

let isClockRunning = false
let clockRate = 1

const startClock = (positionMs: number, rate: number) => {
  const positionShared = getCurrentPositionMsShared()
  cancelAnimation(positionShared)
  positionShared.value = positionMs
  positionShared.value = withTiming(positionMs + CLOCK_RUNWAY_MS * rate, {
    duration: CLOCK_RUNWAY_MS,
    easing: Easing.linear,
  })
  isClockRunning = true
  clockRate = rate
}

export function stopLyricClock(positionMs: number) {
  const positionShared = getCurrentPositionMsShared()
  cancelAnimation(positionShared)
  positionShared.value = positionMs
  isClockRunning = false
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
  if (!isClockRunning) {
    startClock(positionMs, rate)
    return
  }

  const positionShared = getCurrentPositionMsShared()
  const current = positionShared.value
  const drift = positionMs - current
  if (Math.abs(drift) > CLOCK_SNAP_DRIFT_MS) {
    startClock(positionMs, rate)
    return
  }

  const rateChanged = Math.abs(rate - clockRate) > 0.001
  if (Math.abs(drift) <= CLOCK_DEADBAND_MS && !rateChanged) return

  const corrected = current + drift / 4
  positionShared.value = corrected
  positionShared.value = withTiming(corrected + CLOCK_RUNWAY_MS * rate, {
    duration: CLOCK_RUNWAY_MS,
    easing: Easing.linear,
  })
  clockRate = rate
}
