import type { Lines } from 'lrc-file-parser'
import type { Word, WordLines } from './lyric'

const MATCH_TOLERANCE_MS = 400
const MIN_WORD_DURATION_MS = 40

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

const separator = /[\s\u200b\ufeff\u3001\u3002\uff0c\uff01\uff1f\uff1a\uff1b\u2026,.!?:;]/

const resolveWords = (words: Word[], text: string): Word[] | null => {
  if (!text.trim() || !words.length) return null
  const filled = fillZeroDurations(words)
  if (filled.map((word) => word.text).join('') === text) return filled
  let cursor = 0
  const result: Word[] = []
  for (const word of filled) {
    const start = cursor
    for (const char of word.text) {
      if (separator.test(char)) continue
      while (cursor < text.length && separator.test(text[cursor])) cursor++
      if (!text.startsWith(char, cursor)) return null
      cursor += char.length
    }
    if (cursor === start) continue
    while (cursor < text.length && separator.test(text[cursor])) cursor++
    result.push({ ...word, text: text.slice(start, cursor) })
  }
  return cursor === text.length && result.length ? result : null
}

const matchByTime = (
  lines: Lines,
  sorted: { time: number; words: Word[] }[],
  table: WordLines
) => {
  let cursor = 0
  let aligned = sorted.length === lines.length
  for (let index = 0; index < lines.length; index++) {
    const lineTime = lines[index].time
    if (!lines[index].text.trim()) continue
    while (cursor < sorted.length && sorted[cursor].time < lineTime - MATCH_TOLERANCE_MS) cursor++
    let best = -1
    let bestDelta = MATCH_TOLERANCE_MS + 1
    for (let probe = cursor; probe < sorted.length; probe++) {
      const delta = Math.abs(sorted[probe].time - lineTime)
      if (delta < bestDelta) {
        const words = resolveWords(sorted[probe].words, lines[index].text)
        if (!words) continue
        table[index] = words
        bestDelta = delta
        best = probe
      }
      if (sorted[probe].time > lineTime + MATCH_TOLERANCE_MS) break
    }
    if (best < 0) continue
    if (best !== index) aligned = false
    cursor = best + 1
  }
  return aligned
}

const matchByIndex = (
  lines: Lines,
  sorted: { time: number; words: Word[] }[],
  table: WordLines
) => {
  for (let index = 0; index < lines.length; index++) {
    table[index] ??= resolveWords(sorted[index].words, lines[index].text)
  }
}

export const wordProgressRatio = (words: Word[], elapsedMs: number): number => {
  'worklet'
  if (!words?.length) return 0
  let total = 0
  for (const word of words) total += word.text.length
  if (!total) return 0
  let index = 0
  for (const word of words) {
    const length = word.text.length
    if (elapsedMs < word.startTime) return index / total
    if (word.time <= 0 || elapsedMs >= word.startTime + word.time) {
      index += length
      continue
    }
    const fraction = (elapsedMs - word.startTime) / word.time
    return (index + Math.min(1, Math.max(0, fraction)) * length) / total
  }
  return index / total
}

export const buildWordLineTable = (
  lines: Lines,
  parsed: { time: number; words: Word[] }[]
): WordLines => {
  const table: WordLines = lines.map(() => null)
  if (!lines.length) return table

  if (parsed.length) {
    const sorted = [...parsed].sort((a, b) => a.time - b.time)
    if (matchByTime(lines, sorted, table)) matchByIndex(lines, sorted, table)
  }

  return table
}
