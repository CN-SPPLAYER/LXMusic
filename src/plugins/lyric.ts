import { useEffect, useState } from 'react'
import Lyric, { type Lines } from 'lrc-file-parser'
import { log } from '@/utils/log'
import { normalizeLineFractions, parseWordLyric } from './lyricWord'
import { buildWordLineTable } from './wordLineTable'
import { getLogFilter } from '@/utils/debugLog'
import { LYRIC_AHEAD_MS } from '@/core/player/lyricTimeline'

export type Line = Lines[number]
export type Word = { text: string; startTime: number; time: number }
export type WordLines = (Word[] | null)[]

type PlayHook = (line: number, text: string) => void
type SetLyricHook = (lines: Lines) => void

const lrcTools = {
  isInited: false,
  lrc: null as Lyric | null,
  currentLineData: { line: 0, text: '' },
  currentLines: [] as Lines,
  playHooks: [] as PlayHook[],
  setLyricHooks: [] as SetLyricHook[],
  wordText: '',
  wordLines: [] as WordLines,
  isPlay: false,
  isShowTranslation: false,
  isShowRoma: false,
  lyricText: '',
  translationText: '' as string | null | undefined,
  romaText: '' as string | null | undefined,
  init() {
    if (this.isInited) return
    this.isInited = true
    this.lrc = new Lyric({
      onPlay: this.onPlay.bind(this),
      onSetLyric: this.onSetLyric.bind(this),
      offset: LYRIC_AHEAD_MS,
    })
  },
  onPlay(line: number, text: string) {
    if (this.currentLineData.line === line && this.currentLineData.text === text) return
    this.currentLineData.line = line
    this.currentLineData.text = text
    for (const hook of this.playHooks) hook(line, text)
  },
  onSetLyric(lines: Lines) {
    this.currentLines = lines
    this.currentLineData.line = 0
    this.currentLineData.text = ''
    const parsedWordLines = this.wordText ? parseWordLyric(this.wordText) : []
    this.wordLines = buildWordLineTable(lines, parsedWordLines)
    for (const hook of this.playHooks) hook(-1, '')
    for (const hook of this.setLyricHooks) hook(lines)
    if (getLogFilter('lyric')) {
      const blankLines = lines.filter(
        (line) => !line.text.trim() && line.extendedLyrics.every((lrc) => !lrc.trim())
      ).length
      log.info(
        `[LYRIC][parse] | main_lines=${lines.length} blank_lines=${blankLines} word_lines=${this.wordLines.filter(Boolean).length}`
      )
    }
  },
  addPlayHook(hook: PlayHook) {
    this.playHooks.push(hook)
    hook(this.currentLineData.line, this.currentLineData.text)
  },
  removePlayHook(hook: PlayHook) {
    this.playHooks.splice(this.playHooks.indexOf(hook), 1)
  },
  addSetLyricHook(hook: SetLyricHook) {
    this.setLyricHooks.push(hook)
    hook(this.currentLines)
  },
  removeSetLyricHook(hook: SetLyricHook) {
    this.setLyricHooks.splice(this.setLyricHooks.indexOf(hook), 1)
  },
  setLyric(wordLyric?: string) {
    const extendedLyrics = [] as string[]
    if (this.isShowTranslation && this.translationText) extendedLyrics.push(this.translationText)
    if (this.isShowRoma && this.romaText) extendedLyrics.push(this.romaText)
    this.wordText = wordLyric ?? ''
    this.lrc?.setLyric(normalizeLineFractions(this.lyricText), extendedLyrics.map(normalizeLineFractions))
  },
}

export const isCurrentWordLyricForced = () => lrcTools.wordText.startsWith('[lx:force-word]')

export const init = async () => {
  lrcTools.init()
}

export const setLyric = (
  lyric: string,
  translation?: string,
  romalrc?: string,
  wordLyric?: string
) => {
  lrcTools.isPlay = false
  lrcTools.lyricText = lyric
  lrcTools.translationText = translation
  lrcTools.romaText = romalrc
  lrcTools.setLyric(wordLyric)
  if (getLogFilter('lyric')) {
    log.info(
      `[LYRIC][set] | chars=${lyric.length} translation=${translation ? 'yes' : 'no'} romaji=${romalrc ? 'yes' : 'no'} word_by_word=${wordLyric ? 'yes' : 'no'}`
    )
  }
}
export const setPlaybackRate = (playbackRate: number) => {
  lrcTools.lrc?.setPlaybackRate(playbackRate)
}
export const toggleTranslation = (isShow: boolean) => {
  lrcTools.isShowTranslation = isShow
  if (!lrcTools.lyricText) return
  lrcTools.setLyric(lrcTools.wordText)
}
export const toggleRoma = (isShow: boolean) => {
  lrcTools.isShowRoma = isShow
  if (!lrcTools.lyricText) return
  lrcTools.setLyric(lrcTools.wordText)
}
export const play = (time: number) => {
  lrcTools.isPlay = true
  lastLrcSyncAt = 0
  lrcTools.lrc?.play(time)
}
let lastLrcSyncAt = 0
let lastLrcSyncTime = 0
export const syncTime = (time: number) => {
  if (!lrcTools.isPlay) return
  const now = Date.now()
  if (now - lastLrcSyncAt < 1000 && Math.abs(time - lastLrcSyncTime) < 1000) return
  lastLrcSyncAt = now
  lastLrcSyncTime = time
  lrcTools.lrc?.play(time)
}
export const pause = () => {
  lrcTools.isPlay = false
  lastLrcSyncAt = 0
  lrcTools.lrc?.pause()
}

export const useLrcPlay = (autoUpdate = true) => {
  const [lrcInfo, setLrcInfo] = useState(lrcTools.currentLineData)
  useEffect(() => {
    if (!autoUpdate) return
    const setLrcCallback: SetLyricHook = () => {
      setLrcInfo({ line: 0, text: '' })
    }
    const playCallback: PlayHook = (line, text) => {
      setLrcInfo({ line, text })
    }
    lrcTools.addSetLyricHook(setLrcCallback)
    lrcTools.addPlayHook(playCallback)
    setLrcInfo(lrcTools.currentLineData)
    return () => {
      lrcTools.removeSetLyricHook(setLrcCallback)
      lrcTools.removePlayHook(playCallback)
    }
  }, [autoUpdate])

  return lrcInfo
}

const lyricSnapshot = () => ({
  lyricLines: lrcTools.currentLines,
  wordLines: lrcTools.wordLines,
  forced: isCurrentWordLyricForced(),
  offsetMs: lrcTools.lrc?.tags.offset ?? 0,
})

export const useLyricLines = () => {
  const [snapshot, setSnapshot] = useState(lyricSnapshot)
  useEffect(() => {
    const update = () => setSnapshot(lyricSnapshot())
    lrcTools.addSetLyricHook(update)
    return () => lrcTools.removeSetLyricHook(update)
  }, [])
  return snapshot
}
