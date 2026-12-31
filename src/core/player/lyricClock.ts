import { makeMutable, runOnUI, useFrameCallback, type SharedValue } from 'react-native-reanimated'
import {
  IDLE_LYRIC_CLOCK,
  lyricClockPositionAt,
  normalizeLyricPlaybackRate,
  resetLyricClockSnapshot,
  syncLyricClockSnapshot,
  type LyricClockSnapshot,
} from './lyricClockCore'

const positionShared = makeMutable(0)
const clockState = makeMutable<LyricClockSnapshot>(IDLE_LYRIC_CLOCK)
const clockGen = makeMutable(0)
let jsGen = 0
let shadowPlaying = false
let shadowRate = 1

const applyReset = (next: LyricClockSnapshot, gen: number) => {
  'worklet'
  if (gen < clockGen.value) return
  clockGen.value = gen
  clockState.value = next
  positionShared.value = next.positionMs
}

const commitSnapshot = (next: LyricClockSnapshot) => {
  shadowPlaying = next.playing
  shadowRate = next.rate
  jsGen += 1
  const gen = jsGen
  positionShared.value = next.positionMs
  runOnUI(applyReset)(next, gen)
}

const applyPlaybackSync = (
  targetMs: number,
  rate: number,
  sampledAt: number,
  gen: number
) => {
  'worklet'
  if (gen !== clockGen.value) return
  const current = clockState.value
  if (!current.playing) return
  const now = Date.now()
  const elapsed = Math.max(0, now - sampledAt)
  const projectedTarget = targetMs + elapsed * rate
  const next = syncLyricClockSnapshot(current, projectedTarget, true, rate, now)
  if (next === current) return
  clockState.value = next
}

const freezeLyricClock = (gen: number) => {
  'worklet'
  if (gen < clockGen.value) return
  const current = clockState.value
  if (!current.playing) return
  const now = Date.now()
  const positionMs = lyricClockPositionAt(current, now)
  clockState.value = {
    positionMs,
    anchorMs: now,
    rate: current.rate,
    speedScale: 1,
    playing: false,
  }
  positionShared.value = positionMs
}

export function getCurrentPositionMsShared(): SharedValue<number> {
  return positionShared
}

export function resetLyricClock(positionMs: number, isPlay: boolean, rate: number) {
  const next = resetLyricClockSnapshot(positionMs, isPlay, rate, Date.now())
  commitSnapshot(next)
  positionShared.value = next.positionMs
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
  if (!shadowPlaying) {
    resetLyricClock(positionMs, true, rate)
    return
  }
  const sampledAt = Date.now()
  shadowRate = normalizeLyricPlaybackRate(rate)
  runOnUI(applyPlaybackSync)(positionMs, shadowRate, sampledAt, jsGen)
}

export function tickLyricClock() {
  'worklet'
  const snapshot = clockState.value
  if (!snapshot.playing) {
    if (positionShared.value !== snapshot.positionMs) positionShared.value = snapshot.positionMs
    return
  }
  const now = Date.now()
  if (now < snapshot.anchorMs) return
  positionShared.value = lyricClockPositionAt(snapshot, now)
}

export function useLyricClockTicker() {
  useFrameCallback(() => {
    'worklet'
    tickLyricClock()
  })
}
