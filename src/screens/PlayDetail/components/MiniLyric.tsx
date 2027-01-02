import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { TouchableOpacity, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { isCurrentWordLyricForced, useLrcPlay, useLyricLines } from '@/plugins/lyric'
import { createStyle } from '@/utils/tools'
import { setSpText } from '@/utils/pixelRatio'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import { useSettingValue } from '@/store/setting/hook'
import { usePlayDetailProfileValue } from '../usePlayDetailProfileValue'
import LyricWord from './LyricWord'
import QueWordLine from './QueWordLine'
import { buildSyncedWords } from './syncedWordLyric'
import useLyricColors from '@/utils/hooks/useLyricColors'

const CONTAINER_PADDING_VERTICAL = 10
const MAX_PREVIEW_LINES = 12

const HANDOFF_TIMING = {
  duration: 300,
  easing: Easing.bezier(0.25, 0.1, 0.25, 1),
}

type MiniRow = {
  index: number
  text: string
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
  const { width: windowWidth } = useWindowDimensions()
  const { line: activeLine } = useLrcPlay()
  const { lyricLines, wordLines } = useLyricLines()
  const isWordLyricEnabled = useSettingValue('player.isEnableWordByWordLyric')
  const shouldShowWordLyric = isWordLyricEnabled || isCurrentWordLyricForced()
  const isLyricBold = useSettingValue('player.isLyricBold')
  const textAlign = usePlayDetailProfileValue('playDetail.style.miniLyricAlign')
  const miniLyricFontSize = usePlayDetailProfileValue('playDetail.style.miniLyricFontSize')

  const [containerWidth, setContainerWidth] = useState(0)
  const fontSize = miniLyricFontSize / 10
  const skiaFontSize = setSpText(fontSize)
  const rowLineHeight = Math.ceil(skiaFontSize * 1.45)
  const lyricWidth = Math.max(1, (containerWidth > 0 ? containerWidth : windowWidth) - 40)
  const fontWeight = isLyricBold ? ('700' as const) : ('400' as const)

  const lyricColors = useLyricColors()
  const activeColor = lyricColors?.active ?? (theme.isDark ? theme['c-font'] : theme['c-primary'])
  const unplayedColor = lyricColors?.wordUnplayed ?? theme['c-300']
  const translationColor = lyricColors?.activeTranslation ?? activeColor
  const translationUnplayed = lyricColors?.inactiveTranslation ?? unplayedColor
  const placeholderColor = lyricColors?.inactiveTranslation ?? theme['c-font-label']

  const [displayed, setDisplayIndex] = useState(activeLine)
  const linesRef = useRef(lyricLines)
  const sameSong = linesRef.current === lyricLines
  const displayIndex = sameSong ? displayed : activeLine
  const [outgoingIndex, setOutgoingIndex] = useState<number | null>(null)
  const [slideDirection, setSlideDirection] = useState(1)
  const displayIndexRef = useRef(activeLine)
  const transitionIdRef = useRef(0)
  const transitionRunningRef = useRef(false)
  const handoff = useSharedValue(1)
  const outgoingReadOpacity = useSharedValue(1)

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width
    if (width > 0) setContainerWidth((prev) => Math.abs(prev - width) < 0.5 ? prev : width)
  }, [])

  const finishHandoff = useCallback((transitionId: number) => {
    if (transitionId !== transitionIdRef.current) return
    transitionRunningRef.current = false
    setOutgoingIndex(null)
  }, [])

  useEffect(() => {
    const prev = displayIndexRef.current
    const changed = linesRef.current !== lyricLines
    linesRef.current = lyricLines
    if (!changed && prev === activeLine) return

    transitionIdRef.current += 1
    cancelAnimation(handoff)

    const adjacent = Math.abs(activeLine - prev) === 1
    if (
      changed ||
      activeLine < 0 ||
      prev < 0 ||
      !lyricLines[prev] ||
      !lyricLines[activeLine] ||
      transitionRunningRef.current ||
      !adjacent
    ) {
      transitionRunningRef.current = false
      displayIndexRef.current = activeLine
      setOutgoingIndex(null)
      setDisplayIndex(activeLine)
      handoff.value = 1
      return
    }

    const delta = activeLine - prev
    setSlideDirection(delta >= 0 ? 1 : -1)
    transitionRunningRef.current = true
    displayIndexRef.current = activeLine
    setOutgoingIndex(prev)
    setDisplayIndex(activeLine)
  }, [activeLine, lyricLines, handoff])

  useLayoutEffect(() => {
    if (outgoingIndex == null) return
    const transitionId = transitionIdRef.current
    handoff.value = 0
    handoff.value = withTiming(1, HANDOFF_TIMING, (finished) => {
      if (finished) runOnJS(finishHandoff)(transitionId)
    })
  }, [outgoingIndex, handoff, finishHandoff])

  const rows = useMemo<MiniRow[]>(() => {
    const maxRows = availableHeight && availableHeight > 0
      ? Math.max(1, Math.min(MAX_PREVIEW_LINES, Math.floor((availableHeight - CONTAINER_PADDING_VERTICAL * 2) / rowLineHeight)))
      : 1
    const out: MiniRow[] = []
    let usedRows = 0
    for (let i = displayIndex < 0 ? 0 : displayIndex; i < lyricLines.length; i++) {
      const line = lyricLines[i]
      if (!line) break
      const trans = line.extendedLyrics.find((lrc) => lrc.trim() !== '') ?? null
      const need = trans ? 2 : 1
      if (out.length > 0 && usedRows + need > maxRows) break
      out.push({ index: i, text: line.text, trans })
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
    return {
      lineTime: line?.time ?? 0,
      total: total > 0 ? total : 4000,
      nextLineTime: nextTime,
    }
  }

  const outgoingLyric = sameSong && outgoingIndex != null ? lyricLines[outgoingIndex] : null
  const outgoingTrans = outgoingLyric?.extendedLyrics.find((lrc) => lrc.trim() !== '') ?? null
  const outgoingHeight = outgoingLyric ? rowLineHeight * (1 + (outgoingTrans ? 1 : 0)) : 0
  const visibleRows = rows.reduce((count, row) => count + (row.trans ? 2 : 1), 0)
  const trackStyle = useAnimatedStyle(() => {
    const progress = handoff.value
    const distance = slideDirection >= 0
      ? outgoingHeight * progress
      : visibleRows * rowLineHeight * (1 - progress)
    return { transform: [{ translateY: -distance }] }
  }, [outgoingHeight, slideDirection, visibleRows, rowLineHeight])

  const renderLine = (index: number, opts: { karaoke: boolean; dim: boolean; outgoing?: boolean }) => {
    const line = lyricLines[index]
    if (!line) return null
    const trans = line.extendedLyrics.find((lrc) => lrc.trim() !== '') ?? null
    const words = shouldShowWordLyric ? wordLines[index] : null
    const timing = timingFor(index)
    const lastWordEnd = words?.length
      ? timing.lineTime + words[words.length - 1].startTime + words[words.length - 1].time
      : -1
    const interludeStart = Number.isFinite(timing.nextLineTime) && lastWordEnd > 0 && timing.nextLineTime - lastWordEnd > 2500
      ? lastWordEnd
      : 0
    if (opts.karaoke) {
      const mainFallback = (
        <LyricWord
          text={line.text}
          words={words}
          lineTime={timing.lineTime}
          total={timing.total}
          unplayedColor={unplayedColor}
          playedColor={activeColor}
          isActive={true}
          interludeStart={interludeStart}
          size={fontSize}
          textAlign={textAlign}
          fontWeight={fontWeight}
          scrollWhenOverflow={true}
          numberOfLines={1}
          lineHeight={rowLineHeight}
          rowLabel={`${labelPrefix}当前行`}
        />
      )
      const transWords = trans ? buildSyncedWords(trans, words) : null
      const transFallback = trans ? (
        <LyricWord
          text={trans}
          words={words}
          lineTime={timing.lineTime}
          total={timing.total}
          unplayedColor={translationUnplayed}
          playedColor={translationColor}
          isActive={true}
          interludeStart={interludeStart}
          size={fontSize}
          textAlign={textAlign}
          fontWeight={fontWeight}
          scrollWhenOverflow={true}
          numberOfLines={1}
          lineHeight={rowLineHeight}
          rowLabel={`${labelPrefix}翻译行`}
        />
      ) : null
      return (
        <Fragment key={`g-${index}`}>
          {words?.length ? (
            <QueWordLine
              words={words}
              lineTime={timing.lineTime}
              nextLineTime={timing.nextLineTime}
              fallback={mainFallback}
              singleLine
              width={lyricWidth}
              fontSize={skiaFontSize}
              lineHeight={rowLineHeight}
              textAlign={textAlign}
              fontWeight={fontWeight}
              playedColor={activeColor}
              unplayedColor={unplayedColor}
              keepPlayed
              holdReadColor={!!opts.outgoing}
              readOpacity={opts.outgoing ? outgoingReadOpacity : undefined}
              scrollWhenOverflow
              enableLift={false}
              unplayedAlpha={1}
            />
          ) : mainFallback}
          {trans ? (
            transWords?.length ? (
              <QueWordLine
                words={transWords}
                lineTime={timing.lineTime}
                nextLineTime={timing.nextLineTime}
                fallback={transFallback!}
                singleLine
                width={lyricWidth}
                fontSize={skiaFontSize}
                lineHeight={rowLineHeight}
                textAlign={textAlign}
                fontWeight={fontWeight}
                playedColor={translationColor}
                unplayedColor={translationUnplayed}
                keepPlayed
                holdReadColor={!!opts.outgoing}
                readOpacity={opts.outgoing ? outgoingReadOpacity : undefined}
                scrollWhenOverflow
                enableLift={false}
                unplayedAlpha={1}
              />
            ) : transFallback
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
          style={{ textAlign, lineHeight: rowLineHeight, fontWeight }}
        >
          {line.text}
        </Text>
        {trans ? (
          <Text
            numberOfLines={1}
            size={fontSize}
            color={placeholderColor}
            style={{ textAlign, lineHeight: rowLineHeight, opacity: 0.8, fontWeight }}
          >
            {trans}
          </Text>
        ) : null}
      </Fragment>
    )
  }

  const hasContent = rows.length > 0 || outgoingLyric != null
  const outgoingBlock = outgoingIndex != null && outgoingLyric ? (
    <View key={`o-${outgoingIndex}`} pointerEvents="none" style={{ height: outgoingHeight }}>
      {renderLine(outgoingIndex, { karaoke: true, dim: true, outgoing: true })}
    </View>
  ) : null
  const rowsBlock = rows.map((row) => (
    <View key={row.index} style={{ height: rowLineHeight * (row.trans ? 2 : 1) }}>
      {renderLine(row.index, { karaoke: row.index === displayIndex, dim: false })}
    </View>
  ))

  return (
    <TouchableOpacity
      onPress={onPress}
      onLayout={handleLayout}
      activeOpacity={0.7}
      style={[styles.container, style, availableHeight ? { minHeight: availableHeight } : null]}
    >
      {hasContent ? (
        <View style={[styles.stage, { height: visibleRows * rowLineHeight }]}>
          <Animated.View style={trackStyle}>
            {slideDirection >= 0 ? (
              <>
                {outgoingBlock}
                {rowsBlock}
              </>
            ) : (
              <>
                {rowsBlock}
                {outgoingBlock}
              </>
            )}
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