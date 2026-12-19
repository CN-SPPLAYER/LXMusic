import { getLogFilter } from '@/utils/debugLog'
import {
  alignWordBounds,
  fitWordsToText,
  formatWordLine,
  isSameLineTextKey,
  lineTextKey,
  parseDisplayLines,
  parseExistingWordLyric,
  parseYrcWordLyric,
} from './wordLyric'

const CANDIDATE_LIMIT = 3
const FIND_TIMEOUT = 6000
const LYRIC_TIMEOUT = 4000
const MIN_MATCH_RATIO = 0.25

const withTimeout = (promise, timeoutMs) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), timeoutMs)
    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })

const wordsText = (words) => alignWordBounds(words).map((word) => word.text).join('')

export const pickWords = (foreignMap, lineText) => {
  const exact = foreignMap.get(lineText)
  if (exact) return exact
  const key = lineTextKey(lineText)
  if (!key) return null
  let best = null
  for (const [text, words] of foreignMap) {
    const candidateKey = lineTextKey(text)
    if (!candidateKey) continue
    if (candidateKey === key) return words
    if (!isSameLineTextKey(key, candidateKey)) continue
    const delta = Math.abs(candidateKey.length - key.length)
    if (!best || delta < best.delta) best = { words, delta }
  }
  return best?.words ?? null
}

const loadMusicSdk = () => {
  const module = require('@/utils/musicSdk')
  return {
    findMusic: module.findMusic,
    sources: module.default ?? module,
  }
}

const buildForeignSegments = (lxlyric) => {
  const parsed = parseExistingWordLyric(lxlyric)
  const source = parsed.size ? parsed : parseYrcWordLyric(lxlyric)
  const segments = []
  for (const [time, words] of source.entries()) {
    const aligned = alignWordBounds(words)
    const text = aligned.map((word) => word.text).join('')
    if (!text || !aligned.length) continue
    segments.push({ time, text, words: aligned })
  }
  segments.sort((a, b) => a.time - b.time)
  return segments
}

export const fetchForeignWordLyric = async (songInfo, lyric, baseLxlyric) => {
  if (!songInfo?.name) return baseLxlyric

  const lines = parseDisplayLines(lyric)
  if (!lines.length) return baseLxlyric

  const baseWords = parseExistingWordLyric(baseLxlyric)
  if (baseWords.size) {
    const baseComplete = lines.every((line) => {
      const text = line.text.trim()
      if (!text) return true
      const base = baseWords.get(line.time)
      return !!base && lineTextKey(wordsText(base)) === lineTextKey(text)
    })
    if (baseComplete) return baseLxlyric
  }

  let musicSdk
  try {
    musicSdk = loadMusicSdk()
  } catch {
    return baseLxlyric
  }
  if (typeof musicSdk.findMusic !== 'function') return baseLxlyric

  let candidates
  try {
    candidates = await withTimeout(
      musicSdk.findMusic({ ...songInfo, source: 'wy' }),
      FIND_TIMEOUT
    )
  } catch (error) {
    if (getLogFilter('lyric')) {
      console.log(
        `[LYRIC][word] wy foreign_find_failed reason=${error instanceof Error ? error.message : error}`
      )
    }
    return baseLxlyric
  }
  if (!Array.isArray(candidates) || !candidates.length) return baseLxlyric

  let bestResult = null
  for (const candidate of candidates.slice(0, CANDIDATE_LIMIT)) {
    if (!candidate?.source || candidate.source === 'wy') continue
    const sourceSdk = musicSdk.sources?.[candidate.source]
    if (!sourceSdk?.getLyric) continue

    let foreign
    try {
      foreign = await withTimeout(sourceSdk.getLyric(candidate).promise, LYRIC_TIMEOUT)
    } catch {
      continue
    }
    if (!foreign?.lxlyric) continue

    const foreignSegments = buildForeignSegments(foreign.lxlyric)
    if (!foreignSegments.length) continue

    const consumed = new Set()
    const out = []
    let matched = 0
    let covered = 0
    for (const line of lines) {
      if (line.text.includes('<')) continue
      const key = lineTextKey(line.text)
      if (!key) continue
      const base = baseWords.get(line.time)
      if (base && lineTextKey(wordsText(base)) === key) {
        out.push(formatWordLine(line.time, base))
        covered++
        continue
      }
      let exactSegment = null
      let exactDelta = Infinity
      let similarSegment = null
      let similarDelta = Infinity
      let nearestSegment = null
      let nearestDelta = Infinity
      for (const segment of foreignSegments) {
        if (consumed.has(segment)) continue
        const delta = Math.abs(segment.time - line.time)
        const segmentKey = lineTextKey(segment.text)
        if (segmentKey === key) {
          if (delta < exactDelta) {
            exactDelta = delta
            exactSegment = segment
          }
        } else if (delta <= 8000 && delta < similarDelta && isSameLineTextKey(key, segmentKey)) {
          similarDelta = delta
          similarSegment = segment
        }
        if (delta < nearestDelta) {
          nearestDelta = delta
          nearestSegment = segment
        }
      }
      const chosen =
        exactSegment ||
        similarSegment ||
        (nearestSegment && nearestDelta <= 6000 ? nearestSegment : null)
      if (chosen) {
        const fitted = fitWordsToText(chosen.words, line.text)
        if (fitted?.length) {
          consumed.add(chosen)
          out.push(formatWordLine(line.time, fitted))
          matched++
          covered++
          continue
        }
      }
      if (base) {
        out.push(formatWordLine(line.time, base))
        covered++
      }
    }

    if (!bestResult || covered > bestResult.covered) {
      bestResult = { covered, matched, out, source: candidate.source }
    }
    if (covered >= lines.length) break
  }

  if (
    bestResult &&
    bestResult.covered >= 3 &&
    bestResult.covered >= Math.floor(lines.length * MIN_MATCH_RATIO)
  ) {
    if (getLogFilter('lyric')) {
      console.log(
        `[LYRIC][word] wy foreign_used source=${bestResult.source} lines=${lines.length} covered=${bestResult.covered} matched=${bestResult.matched}`
      )
    }
    return bestResult.out.join('\n')
  }

  return baseLxlyric
}

export default fetchForeignWordLyric
