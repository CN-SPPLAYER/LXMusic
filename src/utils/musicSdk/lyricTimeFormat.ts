export const formatWordLyricTime = (timeMs: number): string => {
  if (Number.isNaN(timeMs)) return ''
  const total = Math.max(0, Math.floor(timeMs))
  const ms = String(total % 1000).padStart(3, '0')
  const totalSeconds = Math.floor(total / 1000)
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0')
  const seconds = String(totalSeconds % 60).padStart(2, '0')
  return `[${minutes}:${seconds}.${ms}]`
}
