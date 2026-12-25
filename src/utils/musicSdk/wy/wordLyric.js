import { getLogFilter } from '@/utils/debugLog'

const LEADING_TAGS = /^(?:\[[\d:.]+\])+/
const TAG_ALL = /\[[\d:.]+\]/g
const LINE_TAG_ONE = /^\[[\d:.]+\]/
const EXISTING_WORD_TAG = /<(\d+),(\d+)>([^<]*)/g
const YRC_LINE_TAG = /^\[(\d+),(\d+)\]/
const YRC_WORD_TAG = /\((\d+),(\d+),\d+\)([^()]*)/g

const SIMILAR_RATIO = 0.75
const LINE_MERGE_TOLERANCE_MS = 3000
const LRC_YRC_DRIFT_MS = 15000

const parseTagTime = (tag) => {
  const inner = tag.slice(1, -1)
  const parts = inner.split(':')
  if (parts.length > 3) return null

  let fraction = 0
  const lastIndex = parts.length - 1
  const last = parts[lastIndex]
  const dotIndex = last.indexOf('.')
  if (dotIndex >= 0) {
    const fractionMatched = /^(\d{1,3})/.exec(last.slice(dotIndex + 1))
    if (!fractionMatched) return null
    fraction = Number(fractionMatched[1].padEnd(3, '0'))
    parts[lastIndex] = last.slice(0, dotIndex)
  } else if (parts.length === 3) {
    if (!/^\d{1,3}$/.test(parts[2])) return null
    fraction = Number(parts[2].padEnd(3, '0'))
    parts.pop()
  } else if (parts.length === 1) {
    return null
  }
  if (parts.some((part) => !/^\d{1,3}$/.test(part))) return null

  while (parts.length < 3) parts.unshift('0')
  return (
    Number(parts[0]) * 3600000 +
    Number(parts[1]) * 60000 +
    Number(parts[2]) * 1000 +
    fraction
  )
}

const INLINE_TIME_TAG_ALL = /\[\d{1,3}(?::\d{1,3}){0,2}(?:\.\d{1,4})?\]/g
const INLINE_TIME_TAG_PARTS = /^\[(\d{1,3})(?::(\d{1,3}))?(?::(\d{1,3}))?(?:\.(\d{1,4}))?\]$/
const normalizeInlineTimeTags = (text) => {
  if (!text.includes('[')) return text
  return text.replace(INLINE_TIME_TAG_ALL, (tag) => {
    const parts = INLINE_TIME_TAG_PARTS.exec(tag)
    if (!parts) return tag
    const [, first, second, third, fraction] = parts
    if (second == null) return tag
    const minutes = first.padStart(2, '0')
    const seconds = second.padStart(2, '0')
    if (fraction != null) return `[${minutes}:${seconds}.${fraction.padEnd(3, '0').slice(0, 3)}]`
    if (third != null) return `[${minutes}:${seconds}.${third.padStart(3, '0')}]`
    return `[${minutes}:${seconds}.000]`
  })
}

export const parseDisplayLines = (lyric) => {
  const lines = []
  const seen = new Set()
  for (const raw of lyric.split(/\r\n|\n|\r/)) {
    const line = raw.trim()
    if (!line) continue
    const leading = LEADING_TAGS.exec(line)
    if (!leading) continue
    const text = normalizeInlineTimeTags(line.slice(leading[0].length).trim())
    if (!text) continue
    const tags = leading[0].match(TAG_ALL) ?? []
    for (const tag of tags) {
      const time = parseTagTime(tag)
      if (time == null || seen.has(time)) continue
      seen.add(time)
      lines.push({ time, text })
    }
  }
  lines.sort((a, b) => a.time - b.time)
  return lines
}

