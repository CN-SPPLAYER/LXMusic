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
