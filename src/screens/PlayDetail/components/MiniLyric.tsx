import { Fragment, memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useLyricLines } from '@/plugins/lyric'
import { createStyle } from '@/utils/tools'
import { setSpText } from '@/utils/pixelRatio'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import { useSettingValue } from '@/store/setting/hook'
import { usePlayDetailProfileValue } from '../usePlayDetailProfileValue'
import LyricWord from './LyricWord'
import { buildSyncedWords } from './syncedWordLyric'
import useLyricColors from '@/utils/hooks/useLyricColors'
import { useLyricFontFamily } from '@/core/lyricFont'
import { useActiveLyricLine } from './useActiveLyricLine'

const CONTAINER_PADDING_VERTICAL = 10
const MAX_PREVIEW_ROWS = 5

const HANDOFF_TIMING = {
  duration: 160,
  easing: Easing.bezier(0.25, 0.1, 0.25, 1),
}

type MiniRow = {
  index: number
  trans: string | null
}

const MiniLyric = ({
  onPress,
  style,
  labelPrefix = '',
  availableHeight,
}: {
  onPress?: () => void
  style?: any
  labelPrefix?: string
  availableHeight?: number
}) => {
  const theme = useTheme()
  const { lyricLines, wordLines, forced } = useLyricLines()
  const activeLine = useActiveLyricLine(lyricLines)
  const isWordLyricEnabled = useSettingValue('player.isEnableWordByWordLyric')
  const shouldShowWordLyric = isWordLyricEnabled || forced
  const textAlign = usePlayDetailProfileValue('playDetail.style.miniLyricAlign')
  const miniLyricFontSize = usePlayDetailProfileValue('playDetail.style.miniLyricFontSize')
  const lyricFontFamily = useLyricFontFamily()
  const fontWeight = useSettingValue('player.isLyricBold') ? '700' : '400'

  const fontSize = miniLyricFontSize / 10
  const rowLineHeight = Math.ceil(setSpText(fontSize) * 1.45)

  const lyricColors = useLyricColors()
  const activeColor = lyricColors?.active ?? (theme.isDark ? theme['c-font'] : theme['c-primary'])
  const unplayedColor = lyricColors?.wordUnplayed ?? theme['c-300']

  const [previousDisplayIndex, setDisplayIndex] = useState(activeLine)
  const [outgoingIndex, setOutgoingIndex] = useState<number | null>(null)
  const displayIndexRef = useRef(activeLine)
  const transitionIdRef = useRef(0)
  const prevLyricLinesRef = useRef(lyricLines)
  const sameLyrics = prevLyricLinesRef.current === lyricLines
  const displayIndex = sameLyrics ? previousDisplayIndex : activeLine
  const handoff = useSharedValue(1)

  const finishHandoff = useCallback((transitionId: number) => {
    if (transitionId !== transitionIdRef.current) return
    setOutgoingIndex(null)
  }, [])

  const handleHandoff = useCallback((finished: boolean | undefined, transitionId: number) => {
    if (finished) finishHandoff(transitionId)
  }, [finishHandoff])

  useLayoutEffect(() => {
    const linesChanged = prevLyricLinesRef.current !== lyricLines
    prevLyricLinesRef.current = lyricLines
    const prev = displayIndexRef.current
    if (!linesChanged && prev === activeLine) return

    setDisplayIndex(activeLine)
    transitionIdRef.current += 1
    const transitionId = transitionIdRef.current
    cancelAnimation(handoff)

    if (
      linesChanged ||
      activeLine < 0 ||
      prev < 0 ||
      activeLine !== prev + 1 ||
      !lyricLines[prev] ||
      !lyricLines[activeLine]
    ) {
      displayIndexRef.current = activeLine
      setOutgoingIndex(null)
      handoff.value = 1
      return
    }

    displayIndexRef.current = activeLine
    setOutgoingIndex(prev)
    handoff.value = 0
    handoff.value = withTiming(
      1,
      HANDOFF_TIMING,
      (finished) => {
        if (finished) runOnJS(handleHandoff)(finished, transitionId)
      }
    )
  }, [activeLine, lyricLines, handoff, handleHandoff])

  const rows: MiniRow[] = useMemo(() => {
    const out: MiniRow[] = []
    let usedRows = 0
    for (let i = displayIndex < 0 ? 0 : displayIndex; i < lyricLines.length; i++) {
      const line = lyricLines[i]
      if (!line) break
      const trans = line.extendedLyrics.find((lrc) => lrc.trim() !== '') ?? null
      const need = trans ? 2 : 1
      if (out.length > 0 && usedRows + need > MAX_PREVIEW_ROWS) break
      out.push({ index: i, trans })
      usedRows += need
    }
    return out
  }, [displayIndex, lyricLines])

  const timingFor = (index: number) => {
    const line = lyricLines[index]
    const words = wordLines[index]
    const wordTotal = words?.length
      ? words[words.length - 1].startTime + words[words.length - 1].time
      : 4000
    const nextTime = lyricLines[index + 1]?.time ?? Infinity
    const total = Math.min(wordTotal, nextTime - (line?.time ?? 0))
    return {
      lineTime: line?.time ?? 0,
      total: total > 0 ? total : 4000,
      dissolveAt: Number.isFinite(nextTime) ? nextTime : 0,
    }
  }

  const outgoingLyric = sameLyrics && outgoingIndex != null ? lyricLines[outgoingIndex] : null
  const outgoingHeight = outgoingLyric
    ? rowLineHeight * (outgoingLyric.extendedLyrics.some(text => text.trim() !== '') ? 2 : 1)
    : 0
  const trackStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -outgoingHeight * handoff.value }],
  }), [outgoingHeight])

  const renderLine = (index: number, opts: { karaoke: boolean; dim: boolean }) => {
    const line = lyricLines[index]
    if (!line) return null
    const trans = line.extendedLyrics.find((lrc) => lrc.trim() !== '') ?? null
    const words = shouldShowWordLyric ? wordLines[index] : null
    const timing = timingFor(index)
    const playedColor = activeColor
    if (opts.karaoke) {
      return (
        <Fragment key={`g-${index}`}>
          <LyricWord
            text={line.text}
            words={words}
            lineTime={timing.lineTime}
            total={timing.total}
            dissolveAt={timing.dissolveAt}
            unplayedColor={unplayedColor}
            playedColor={playedColor}
            fontWeight={fontWeight}
            isActive={index === displayIndex || opts.dim}
            freezeAt={opts.dim ? timing.dissolveAt - 0.001 : undefined}
            preservePlayed={opts.dim}
            size={fontSize}
            textAlign={textAlign}
            scrollWhenOverflow={true}
            numberOfLines={1}
            lineHeight={rowLineHeight}
            rowLabel={`${labelPrefix}当前行`}
            holdReadColor
            allowDissolve={false}
          />
          {trans ? (
            <LyricWord
              text={trans}
              words={buildSyncedWords(trans, words)}
              lineTime={timing.lineTime}
              total={timing.total}
              dissolveAt={timing.dissolveAt}
              unplayedColor={lyricColors?.inactiveTranslation ?? unplayedColor}
              playedColor={lyricColors?.activeTranslation ?? playedColor}
              fontWeight={fontWeight}
              isActive={index === displayIndex || opts.dim}
              freezeAt={opts.dim ? timing.dissolveAt - 0.001 : undefined}
              preservePlayed={opts.dim}
              size={fontSize}
              textAlign={textAlign}
              scrollWhenOverflow={true}
              numberOfLines={1}
              lineHeight={rowLineHeight}
              rowLabel={`${labelPrefix}翻译行`}
              holdReadColor
              allowDissolve={false}
            />
          ) : null}
        </Fragment>
      )
    }
    return (
      <Fragment key={`g-${index}`}>
        <Text
          numberOfLines={1}
          size={fontSize}
          color={unplayedColor}
          style={{
            textAlign,
            lineHeight: rowLineHeight,
            opacity: 0.4,
            includeFontPadding: false,
            fontWeight,
            textShadowRadius: 0,
            textShadowColor: 'transparent',
            fontFamily: lyricFontFamily,
          }}
        >
          {line.text}
        </Text>
        {trans ? (
          <Text
            numberOfLines={1}
            size={fontSize}
            color={lyricColors?.inactiveTranslation ?? unplayedColor}
            style={{
              textAlign,
              lineHeight: rowLineHeight,
              opacity: 0.3,
              includeFontPadding: false,
              fontWeight,
              textShadowRadius: 0,
              textShadowColor: 'transparent',
              fontFamily: lyricFontFamily,
            }}
          >
            {trans}
          </Text>
        ) : null}
      </Fragment>
    )
  }

  const visibleRows = rows.reduce((count, row) => count + (row.trans ? 2 : 1), 0)

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={[styles.container, style, availableHeight ? { minHeight: availableHeight } : null]}
    >
      {visibleRows > 0 ? (
        <View style={[styles.stage, { height: visibleRows * rowLineHeight }]}>
          <Animated.View style={trackStyle}>
            {outgoingIndex != null && outgoingLyric ? (
              <View key={outgoingIndex} pointerEvents="none" style={{ height: outgoingHeight }}>
                {renderLine(outgoingIndex, { karaoke: true, dim: true })}
              </View>
            ) : null}
            {rows.map(row => (
              <View key={row.index} style={{ height: rowLineHeight * (row.trans ? 2 : 1) }}>
                {renderLine(row.index, { karaoke: row.index === displayIndex, dim: false })}
              </View>
            ))}
          </Animated.View>
        </View>
      ) : (
        <Text
          size={fontSize}
          color={unplayedColor}
          style={{ textAlign, fontFamily: lyricFontFamily }}
        >
          ...
        </Text>
      )}
    </TouchableOpacity>
  )
}

const styles = createStyle({
  container: {
    width: '100%',
    paddingVertical: CONTAINER_PADDING_VERTICAL,
    paddingLeft: 20,
    paddingRight: 20,
    overflow: 'visible',
  },
  stage: {
    position: 'relative',
    width: '100%',
    overflow: 'hidden',
  },
})

export default memo(MiniLyric)