export const parseExistingWordLyric = (lxlyric) => {
  const map = new Map()
  if (!lxlyric) return map
  for (const raw of lxlyric.split(/\r\n|\n|\r/)) {
    const line = raw.trim()
    const tagMatched = LINE_TAG_ONE.exec(line)
    if (!tagMatched || tagMatched.index !== 0) continue
    const time = parseTagTime(tagMatched[0])
    if (time == null) continue
    const rest = line.slice(tagMatched[0].length)
    const words = []
    let matched
    EXISTING_WORD_TAG.lastIndex = 0
    while ((matched = EXISTING_WORD_TAG.exec(rest)) !== null) {
      if (!matched[3]) continue
      words.push({
        text: matched[3],
        startTime: Number(matched[1]),
        time: Number(matched[2]),
      })
    }
    if (!words.length) continue
    map.set(time, words)
  }
  return map
}

export const parseYrcWordLyric = (yrc) => {
  const map = new Map()
  if (!yrc) return map
  for (const raw of yrc.split(/\r\n|\n|\r/)) {
    const line = raw.trim()
    const lineMatched = YRC_LINE_TAG.exec(line)
    if (!lineMatched) continue
    const lineTime = Number(lineMatched[1])
    if (!Number.isFinite(lineTime)) continue
    const words = []
    let matched
    YRC_WORD_TAG.lastIndex = lineMatched[0].length
    while ((matched = YRC_WORD_TAG.exec(line)) !== null) {
      if (!matched[3]) continue
      words.push({
        text: matched[3],
        startTime: Number(matched[1]) - lineTime,
        time: Number(matched[2]),
      })
    }
    if (!words.length) continue
    map.set(lineTime, words)
  }
  return map
}

export const hasWordLines = (lxlyric) =>
  parseExistingWordLyric(lxlyric).size > 0 || parseYrcWordLyric(lxlyric).size > 0

const joinWords = (words) => words.map((word) => word.text).join('')

export const alignWordBounds = (words) => {
  const aligned = words.map((word) => ({ ...word }))
  for (const word of aligned) {
    if (!word.text.length) continue
    word.text = word.text.trimStart()
    break
  }
  for (let index = aligned.length - 1; index >= 0; index--) {
    if (!aligned[index].text.length) continue
    aligned[index].text = aligned[index].text.trimEnd()
    break
  }
  return aligned.filter((word) => word.text.length > 0)
}

const toWordLineTag = (timeMs) => {
  const minutes = String(Math.floor(timeMs / 60000)).padStart(2, '0')
  const seconds = String(Math.floor((timeMs % 60000) / 1000)).padStart(2, '0')
  const fraction = String(timeMs % 1000).padStart(3, '0')
  return `[${minutes}:${seconds}.${fraction}]`
}

export const formatWordLine = (timeMs, words) =>
  `${toWordLineTag(timeMs)}${words
    .map((word) => `<${Math.round(word.startTime)},${Math.round(word.time)}>${word.text}`)
    .join('')}`

const emptyResult = () => ({
  lxlyric: '',
  total: 0,
  matched: [],
  dropped: [],
})

const WORD_TAG = /<(\d+),(\d+)>([^<\d][^<]*)/g

const stripWordTags = (text) => {
  const matched = text.match(WORD_TAG)
  if (!matched?.length) return text
  return text.replace(WORD_TAG, '$3')
}

const normalizeLineText = (text) => text.trim().replace(/\s+/g, '')

const MAX_DIFF_CHARS = 4
const MAX_DIFF_RATIO = 0.2
const editDistance = (left, right) => {
  const rowLength = right.length + 1
  let previous = new Array(rowLength)
  let current = new Array(rowLength)
  for (let column = 0; column < rowLength; column++) previous[column] = column
  for (let row = 1; row <= left.length; row++) {
    current[0] = row
    for (let column = 1; column < rowLength; column++) {
      const cost = left[row - 1] === right[column - 1] ? 0 : 1
      current[column] = Math.min(
        previous[column] + 1,
        current[column - 1] + 1,
        previous[column - 1] + cost
      )
    }
    const swap = previous
    previous = current
    current = swap
  }
  return previous[right.length]
}

