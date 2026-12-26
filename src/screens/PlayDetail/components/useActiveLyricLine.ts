import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { runOnJS, useAnimatedReaction } from 'react-native-reanimated'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import { findLyricLineIndex, LYRIC_LINE_AHEAD_MS } from '@/core/player/lyricTimeline'
import type { Line } from '@/plugins/lyric'

export const useActiveLyricLine = (lyricLines: Line[], aheadMs = LYRIC_LINE_AHEAD_MS) => {
  const position = getCurrentPositionMsShared()
  const lineTimes = useMemo(() => lyricLines.map((line) => line.time), [lyricLines])
  const linesRef = useRef<Line[] | null>(null)
  const epochRef = useRef(0)
  if (linesRef.current !== lyricLines) {
    linesRef.current = lyricLines
    epochRef.current += 1
  }
  const epoch = epochRef.current

  const [activeState, setActiveState] = useState(() => ({
    epoch,
    line: findLyricLineIndex(lineTimes, position.value, aheadMs),
  }))

  const applyLine = useCallback((line: number, token: number) => {
    if (token !== epochRef.current) return
    setActiveState({ epoch: token, line })
  }, [])

  useEffect(() => {
    setActiveState({
      epoch,
      line: findLyricLineIndex(lineTimes, position.value, aheadMs),
    })
  }, [lineTimes, position, aheadMs, epoch])

  useAnimatedReaction(
    () => findLyricLineIndex(lineTimes, position.value, aheadMs),
    (line, previous) => {
      if (line === previous) return
      runOnJS(applyLine)(line, epoch)
    },
    [lineTimes, position, aheadMs, epoch, applyLine]
  )

  return activeState.epoch === epoch
    ? activeState.line
    : findLyricLineIndex(lineTimes, position.value, aheadMs)
}
