import type { Lines } from 'lrc-file-parser'
import type { Word, WordLines } from './lyric'

const MATCH_TOLERANCE_MS = 400
const FALLBACK_DURATION_MS = 4000
const MIN_DURATION_MS = 200
const MIN_WORD_DURATION_MS = 40

const spreadWords = (text: string, duration: number): Word[] | null => {
  const chars = Array.from(text)
  if (!chars.length) return null
  const step = Math.max(1, duration / chars.length)
  return chars.map((char, index) => ({ text: char, startTime: index * step, time: step }))
}

const fillZeroDurations = (words: Word[]): Word[] => {
  const filled = words.map((word) => ({ ...word }))
  for (let index = 0; index < filled.length; index++) {
    if (filled[index].time > 0) continue
    const next = filled[index + 1]
    const end = next ? next.startTime : filled[index].startTime + MIN_WORD_DURATION_MS
    filled[index].time = Math.max(1, end - filled[index].startTime)
  }
  return filled
}

const fitsText = (words: Word[], text: string) => {
  let length = 0
  for (const word of words) length += word.text.length
  return length === text.length
}

const refitEdges = (words: Word[], text: string): Word[] | null => {
  const joined = words.map((word) => word.text).join('')
  if (joined === text) return words
  if (joined.trim() !== text.trim()) return null
  const lead = text.length - text.trimStart().length
  const trail = text.length - text.trimEnd().length
  if (!lead && !trail) return null
  const out = words.map((word) => ({ ...word }))
  if (lead) out[0].text = ' '.repeat(lead) + out[0].text
  if (trail) out[out.length - 1].text += ' '.repeat(trail)
  return out
}

const remapWords = (words: Word[], text: string): Word[] | null => {
  const chars = Array.from(text)
  if (!chars.length) return null
  const timed: { start: number; end: number }[] = []
  for (const word of words) {
    const count = Array.from(word.text).length
    if (!count) continue
    for (let index = 0; index < count; index++) {
      timed.push({
        start: word.startTime + (index / count) * word.time,
        end: word.startTime + ((index + 1) / count) * word.time,
      })
    }
  }
  if (!timed.length) return null
  const total = timed.length
  let prevStart = 0
  return chars.map((char, index) => {
    const from = Math.min(total - 1, Math.floor((index / chars.length) * total))
    const to = Math.min(total - 1, Math.floor(((index + 1) / chars.length) * total))
    const start = Math.max(prevStart, timed[from].start)
    prevStart = start
    const end = to > from ? timed[to].start : timed[from].end
    return { text: char, startTime: start, time: Math.max(1, end - start) }
  })
}

const resolveWords = (words: Word[], text: string, duration: number): Word[] => {
  const filled = fillZeroDurations(words)
  if (fitsText(filled, text)) return filled
  const refit = refitEdges(filled, text)
  if (refit && fitsText(refit, text)) return refit
  const remapped = remapWords(filled, text)
  if (remapped) return remapped
  return spreadWords(text, duration) ?? filled
}

const matchByTime = (
  lines: Lines,
  sorted: { time: number; words: Word[] }[],
  table: WordLines
) => {
  let cursor = 0
  for (let index = 0; index < lines.length; index++) {
    const lineTime = lines[index].time
    let best = -1
    let bestDelta = MATCH_TOLERANCE_MS + 1
    for (let probe = cursor; probe < sorted.length; probe++) {
      const delta = Math.abs(sorted[probe].time - lineTime)
      if (delta < bestDelta) {
        bestDelta = delta
        best = probe
      }
      if (sorted[probe].time > lineTime + MATCH_TOLERANCE_MS) break
    }
    if (best < 0) continue
    table[index] = sorted[best].words
    cursor = best + 1
  }
}

const matchByIndex = (
  lines: Lines,
  sorted: { time: number; words: Word[] }[],
  table: WordLines
) => {
  if (sorted.length !== lines.length) return
  for (let index = 0; index < lines.length; index++) table[index] = sorted[index].words
}

export const buildWordLineTable = (
  lines: Lines,
  parsed: { time: number; words: Word[] }[]
): WordLines => {
  const table: WordLines = lines.map(() => null)
  if (!lines.length) return table

  if (parsed.length) {
    const sorted = [...parsed].sort((a, b) => a.time - b.time)
    matchByTime(lines, sorted, table)
    if (!table.some((words) => words?.length)) matchByIndex(lines, sorted, table)
  }

  for (let index = 0; index < lines.length; index++) {
    const text = lines[index].text
    if (!text.trim()) continue
    const nextTime = lines[index + 1]?.time
    const duration =
      nextTime == null ? FALLBACK_DURATION_MS : Math.max(MIN_DURATION_MS, nextTime - lines[index].time)
    const words = table[index]
    table[index] = words?.length ? resolveWords(words, text, duration) : spreadWords(text, duration)
  }
  return table
}