const similarityScore = (left, right) => {
  const longest = Math.max(left.length, right.length)
  if (!longest) return 0
  return 1 - editDistance(left, right) / longest
}

const isSameLineText = (left, right) => left === right || similarityScore(left, right) >= SIMILAR_RATIO

export const lineTextKey = (text) => normalizeLineText(text)
export const isSameLineTextKey = (left, right) => isSameLineText(left, right)

const editScript = (left, right) => {
  const rows = left.length + 1
  const columns = right.length + 1
  const table = Array.from({ length: rows }, () => new Array(columns).fill(0))
  for (let row = 0; row < rows; row++) table[row][0] = row
  for (let column = 0; column < columns; column++) table[0][column] = column
  for (let row = 1; row < rows; row++) {
    for (let column = 1; column < columns; column++) {
      const cost = left[row - 1] === right[column - 1] ? 0 : 1
      table[row][column] = Math.min(
        table[row - 1][column] + 1,
        table[row][column - 1] + 1,
        table[row - 1][column - 1] + cost
      )
    }
  }

  const steps = []
  let row = left.length
  let column = right.length
  while (row > 0 || column > 0) {
    const sameChar = row > 0 && column > 0 && left[row - 1] === right[column - 1]
    if (row > 0 && column > 0 && table[row][column] === table[row - 1][column - 1] + (sameChar ? 0 : 1)) {
      steps.push({ index: row - 1, row: row - 1 })
      row--
      column--
    } else if (row > 0 && table[row][column] === table[row - 1][column] + 1) {
      steps.push({ index: row - 1, row: row - 1 })
      row--
    } else {
      steps.push({ index: left.length + (column - 1), row: row })
      column--
    }
  }
  return steps.reverse()
}

const alignBySimilarText = (text, wordText) => {
  const score = similarityScore(text, wordText)
  if (score < SIMILAR_RATIO) return null
  if (1 - score > MAX_DIFF_RATIO) return null
  if (editDistance(text, wordText) > MAX_DIFF_CHARS) return null

  const rows = Array.from(text)
  const script = editScript(rows, Array.from(wordText))
  const kept = script.filter((step) => step.index < rows.length)
  return { script, gapStart: kept.length ? kept[0].row : 0 }
}

const splitFlatChars = (text) => Array.from(text).filter((char) => !/\s/.test(char))

const toTimedChars = (words) => {
  const cells = []
  for (const word of alignWordBounds(words)) {
    for (const char of splitFlatChars(word.text)) {
      cells.push({ char, startTime: word.startTime, time: word.time })
    }
  }
  return cells
}

const fitSegmentToText = (segment, text) => {
  const target = normalizeLineText(text)
  const tight = normalizeLineText(joinWords(alignWordBounds(segment.words)))
  if (!target || !tight) return null

  const fitGaps = (words) => {
    const aligned = alignWordBounds(words)
    const counts = aligned.map((word) => splitFlatChars(word.text).length)
    const totalFlat = counts.reduce((sum, count) => sum + count, 0)
    if (totalFlat !== splitFlatChars(text).length) return []
    const fitted = []
    let cursor = 0
    for (let index = 0; index < aligned.length; index++) {
      const word = aligned[index]
      const count = counts[index]
      let taken = 0
      let slice = ''
      if (count === 0) {
        while (cursor < text.length && /\s/.test(text[cursor])) {
          slice += text[cursor]
          cursor++
        }
      } else {
        while (cursor < text.length && taken < count) {
          const char = text[cursor]
          slice += char
          cursor++
          if (!/\s/.test(char)) taken++
        }
        if (index < aligned.length - 1) {
          while (cursor < text.length && /\s/.test(text[cursor])) {
            slice += text[cursor]
            cursor++
          }
        }
      }
      fitted.push({ ...word, text: slice })
    }
    if (cursor < text.length) {
      if (!fitted.length) return []
      fitted[fitted.length - 1].text += text.slice(cursor)
    }
    return fitted.filter((word) => word.text.length > 0)
  }

  if (tight !== target) {
    const diff = alignBySimilarText(target, tight)
    if (!diff) return null
    return { diff, perfect: () => fitGaps(alignWordBounds(segment.words)) }
  }

  const fitted = fitGaps(alignWordBounds(segment.words))
  return fitted.length ? { diff: null, perfect: () => fitted } : null
}

