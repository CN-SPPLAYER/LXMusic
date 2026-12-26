export const LYRIC_LINE_AHEAD_MS = 150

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
