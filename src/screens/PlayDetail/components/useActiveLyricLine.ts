import { useCallback, useMemo, useRef, useState } from 'react'
import { runOnJS, useAnimatedReaction, useDerivedValue } from 'react-native-reanimated'
import { getCurrentPositionMsShared, getLyricClockGeneration } from '@/core/player/lyricClock'
import { activeLyricIndex } from '@/core/player/lyricTimeline'
import type { Line } from '@/plugins/lyric'

export const useActiveLyricLine = (lyricLines: Line[], offsetMs = 0) => {
  const playbackPosition = getCurrentPositionMsShared()
  const clockGeneration = getLyricClockGeneration()
  const position = useDerivedValue(() => playbackPosition.value === 0 ? 0 : playbackPosition.value + offsetMs)
  const times = useMemo(() => lyricLines.map((line) => line.time), [lyricLines])
  const currentLine = useDerivedValue(() => activeLyricIndex(times, position.value), [times, position])
  const generation = useRef({ lines: lyricLines, id: 0 })
  if (generation.current.lines !== lyricLines) generation.current = { lines: lyricLines, id: generation.current.id + 1 }
  const source = generation.current.id
  const [window, setWindow] = useState(() => ({ source, index: activeLyricIndex(times, position.value) }))

  const updateWindow = useCallback((source: number) => {
    if (source !== generation.current.id) return
    const index = currentLine.value
    setWindow((previous) => previous.source === source && previous.index === index
      ? previous
      : { source, index })
  }, [currentLine])

  useAnimatedReaction(
    () => ({ index: currentLine.value, source }),
    (selection, previous) => {
      if (selection.index !== previous?.index || selection.source !== previous?.source) {
        runOnJS(updateWindow)(selection.source)
      }
    },
    [currentLine, source, updateWindow]
  )

  const windowLine = window.source === source ? window.index : activeLyricIndex(times, position.value)
  return { currentLine, windowLine, position, source, clockGeneration }
}