const mergeDiffWords = (words, flatText, diff) => {
  const flat = Array.from(flatText)
  const cells = toTimedChars(words)
  const rows = new Set(diff.script.map((step) => step.row))

  const result = []
  let cursor = 0
  for (let row = 0; row < cells.length; row++) {
    const cell = cells[row]
    if (rows.has(row)) {
      result.push({ text: flat[cursor], startTime: cell.startTime, time: cell.time })
      cursor++
      continue
    }
    result.push({ text: flat[cursor], startTime: cell.startTime, time: 0 })
    cursor++
  }
  while (cursor < flat.length) {
    const last = result[result.length - 1]
    result.push({
      text: flat[cursor],
      startTime: (last?.startTime ?? 0) + (last?.time ?? 0),
      time: 0,
    })
    cursor++
  }
  return result
}

const mergeSegments = (segments) => {
  if (!segments.length) return []
  const baseTime = segments[0].time
  const words = []
  let prevStart = 0
  for (const segment of segments) {
    const segmentOffset = Math.max(0, segment.time - baseTime)
    for (const word of segment.words) {
      const startTime = Math.max(prevStart, segmentOffset + Math.max(0, word.startTime))
      words.push({
        text: word.text,
        startTime,
        time: Math.max(0, word.time),
      })
      prevStart = startTime
    }
  }
  return words
}

const shiftWordTimings = (words, delta) => {
  let prevStart = 0
  return words.map((word) => {
    const startTime = Math.max(prevStart, Math.max(0, word.startTime + delta))
    prevStart = startTime
    return { ...word, startTime, time: Math.max(0, word.time) }
  })
}

const splitSegmentToText = (segment, text) => {
  const whole = fitSegmentToText(segment, text)
  if (!whole) return null
  if (!whole.diff) return [{ time: segment.time, words: whole.perfect() }]
  const words = mergeDiffWords(segment.words, normalizeLineText(text), whole.diff)
  return words ? [{ time: segment.time, words }] : null
}

const splitSegmentShape = (segment, text) => {
  const pieces = segmentText(text)
    .map((piece) => normalizeLineText(piece))
    .filter(Boolean)
  if (pieces.length < 2) return null
  const chunks = splitWordsByChars(
    segment.words,
    pieces.reduce((sum, piece) => sum + piece.length, 0)
  )
  if (chunks.length !== pieces.length) return null
  const result = []
  for (let index = 0; index < chunks.length; index++) {
    const fitted = splitSegmentToText({ time: segment.time, words: chunks[index] }, pieces[index])
    if (!fitted?.length) return null
    result.push(...fitted)
  }
  return result
}

const segmentCache = new Map()

const segmentText = (text) => {
  if (segmentCache.has(text)) return segmentCache.get(text)
  if (typeof Intl === 'undefined' || !Intl.Segmenter) {
    segmentCache.set(text, [text])
    return segmentCache.get(text)
  }
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' })
  const segments = []
  for (const { segment } of segmenter.segment(text)) segments.push(segment)
  segmentCache.set(text, segments)
  return segments
}

const splitWordsByChars = (words, charCount) => {
  const chunks = []
  let current = []
  let taken = 0
  for (const word of alignWordBounds(words)) {
    for (const char of splitFlatChars(word.text)) {
      if (taken >= charCount) break
      current.push({ text: char, startTime: word.startTime, time: word.time })
      taken++
    }
    if (taken >= charCount) {
      chunks.push(current)
      current = []
      taken = 0
    }
  }
  if (current.length) chunks.push(current)
  return chunks
}

