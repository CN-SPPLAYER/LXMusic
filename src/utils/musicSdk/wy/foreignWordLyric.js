import { getLogFilter } from '@/utils/debugLog'
import {
  alignWordBounds,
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

const buildForeignMap = (lxlyric) => {
  const map = new Map()
  const parsed = parseExistingWordLyric(lxlyric)
  const source = parsed.size ? parsed : parseYrcWordLyric(lxlyric)
  for (const words of source.values()) {
    const aligned = alignWordBounds(words)
    const text = aligned.map((word) => word.text).join('')
    if (!text || map.has(text)) continue
    const first = aligned[0]
    const last = aligned[aligned.length - 1]
    if (!first || !last) continue
    if (first.startTime < 0 || first.startTime > 2000) continue
    if (last.time < 0 || last.startTime + last.time > 30000) continue
    map.set(text, aligned)
  }
  return map
}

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

export const fetchForeignWordLyric = async (songInfo, lyric, baseLxlyric) => {
  if (!songInfo?.name) return baseLxlyric

  const lines = parseDisplayLines(lyric)
  if (!lines.length) return baseLxlyric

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

  const baseWords = parseExistingWordLyric(baseLxlyric)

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

    const foreignMap = buildForeignMap(foreign.lxlyric)
    if (!foreignMap.size) continue

    const out = []
    let matched = 0
    for (const line of lines) {
      if (line.text.includes('<')) continue
      const base = baseWords.get(line.time)
      if (base && wordsText(base) === line.text) {
        out.push(formatWordLine(line.time, base))
        continue
      }
      const words = pickWords(foreignMap, line.text)
      if (words) {
        out.push(formatWordLine(line.time, words))
        matched++
        continue
      }
      if (base) out.push(formatWordLine(line.time, base))
    }

    if (matched >= 3 && matched >= Math.floor(lines.length * MIN_MATCH_RATIO)) {
      if (getLogFilter('lyric')) {
        console.log(
          `[LYRIC][word] wy foreign_used source=${candidate.source} lines=${lines.length} matched=${matched}`
        )
      }
      return out.join('\n')
    }
  }

  return baseLxlyric
}

export default fetchForeignWordLyric
