export interface LyricClockSnapshot {
  positionMs: number
  anchorMs: number
  rate: number
  speedScale: number
  playing: boolean
}

const MIN_PLAYBACK_RATE = 0.05
const SYNC_HORIZON_MS = 240
const MIN_SPEED_SCALE = 0.6
const MAX_SPEED_SCALE = 1.4
const MIN_SYNC_DRIFT_MS = 0.05
const MIN_RATE_DELTA = 0.0005
const MAX_LAG_RESYNC_MS = 200

export const IDLE_LYRIC_CLOCK: LyricClockSnapshot = {
  positionMs: 0,
  anchorMs: 0,
  rate: 1,
  speedScale: 1,
  playing: false,
}

export const normalizeLyricPlaybackRate = (rate: number) => {
  'worklet'
  if (!Number.isFinite(rate) || rate <= 0) return 1
  return Math.max(MIN_PLAYBACK_RATE, rate)
}

const normalizePosition = (positionMs: number) => {
  'worklet'
  if (!Number.isFinite(positionMs) || positionMs < 0) return 0
  return positionMs
}

export const lyricClockPositionAt = (snapshot: LyricClockSnapshot, nowMs: number): number => {
  'worklet'
  if (!snapshot.playing) return snapshot.positionMs
  const elapsed = Math.max(0, nowMs - snapshot.anchorMs)
  const correction = Math.min(elapsed, SYNC_HORIZON_MS) * (snapshot.speedScale - 1)
  return snapshot.positionMs + (elapsed + correction) * snapshot.rate
}

export const resetLyricClockSnapshot = (
  positionMs: number,
  isPlay: boolean,
  rate: number,
  nowMs: number
): LyricClockSnapshot => {
  'worklet'
  return {
    positionMs: normalizePosition(positionMs),
    anchorMs: nowMs,
    rate: normalizeLyricPlaybackRate(rate),
    speedScale: 1,
    playing: isPlay,
  }
}

export const syncLyricClockSnapshot = (
  snapshot: LyricClockSnapshot,
  targetMs: number,
  isPlay: boolean,
  rate: number,
  nowMs: number
): LyricClockSnapshot => {
  'worklet'
  const nextRate = normalizeLyricPlaybackRate(rate)
  if (!isPlay) return resetLyricClockSnapshot(targetMs, false, nextRate, nowMs)
  if (!snapshot.playing) return resetLyricClockSnapshot(targetMs, true, nextRate, nowMs)

  const current = lyricClockPositionAt(snapshot, nowMs)
  const drift = normalizePosition(targetMs) - current
  if (drift > MAX_LAG_RESYNC_MS) {
    return resetLyricClockSnapshot(targetMs, true, nextRate, nowMs)
  }
  if (
    Math.abs(drift) < MIN_SYNC_DRIFT_MS &&
    Math.abs(nextRate - snapshot.rate) < MIN_RATE_DELTA &&
    Math.abs(snapshot.speedScale - 1) < MIN_RATE_DELTA
  ) {
    return snapshot
  }

  const desiredRate = nextRate + drift / SYNC_HORIZON_MS
  const effectiveRate = Math.min(
    nextRate * MAX_SPEED_SCALE,
    Math.max(nextRate * MIN_SPEED_SCALE, desiredRate)
  )

  return {
    positionMs: current,
    anchorMs: nowMs,
    rate: nextRate,
    speedScale: effectiveRate / nextRate,
    playing: true,
  }
}