const takePrefixSegment = (segment, text) => {
  const key = normalizeLineText(text)
  if (!key) return null
  const prefix = splitWordsByChars(segment.words, key.length)
  if (prefix.length !== 1 || joinWords(prefix[0]) !== key) return null
  return [{ time: segment.time, words: prefix[0] }]
}

const resolveLineFit = (segment, text) => {
  const direct = splitSegmentToText(segment, text)
  if (direct) return direct
  const key = normalizeLineText(text)
  const full = normalizeLineText(joinWords(alignWordBounds(segment.words)))
  if (full.startsWith(key) && key.length < full.length) {
    const sliced = takePrefixSegment(segment, text)
    if (sliced) return sliced
  }
  return splitSegmentShape(segment, text)
}

const remapWordsToText = (words, text) => {
  const chars = Array.from(text)
  if (!chars.length) return null
  const timed = []
  for (const word of alignWordBounds(words)) {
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
    const startTime = Math.max(prevStart, Math.max(0, timed[from].start))
    prevStart = startTime
    const end = to > from ? timed[to].start : timed[from].end
    return { text: char, startTime, time: Math.max(1, end - startTime) }
  })
}

export const fitWordsToText = (words, text) => {
  const aligned = alignWordBounds(words)
  if (!aligned.length || !text) return null
  const fit = resolveLineFit({ time: 0, words: aligned }, text)
  if (fit?.length) {
    const merged = fit.flatMap((segment) => segment.words)
    if (merged.length) return merged
  }
  return remapWordsToText(aligned, text)
}

const pickLineSegments = (lines, wordMap) => {
  const segments = [...wordMap.entries()]
    .map(([time, words]) => ({ time, words }))
    .sort((a, b) => a.time - b.time)
  const byText = new Map()
  for (const segment of segments) {
    const key = normalizeLineText(joinWords(alignWordBounds(segment.words)))
    if (!key) continue
    const bucket = byText.get(key)
    if (bucket) bucket.push(segment)
    else byText.set(key, [segment])
  }

  const picked = new Map()
  const consumed = new Set()
  lines.forEach((line, index) => {
    const key = normalizeLineText(line.text)
    const candidates = key ? byText.get(key) : null
    if (candidates) {
      let best = candidates[0]
      for (const candidate of candidates) {
        if (Math.abs(candidate.time - line.time) < Math.abs(best.time - line.time)) best = candidate
      }
      consumed.add(best.time)
      picked.set(index, [best])
      return
    }
    const exact = segments.find((segment) => segment.time === line.time)
    if (exact) {
      consumed.add(exact.time)
      picked.set(index, [exact])
    }
  })

  lines.forEach((line, index) => {
    if (picked.has(index)) return
    const key = normalizeLineText(line.text)
    if (!key) return
    let found = null
    let similarFound = null
    for (let cursor = 0; cursor < segments.length && !found; cursor++) {
      const first = segments[cursor]
      if (consumed.has(first.time)) continue
      const delta = Math.abs(first.time - line.time)
      if (delta > LINE_MERGE_TOLERANCE_MS && delta > LRC_YRC_DRIFT_MS) continue
      let joined = normalizeLineText(joinWords(alignWordBounds(first.words)))
      if (!joined) continue
      const group = [first]
      let exact = joined === key
      let similar = !exact && isSameLineText(key, joined)
      for (let next = cursor + 1; next < segments.length && !exact && joined.length < key.length; next++) {
        const segment = segments[next]
        if (consumed.has(segment.time)) break
        group.push(segment)
        joined += normalizeLineText(joinWords(alignWordBounds(segment.words)))
        exact = joined === key
        similar = similar || (!exact && isSameLineText(key, joined))
      }
      if (exact) found = group
      else if (similar && !found && !similarFound) {
        similarFound = takePrefixSegment(first, key) ?? group
      }
    }
    const chosen = found ?? similarFound
    if (!chosen) return
    for (const segment of chosen) consumed.add(segment.time)
    picked.set(index, chosen)
  })

  return lines.map((line, index) => picked.get(index) ?? null)
}

