import { makeMutable, runOnUI, useFrameCallback, type SharedValue } from 'react-native-reanimated'
import { LYRIC_AHEAD_MS } from './lyricTimeline'
import {
  IDLE_LYRIC_CLOCK,
  lyricClockPositionAt,
  normalizeLyricPlaybackRate,
  resetLyricClockSnapshot,
  syncLyricClockSnapshot,
  type LyricClockSnapshot,
} from './lyricClockCore'

const displayTime = (ms: number) => {
  'worklet'
  return ms + LYRIC_AHEAD_MS
}
const positionShared = makeMutable(0)
const clockState = makeMutable<LyricClockSnapshot>(IDLE_LYRIC_CLOCK)
const clockGen = makeMutable(0)
const resetVersion = makeMutable(0)
const pendingSync = makeMutable<{ targetMs: number; sampledAt: number } | null>(null)
const RESYNC_DRIFT_MS = 1500
const SYNC_TOLERANCE_MS = 100
let jsGen = 0
let shadowPlaying = false
let shadowRate = 1

const applyReset = (next: LyricClockSnapshot, gen: number) => {
  'worklet'
  if (gen < resetVersion.value) return
  resetVersion.value = gen
  clockGen.value += 1
  pendingSync.value = null
  clockState.value = next
  positionShared.value = !next.playing && !next.positionMs ? 0 : displayTime(next.positionMs)
}

const commitSnapshot = (next: LyricClockSnapshot) => {
  shadowPlaying = next.playing
  shadowRate = next.rate
  jsGen += 1
  const gen = jsGen
  runOnUI(applyReset)(next, gen)
}

const applyPlaybackSync = (
  targetMs: number,
  rate: number,
  sampledAt: number,
  gen: number
) => {
  'worklet'
  if (gen !== resetVersion.value) return
  const current = clockState.value
  const now = performance.now()
  const elapsed = Math.max(0, now - sampledAt)
  const projectedTarget = targetMs + elapsed * rate
  const drift = projectedTarget - lyricClockPositionAt(current, now)
  const previous = pendingSync.value
  if ((current.playing || current.positionMs > 0) && Math.abs(drift) >= RESYNC_DRIFT_MS) {
    if (previous) {
      const expected = (sampledAt - previous.sampledAt) * rate
      const progress = targetMs - previous.targetMs
      if (expected >= SYNC_TOLERANCE_MS && expected <= 600 && progress > 0 && Math.abs(progress - expected) <= SYNC_TOLERANCE_MS) {
        applyReset(resetLyricClockSnapshot(projectedTarget, true, rate, now), gen)
        return
      }
    }
    pendingSync.value = { targetMs, sampledAt }
  } else if (previous) {
    pendingSync.value = null
  }
  const next = syncLyricClockSnapshot(current, projectedTarget, true, rate, now)
  if (next === current) return
  clockState.value = next
}

const freezeLyricClock = (gen: number) => {
  'worklet'
  if (gen !== resetVersion.value) return
  pendingSync.value = null
  const current = clockState.value
  if (!current.playing) return
  const now = performance.now()
  const positionMs = Math.max(lyricClockPositionAt(current, now), positionShared.value - LYRIC_AHEAD_MS)
  clockState.value = {
    positionMs,
    anchorMs: now,
    rate: current.rate,
    speedScale: 1,
    playing: false,
  }
  positionShared.value = displayTime(positionMs)
}

export function getCurrentPositionMsShared(): SharedValue<number> {
  return positionShared
}

export const getLyricClockGeneration = (): Readonly<SharedValue<number>> => clockGen

export function resetLyricClock(positionMs: number, isPlay: boolean, rate: number) {
  const next = resetLyricClockSnapshot(positionMs, isPlay, rate, performance.now())
  commitSnapshot(next)
}

export function stopLyricClock(positionMs: number) {
  resetLyricClock(positionMs, false, shadowRate)
}

export function pauseLyricClock() {
  if (!shadowPlaying) return
  shadowPlaying = false
  runOnUI(freezeLyricClock)(jsGen)
}

export function forceResyncLyricClock(positionMs: number, isPlay: boolean, rate: number) {
  resetLyricClock(positionMs, isPlay, rate)
}

export function syncLyricClock(positionMs: number, isPlay: boolean, rate: number) {
  if (!isPlay) {
    if (shadowPlaying) pauseLyricClock()
    return
  }
  if (!Number.isFinite(positionMs)) return
  shadowPlaying = true
  const sampledAt = performance.now()
  shadowRate = normalizeLyricPlaybackRate(rate)
  runOnUI(applyPlaybackSync)(positionMs, shadowRate, sampledAt, jsGen)
}

export function tickLyricClock() {
  'worklet'
  const snapshot = clockState.value
  if (!snapshot.playing) {
    return
  }
  const now = performance.now()
  if (now < snapshot.anchorMs) return
  positionShared.value = Math.max(positionShared.value, displayTime(lyricClockPositionAt(snapshot, now)))
}

export function useLyricClockTicker() {
  useFrameCallback(() => {
    'worklet'
    tickLyricClock()
  })
}
