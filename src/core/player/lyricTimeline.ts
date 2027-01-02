export const LYRIC_LINE_AHEAD_MS = 0
export const LYRIC_AHEAD_MS = 150

export const lyricSeekTime = (lineTimeMs: number, offsetMs: number) =>
  Math.max(0, lineTimeMs - offsetMs - LYRIC_AHEAD_MS) / 1000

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

export const lyricScrollOffset = (offsets: number[], index: number) => {
  'worklet'
  return index <= 0 ? 0 : Math.max(0, (offsets[index] ?? 0) - (offsets[0] ?? 0))
}

export const lyricSpring = (distance: number, strength = 2) => {
  'worklet'
  return {
    delay: distance < -3 ? 0 : distance > 7 ? 460 : (distance + 4) ** 1.2 * 24,
    duration: distance < -3 ? 460 : 460 + (distance + 4) * 32,
    dampingRatio: 1 - 0.5 * (0.2 + strength * 0.05),
  }
}

export const queSpringConfig = (duration: number, displacement: number, dampingRatio = 0.85) => {
  'worklet'
  const omega = 8000 / duration
  const settle = Math.max(0.000001, Math.abs(displacement) * 0.0001)
  return {
    mass: 1,
    stiffness: omega * omega,
    overshootClamping: true,
    damping: 2 * dampingRatio * omega,
    restDisplacementThreshold: settle,
    restSpeedThreshold: settle * 20,
  }
}

export const lyricReadOpacity = (now: number, end: number) => {
  'worklet'
  const progress = Math.max(0, Math.min(1, (now - end) / 320))
  return 1 - progress * progress * (3 - 2 * progress)
}

export const lyricRenderWindow = (length: number, index: number, viewport: number, rowHeight: number): [number, number] => {
  const center = Math.min(Math.max(0, length - 1), Math.max(index, 0))
  const visible = Math.ceil(viewport / Math.max(1, rowHeight))
  const above = Math.ceil(visible / 2) + 4
  const below = Math.ceil(visible / 2) + 8
  return [Math.max(0, center - above), Math.min(length, center + below + 1)]
}