const retimeLyric = (lyric, changes) => {
  if (!changes.length) return lyric
  const rows = lyric.split(/\r\n|\n|\r/)
  const unmatched = new Map()
  for (const change of changes) {
    const key = normalizeLineText(change.from)
    const bucket = unmatched.get(key)
    if (bucket) bucket.push(change.to)
    else unmatched.set(key, [change.to])
  }
  return rows
    .map((row) => {
      const leading = LEADING_TAGS.exec(row)
      if (!leading) return row
      const body = row.slice(leading[0].length)
      const bucket = unmatched.get(normalizeLineText(stripWordTags(body)))
      if (!bucket?.length) return row
      const next = bucket.shift()
      return `${leading[0]}${next}`
    })
    .join('\n')
}

const buildWordLyric = (lyric, lxlyric) => {
  if (!lyric || !lxlyric) return emptyResult()

  const lines = parseDisplayLines(lyric)
  if (!lines.length) return emptyResult()

  const existing = parseExistingWordLyric(lxlyric)
  const yrc = parseYrcWordLyric(lxlyric)
  const source = existing.size ? existing : yrc
  const aligned = lines.map((line) => ({ ...line, text: stripWordTags(line.text) }))
  const picks = pickLineSegments(aligned, source)
  const result = emptyResult()
  result.total = aligned.length

  aligned.forEach((line, index) => {
    const segments = picks[index]
    if (!segments) {
      result.dropped.push({ reason: 'no_line_at_time', time: line.time, text: line.text })
      return
    }
    const baseTime = segments[0]?.time ?? line.time
    const merged = mergeSegments(segments)
    const fit = resolveLineFit({ time: line.time, words: merged }, line.text)
    if (fit?.length) {
      const words = shiftWordTimings(
        fit.flatMap((segment) => segment.words),
        baseTime - line.time
      )
      if (words.length) result.matched.push({ time: line.time, words })
      return
    }
    result.dropped.push({
      reason: 'text_mismatch',
      time: line.time,
      text: line.text,
      wordText: joinWords(merged),
    })
  })

  result.lxlyric = [...new Map(result.matched.map((line) => [line.time, line])).values()]
    .sort((left, right) => left.time - right.time)
    .map((line) => formatWordLine(line.time, line.words))
    .join('\n')
  return result
}

const SAMPLE_LIMIT = 6

const logWordLyricStats = (label, result) => {
  console.log(
    `[LYRIC][word] wy ${label} | lines=${result.total} matched=${result.matched.length} chars=${result.lxlyric.length}`
  )
  if (!result.dropped.length) return
  const mismatch = result.dropped.filter((item) => item.reason === 'text_mismatch')
  console.log(
    `[LYRIC][word] wy ${label} | dropped=${result.dropped.length} text_mismatch=${mismatch.length} no_line_at_time=${
      result.dropped.length - mismatch.length
    }`
  )
  const samples = result.dropped.slice(0, SAMPLE_LIMIT).map((item) => ({
    reason: item.reason,
    time: item.time,
    text: item.text.slice(0, 40),
    wordText: item.wordText == null ? null : item.wordText.slice(0, 40),
  }))
  console.log(`[LYRIC][word] wy ${label} | dropped_sample=${JSON.stringify(samples)}`)
}

export const buildWordLyricWithStats = (lyric, lxlyric) => buildWordLyric(lyric, lxlyric)

export const getWordLyricResult = (lyric, lxlyric) => {
  const result = buildWordLyric(lyric, lxlyric)
  if (getLogFilter('lyric')) logWordLyricStats('real_only', result)
  return {
    lxlyric: result.lxlyric,
    lyric,
  }
}

export default getWordLyricResult
