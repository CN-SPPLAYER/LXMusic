export const LYRIC_LINE_AHEAD_MS = 0

export const wordProgress = (active: boolean, now: number, start: number, duration: number, end: number) => {
  'worklet'
  if (!active || now <= start || now >= end) return 0
  return Math.min(1, (now - start) / Math.max(1, duration))
}

export const timedWordProgress = (
  now: number, lineTime: number, nextLineTime: number, offset: number, duration: number
) => {
  'worklet'
  return wordProgress(now >= lineTime, now, lineTime + offset, duration, nextLineTime)
}

export const findLyricLineIndex = (times: number[], positionMs: number, aheadMs = 0) => {
  'worklet'
  const length = times.length
  if (!length) return 0
  const target = positionMs + aheadMs
  let low = 0
  let high = length - 1
  let index = -1
  while (low <= high) {
    const mid = (low + high) >> 1
    if (times[mid] <= target) {
      index = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return index < 0 ? 0 : index
}

export const activeLyricIndex = (times: number[], position: number, ahead = 0) => {
  'worklet'
  return !times.length || position + ahead < times[0] ? -1 : findLyricLineIndex(times, position, ahead)
}

export const lyricScrollOffset = (offsets: number[], index: number) =>
  index <= 0 ? 0 : Math.max(0, (offsets[index] ?? 0) - (offsets[0] ?? 0))

export const lyricSpring = (distance: number, strength: number) => {
  'worklet'
  return {
    delay: distance < -3 ? 0 : Math.min(11, distance + 4) ** 1.2 * 24,
    duration: 460 + Math.max(0, Math.min(12, distance + 4)) * 32,
    dampingRatio: 1 - (0.2 + strength * 0.05),
  }
}
