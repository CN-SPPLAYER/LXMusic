import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { isCurrentWordLyricForced, useLrcSet, useLrcWordSet } from '@/plugins/lyric'
import { createStyle } from '@/utils/tools'
import { scaleSizeW, setSpText } from '@/utils/pixelRatio'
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
const MAX_PREVIEW_LINES = 2

const SLIDE_OUT = scaleSizeW(12)
const SLIDE_IN = scaleSizeW(16)
const HANDOFF_TIMING = {
  duration: 320,
  easing: Easing.bezier(0.25, 0.1, 0.25, 1),
}
const SEEK_HANDOFF_TIMING = {
  duration: 140,
  easing: Easing.out(Easing.quad),
}

type MiniRow = {
  index: number
  text: string
  trans: string | null
  active: boolean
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
  const lyricLines = useLrcSet()
  const wordLines = useLrcWordSet()
  const activeLine = useActiveLyricLine(lyricLines, 10)
  const isWordLyricEnabled = useSettingValue('player.isEnableWordByWordLyric')
  const shouldShowWordLyric = isWordLyricEnabled || isCurrentWordLyricForced()
  const dissolveEffect = !!useSettingValue('player.lyricDissolveEffect')
  const textAlign = usePlayDetailProfileValue('playDetail.style.miniLyricAlign')
  const miniLyricFontSize = usePlayDetailProfileValue('playDetail.style.miniLyricFontSize')
  const lyricFontFamily = useLyricFontFamily()

  const fontSize = miniLyricFontSize / 10
  const rowLineHeight = Math.ceil(setSpText(fontSize) * 1.45)

  const lyricColors = useLyricColors()
  const activeColor = lyricColors?.active ?? (theme.isDark ? theme['c-font'] : theme['c-primary'])
  const unplayedColor = lyricColors?.wordUnplayed ?? theme['c-300']
  const translationColor = lyricColors?.activeTranslation ?? activeColor
  const placeholderColor = lyricColors?.inactiveTranslation ?? theme['c-font-label']

  const [displayIndex, setDisplayIndex] = useState(activeLine)
  const [outgoingIndex, setOutgoingIndex] = useState<number | null>(null)
  const displayIndexRef = useRef(activeLine)
  const transitionIdRef = useRef(0)
  const transitionRunningRef = useRef(false)
  const prevLyricLinesRef = useRef(lyricLines)
  const handoff = useSharedValue(1)
  const direction = useSharedValue(1)
  const slideMotion = useSharedValue(1)

  const finishHandoff = useCallback((transitionId: number) => {
    if (transitionId !== transitionIdRef.current) return
    transitionRunningRef.current = false
    setOutgoingIndex(null)
  }, [])

  const handleHandoff = useCallback((finished: boolean | undefined, transitionId: number) => {
    if (finished) finishHandoff(transitionId)
  }, [finishHandoff])

  useEffect(() => {
    const linesChanged = prevLyricLinesRef.current !== lyricLines
    prevLyricLinesRef.current = lyricLines
    const prev = displayIndexRef.current
    if (!linesChanged && prev === activeLine) return

    transitionIdRef.current += 1
    const transitionId = transitionIdRef.current
    cancelAnimation(handoff)

    if (
      linesChanged ||
      activeLine < 0 ||
      prev < 0 ||
      !lyricLines[prev] ||
      !lyricLines[activeLine]
    ) {
      transitionRunningRef.current = false
      displayIndexRef.current = activeLine
      setOutgoingIndex(null)
      setDisplayIndex(activeLine)
      handoff.value = 1
      return
    }

    const delta = activeLine - prev
    direction.value = delta >= 0 ? 1 : -1
    slideMotion.value = Math.abs(delta) === 1 ? 1 : 0
    transitionRunningRef.current = true
    displayIndexRef.current = activeLine
    setOutgoingIndex(prev)
    setDisplayIndex(activeLine)
    handoff.value = 0
    handoff.value = withTiming(
      1,
      Math.abs(delta) === 1 ? HANDOFF_TIMING : SEEK_HANDOFF_TIMING,
      (finished) => {
        if (finished) runOnJS(handleHandoff)(finished, transitionId)
      }
    )
  }, [activeLine, lyricLines, handoff, direction, slideMotion, handleHandoff])

  const rows: MiniRow[] | null = useMemo(() => {
    if (!availableHeight || availableHeight <= 0) return null
    const maxRows = Math.max(
      1,
      Math.floor((availableHeight - CONTAINER_PADDING_VERTICAL * 2) / rowLineHeight)
    )
    const out: MiniRow[] = []
    let usedRows = 0
    for (let i = displayIndex < 0 ? 0 : displayIndex; i < lyricLines.length; i++) {
      if (out.length >= MAX_PREVIEW_LINES) break
      const line = lyricLines[i]
      if (!line) break
      const trans = line.extendedLyrics.length > 0 ? line.extendedLyrics[0] : null
      const need = trans ? 2 : 1
      if (out.length > 0 && usedRows + need > maxRows) break
      out.push({ index: i, text: line.text, trans, active: i === displayIndex })
      usedRows += need
    }
    return out
  }, [availableHeight, displayIndex, lyricLines, rowLineHeight])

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

  const syncedTranslations = useMemo(
    () =>
      lyricLines.map((line, index) => {
        const words = shouldShowWordLyric ? wordLines[index] : null
        if (!words?.length || !line.extendedLyrics.length) return []
        return line.extendedLyrics.map((lrc) => buildSyncedWords(lrc, words))
      }),
    [lyricLines, wordLines, shouldShowWordLyric]
  )

  const outgoingStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY:
          -direction.value *
          slideMotion.value *
          interpolate(handoff.value, [0, 1], [0, SLIDE_OUT], Extrapolation.CLAMP),
      },
    ],
  }))

  const incomingStyle = useAnimatedStyle(() => ({
    opacity: interpolate(handoff.value, [0, 0.25, 0.8, 1], [0, 0, 1, 1], Extrapolation.CLAMP),
    transform: [
      {
        translateY:
          direction.value *
          slideMotion.value *
          interpolate(handoff.value, [0, 0.25, 1], [SLIDE_IN, SLIDE_IN, 0], Extrapolation.CLAMP),
      },
    ],
  }))

  const renderLine = (index: number, opts: { karaoke: boolean; dim: boolean }) => {
    const line = lyricLines[index]
    if (!line) return null
    const trans = line.extendedLyrics.length > 0 ? line.extendedLyrics[0] : null
    const words = shouldShowWordLyric ? wordLines[index] : null
    const timing = timingFor(index)
    if (opts.karaoke) {
      return (
        <Fragment key={`g-${index}`}>
          <LyricWord
            text={line.text}
            words={words}
            lineTime={timing.lineTime}
            total={timing.total}
            dissolveAt={timing.dissolveAt}
            unplayedColor={opts.dim ? activeColor : unplayedColor}
            playedColor={activeColor}
            isActive={true}
            size={fontSize}
            textAlign={textAlign}
            scrollWhenOverflow={true}
            numberOfLines={1}
            lineHeight={rowLineHeight}
            rowLabel={`${labelPrefix}当前行`}
            allowDissolve={true}
          />
          {trans ? (
            <LyricWord
              text={trans}
              words={syncedTranslations[index]?.[0] ?? null}
              lineTime={timing.lineTime}
              total={timing.total}
              dissolveAt={timing.dissolveAt}
              unplayedColor={opts.dim ? translationColor : unplayedColor}
              playedColor={translationColor}
              isActive={true}
              size={fontSize}
              textAlign={textAlign}
              scrollWhenOverflow={true}
              numberOfLines={1}
              lineHeight={rowLineHeight}
              rowLabel={`${labelPrefix}翻译行`}
              allowDissolve={true}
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
          color={opts.dim ? placeholderColor : unplayedColor}
          style={{
            textAlign,
            lineHeight: rowLineHeight,
            includeFontPadding: false,
            fontFamily: lyricFontFamily,
          }}
        >
          {line.text}
        </Text>
        {trans ? (
          <Text
            numberOfLines={1}
            size={fontSize}
            color={placeholderColor}
            style={{
              textAlign,
              lineHeight: rowLineHeight,
              opacity: 0.8,
              includeFontPadding: false,
              fontFamily: lyricFontFamily,
            }}
          >
            {trans}
          </Text>
        ) : null}
      </Fragment>
    )
  }

  const previewRows = (rows ?? []).filter((r) => r.index !== displayIndex && r.index > displayIndex)
  const outgoingLyric = outgoingIndex != null ? lyricLines[outgoingIndex] : null
  const outgoingDissolved =
    dissolveEffect && shouldShowWordLyric && (wordLines[outgoingIndex ?? -1]?.length ?? 0) > 0
  const hasContent = (rows ? rows.length > 0 : !!lyricLines[displayIndex]) || outgoingLyric != null

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={[styles.container, style, availableHeight ? { minHeight: availableHeight } : null]}
    >
      {hasContent ? (
        <View style={styles.stage}>
          {outgoingIndex != null && outgoingLyric && !outgoingDissolved ? (
            <Animated.View pointerEvents="none" style={[styles.layer, outgoingStyle]}>
              {renderLine(outgoingIndex, { karaoke: false, dim: true })}
            </Animated.View>
          ) : null}
          <Animated.View style={incomingStyle}>
            {renderLine(displayIndex, { karaoke: true, dim: false })}
            {previewRows.map((row) => (
              <Fragment key={`p-${row.index}`}>
                {renderLine(row.index, { karaoke: false, dim: true })}
              </Fragment>
            ))}
          </Animated.View>
        </View>
      ) : (
        <Text
          size={fontSize}
          color={placeholderColor}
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
  },
  layer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
  },
})

export default memo(MiniLyric)
