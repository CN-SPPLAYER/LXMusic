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
import { isCurrentWordLyricForced, useLrcPlay, useLyricLines } from '@/plugins/lyric'
import { createStyle } from '@/utils/tools'
import { scaleSizeW, setSpText } from '@/utils/pixelRatio'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import { useSettingValue } from '@/store/setting/hook'
import { usePlayDetailProfileValue } from '../usePlayDetailProfileValue'
import LyricWord from './LyricWord'
import { buildSyncedWords } from './syncedWordLyric'
import { useLyricFontFamily } from '@/core/lyricFont'
import useLyricColors from '@/utils/hooks/useLyricColors'

const CONTAINER_PADDING_VERTICAL = 10
const MAX_PREVIEW_LINES = 5

const SLIDE_OUT = scaleSizeW(12)
const SLIDE_IN = scaleSizeW(16)
const HANDOFF_TIMING = {
  duration: 260,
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
  const { line: activeLine } = useLrcPlay()
  const { lyricLines, wordLines } = useLyricLines()
  const isWordLyricEnabled = useSettingValue('player.isEnableWordByWordLyric')
  const shouldShowWordLyric = isWordLyricEnabled || isCurrentWordLyricForced()
  const textAlign = usePlayDetailProfileValue('playDetail.style.miniLyricAlign')
  const miniLyricFontSize = usePlayDetailProfileValue('playDetail.style.miniLyricFontSize')

  const fontFamily = useLyricFontFamily()
  const fontWeight = useSettingValue('player.isLyricBold') ? '700' : '400'
  const fontSize = miniLyricFontSize / 10
  const rowLineHeight = Math.ceil(setSpText(fontSize) * 1.45)

  const lyricColors = useLyricColors()
  const activeColor = lyricColors?.active ?? (theme.isDark ? theme['c-font'] : theme['c-primary'])
  const unplayedColor = lyricColors?.wordUnplayed ?? theme['c-300']
  const translationColor = lyricColors?.activeTranslation ?? activeColor
  const placeholderColor = lyricColors?.inactiveTranslation ?? theme['c-font-label']


  const [previousIndex, setDisplayIndex] = useState(activeLine)
  const [outgoingIndex, setOutgoingIndex] = useState<number | null>(null)
  const previousLines = useRef(lyricLines)
  const sameLyrics = previousLines.current === lyricLines
  const displayIndex = sameLyrics ? previousIndex : activeLine
  const displayIndexRef = useRef(activeLine)
  const transitionIdRef = useRef(0)
  const transitionRunningRef = useRef(false)
  const handoff = useSharedValue(1)
  const direction = useSharedValue(1)
  const slideMotion = useSharedValue(1)

  const finishHandoff = useCallback((transitionId: number) => {
    if (transitionId !== transitionIdRef.current) return
    transitionRunningRef.current = false
    setOutgoingIndex(null)
  }, [])

  useEffect(() => {
    const prev = displayIndexRef.current
    const changed = previousLines.current !== lyricLines
    previousLines.current = lyricLines
    if (!changed && prev === activeLine) return

    transitionIdRef.current += 1
    const transitionId = transitionIdRef.current
    cancelAnimation(handoff)

    if (
      changed ||
      activeLine < 0 ||
      prev < 0 ||
      !lyricLines[prev] ||
      !lyricLines[activeLine] ||
      transitionRunningRef.current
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
        if (finished) runOnJS(finishHandoff)(transitionId)
      }
    )
  }, [activeLine, lyricLines, handoff, direction, slideMotion, finishHandoff])


  const rows: MiniRow[] | null = useMemo(() => {
    const usable = (availableHeight ?? Infinity) - CONTAINER_PADDING_VERTICAL * 2
    const maxRows = Math.min(MAX_PREVIEW_LINES, Math.max(1, Math.floor(usable / rowLineHeight)))
    const out: MiniRow[] = []
    let usedRows = 0
    for (let i = displayIndex < 0 ? 0 : displayIndex; i < lyricLines.length; i++) {
      if (out.length >= MAX_PREVIEW_LINES) break
      const line = lyricLines[i]
      if (!line) break
      const trans = line.extendedLyrics.find(text => text.trim()) ?? null
      const need = 1 + (trans ? 1 : 0)
      if (out.length && usedRows + need > maxRows) break
      out.push({ index: i, text: line.text, trans, active: i === displayIndex })
      usedRows += need
    }
    return out
  }, [availableHeight, rowLineHeight, displayIndex, lyricLines])

  const timingFor = (index: number) => {
    const line = lyricLines[index]
    const words = wordLines[index]
    const wordTotal = words?.length
      ? words[words.length - 1].startTime + words[words.length - 1].time
      : 4000
    const nextTime = lyricLines[index + 1]?.time ?? Infinity
    const total = Math.min(wordTotal, nextTime - (line?.time ?? 0))
    return { lineTime: line?.time ?? 0, total: total > 0 ? total : 4000, dissolveAt: Number.isFinite(nextTime) ? nextTime : undefined }
  }

  const outgoingStyle = useAnimatedStyle(() => ({
    opacity: interpolate(handoff.value, [0, 0.4, 1], [1, 0, 0], Extrapolation.CLAMP),
    transform: [
      {
        translateY:
          -direction.value *
          slideMotion.value *
          interpolate(handoff.value, [0, 0.4, 1], [0, SLIDE_OUT, SLIDE_OUT], Extrapolation.CLAMP),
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
    const trans = line.extendedLyrics.find(text => text.trim()) ?? null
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
            unplayedColor={unplayedColor}
            playedColor={activeColor}
            fontWeight={fontWeight}
            isActive={true}
            holdReadColor
            allowDissolve={false}
            size={fontSize}
            textAlign={textAlign}
            scrollWhenOverflow={true}
            numberOfLines={1}
            lineHeight={rowLineHeight}
            rowLabel={`${labelPrefix}当前行`}
          />
          {trans ? (
            <LyricWord
              text={trans}
              words={buildSyncedWords(trans, words)}
              lineTime={timing.lineTime}
              total={timing.total}
            dissolveAt={timing.dissolveAt}
              unplayedColor={unplayedColor}
              playedColor={translationColor}
              fontWeight={fontWeight}
            isActive={true}
            holdReadColor
            allowDissolve={false}
              size={fontSize}
              textAlign={textAlign}
              scrollWhenOverflow={true}
              numberOfLines={1}
              lineHeight={rowLineHeight}
              rowLabel={`${labelPrefix}翻译行`}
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
          style={{ fontFamily, fontWeight, textAlign, lineHeight: rowLineHeight }}
        >
          {line.text}
        </Text>
        {trans ? (
          <Text
            numberOfLines={1}
            size={fontSize}
            color={placeholderColor}
            style={{ fontFamily, fontWeight, textAlign, lineHeight: rowLineHeight, opacity: 0.8 }}
          >
            {trans}
          </Text>
        ) : null}
      </Fragment>
    )
  }

  const previewRows = (rows ?? []).filter((r) => r.index !== displayIndex && r.index > displayIndex)
  const outgoingLyric = sameLyrics && outgoingIndex != null ? lyricLines[outgoingIndex] : null
  const hasContent = (rows ? rows.length > 0 : !!lyricLines[displayIndex]) || outgoingLyric != null

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={[styles.container, style, availableHeight ? { minHeight: availableHeight } : null]}
    >
      {hasContent ? (
        <View style={styles.stage}>
          {outgoingIndex != null && outgoingLyric ? (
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
        <Text size={fontSize} color={placeholderColor} style={{ textAlign }}>
          ...
        </Text>
      )}
    </TouchableOpacity>
  )
}

const styles = createStyle({
  container: {
    paddingVertical: CONTAINER_PADDING_VERTICAL,
    paddingLeft: 20,
    paddingRight: 20,
    overflow: 'hidden',
  },
  stage: {
    width: '100%',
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
