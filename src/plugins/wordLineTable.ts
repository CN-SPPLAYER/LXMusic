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

const fitsText = (words: Word[], text: string) => {
  let length = 0
  for (const word of words) length += Array.from(word.text).length
  return length === Array.from(text).length
}

const refitEdges = (words: Word[], text: string): Word[] | null => {
  const joined = words.map((word) => word.text).join('')
  if (joined === text) return words
  if (joined.trim() !== text.trim()) return null
  const lead = Array.from(text).length - Array.from(text.trimStart()).length
  const trail = Array.from(text).length - Array.from(text.trimEnd()).length
  const joinedLead = Array.from(joined).length - Array.from(joined.trimStart()).length
  const joinedTrail = Array.from(joined).length - Array.from(joined.trimEnd()).length
  const missingLead = lead - joinedLead
  const missingTrail = trail - joinedTrail
  if (missingLead < 0 || missingTrail < 0) return null
  if (!missingLead && !missingTrail) return null
  const out = words.map((word) => ({ ...word }))
  if (missingLead) out[0].text = ' '.repeat(missingLead) + out[0].text
  if (missingTrail) out[out.length - 1].text += ' '.repeat(missingTrail)
  return out
}

const resolveWords = (words: Word[], text: string): Word[] | null => {
  const filled = fillZeroDurations(words)
  if (fitsText(filled, text)) return filled
  const refit = refitEdges(filled, text)
  return refit && fitsText(refit, text) ? refit : null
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
    const words = table[index]
    table[index] = words?.length ? resolveWords(words, lines[index].text) : null
  }
  return table
}
