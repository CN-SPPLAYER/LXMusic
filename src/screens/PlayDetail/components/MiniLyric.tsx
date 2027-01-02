import { memo, useCallback, useMemo, useState } from 'react'
import { TouchableOpacity, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native'
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { useLyricFontFamily } from '@/core/lyricFont'
import { useLyricLines, type Word } from '@/plugins/lyric'
import { createStyle } from '@/utils/tools'
import { setSpText } from '@/utils/pixelRatio'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import { useSettingValue } from '@/store/setting/hook'
import useLyricColors from '@/utils/hooks/useLyricColors'
import { usePlayDetailProfileValue } from '../usePlayDetailProfileValue'
import { lyricReadOpacity } from '@/core/player/lyricTimeline'
import { creditNames } from './CreditAvatars'
import InterludeDots, { isBreathingInterlude, wordInterludeStart } from './InterludeDots'
import LyricWord from './LyricWord'
import QueWordLine from './QueWordLine'
import { buildSyncedWords } from './syncedWordLyric'
import { useActiveLyricLine } from './useActiveLyricLine'

const CONTAINER_PADDING_VERTICAL = 10
const MAX_PREVIEW_LINES = 12
const PREPARED_LINES = 3
const HANDOFF_TIMING = {
  duration: 300,
  easing: Easing.bezier(0.25, 0.1, 0.25, 1),
}

type MiniRowProps = {
  index: number
  lineTime: number
  nextLineTime: number
  text: string
  translation?: string
  words: Word[] | null
  wordEnabled: boolean
  timed: boolean
  blank: boolean
  currentLine: Readonly<SharedValue<number>>
  clock: Readonly<SharedValue<number>>
  width: number
  fontSize: number
  fontSizeSp: number
  lineHeight: number
  fontFamily: string
  fontWeight: '400' | '700'
  textAlign: 'left' | 'center' | 'right'
  playedColor: string
  unplayedColor: string
  activeTranslation: string
  inactiveTranslation: string
  labelPrefix: string
}

const MiniRow = memo(({
  index, lineTime, nextLineTime, text, translation, words, wordEnabled, timed, blank,
  currentLine, clock, width, fontSize, fontSizeSp, lineHeight, fontFamily, fontWeight,
  textAlign, playedColor, unplayedColor, activeTranslation, inactiveTranslation, labelPrefix,
}: MiniRowProps) => {
  const baseStyle = { textAlign, fontFamily, fontWeight, fontSize, lineHeight, includeFontPadding: false }
  const isCredit = useMemo(() => wordEnabled && creditNames(text).length > 0, [wordEnabled, text])
  const fadeStart = useMemo(
    () => isCredit ? wordInterludeStart(lineTime, nextLineTime, words) ?? nextLineTime : Infinity,
    [isCredit, lineTime, nextLineTime, words]
  )
  const progressOpacity = useDerivedValue(() => {
    if (currentLine.value < index || (isCredit && !words?.length) || (!timed && !!words?.length)) return 0
    return lyricReadOpacity(clock.value, fadeStart)
  }, [currentLine, index, isCredit, words, timed, clock, fadeStart])
  const mainStyle = useAnimatedStyle(() => ({
    color: interpolateColor(progressOpacity.value, [0, 1], [unplayedColor, playedColor]),
  }), [progressOpacity, playedColor, unplayedColor])
  const translationStyle = useAnimatedStyle(() => ({
    color: interpolateColor(progressOpacity.value, [0, 1], [inactiveTranslation, activeTranslation]),
  }), [progressOpacity, activeTranslation, inactiveTranslation])
  const sungPosition = useDerivedValue(() => {
    if (currentLine.value < index) return lineTime - 1
    return Math.min(clock.value, nextLineTime - 0.001)
  }, [clock, currentLine, index, lineTime, nextLineTime])
  const translationWords = useMemo(
    () => timed && translation ? buildSyncedWords(translation, words) : null,
    [timed, translation, words]
  )
  const lastWord = words?.[words.length - 1]
  const total = Math.max(1, Math.min(lastWord ? lastWord.startTime + lastWord.time : 4000, nextLineTime - lineTime))

  const renderText = (value: string, secondary: boolean) => {
    const color = secondary ? activeTranslation : playedColor
    const idle = secondary ? inactiveTranslation : unplayedColor
    const plain = (
      <Animated.Text numberOfLines={1} style={[baseStyle, secondary ? translationStyle : mainStyle]}>
        {value}
      </Animated.Text>
    )
    if (!timed || (isCredit && !words?.length)) return plain
    const rowWords = secondary ? translationWords : words
    const fallback = (
      <LyricWord text={value} words={rowWords ?? words} lineTime={lineTime} total={total} size={fontSizeSp}
        numberOfLines={1} scrollWhenOverflow lineHeight={lineHeight} textAlign={textAlign}
        fontWeight={fontWeight} isActive positionMs={sungPosition} readOpacity={progressOpacity} playedColor={color}
        unplayedColor={idle} rowLabel={labelPrefix + (secondary ? '翻译行' : '歌词行')} />
    )
    return rowWords?.length ? (
      <QueWordLine words={rowWords} lineTime={lineTime} nextLineTime={nextLineTime}
        width={width} fontSize={fontSize} lineHeight={lineHeight} textAlign={textAlign}
        fontWeight={fontWeight} playedColor={color} unplayedColor={idle} fallback={fallback}
        positionMs={sungPosition} readOpacity={progressOpacity} singleLine keepPlayed scrollWhenOverflow
        enableLift={false} unplayedAlpha={1} />
    ) : fallback
  }

  return (
    <>
      {!blank ? renderText(text, false) : null}
      {translation ? renderText(translation, true) : null}
      {blank && isBreathingInterlude(lineTime, nextLineTime) ? (
        <InterludeDots startTimeMs={lineTime} endTimeMs={nextLineTime} playedColor={playedColor}
          unplayedColor={unplayedColor} fontSize={fontSizeSp} lineHeight={lineHeight}
          align={textAlign} positionMs={clock} fixedHeight />
      ) : null}
    </>
  )
})

const MiniLyric = ({
  onPress,
  style,
  labelPrefix = '',
  availableHeight,
}: {
  onPress?: () => void
  style?: StyleProp<ViewStyle>
  labelPrefix?: string
  availableHeight?: number
}) => {
  const theme = useTheme()
  const { lyricLines, wordLines, forced, offsetMs } = useLyricLines()
  const { currentLine, windowLine, position, source, clockGeneration } = useActiveLyricLine(lyricLines, offsetMs)
  const wordLyricEnabled = useSettingValue('player.isEnableWordByWordLyric')
  const isLyricBold = useSettingValue('player.isLyricBold')
  const textAlign = usePlayDetailProfileValue('playDetail.style.miniLyricAlign')
  const fontSizeSp = usePlayDetailProfileValue('playDetail.style.miniLyricFontSize') / 10
  const fontFamily = useLyricFontFamily()
  const [width, setWidth] = useState(0)
  const fontSize = setSpText(fontSizeSp)
  const lineHeight = Math.ceil(fontSize * 1.45)
  const fontWeight = isLyricBold ? '700' : '400'
  const maxRows = availableHeight && availableHeight > 0
    ? Math.max(1, Math.min(MAX_PREVIEW_LINES, Math.floor((availableHeight - CONTAINER_PADDING_VERTICAL * 2) / lineHeight)))
    : 1

  const lyricColors = useLyricColors()
  const playedColor = lyricColors?.active ?? (theme.isDark ? theme['c-font'] : theme['c-primary'])
  const unplayedColor = lyricColors?.wordUnplayed ?? theme['c-300']
  const activeTranslation = lyricColors?.activeTranslation ?? playedColor
  const inactiveTranslation = lyricColors?.inactiveTranslation ?? unplayedColor

  const layout = useMemo(() => {
    let top = 0
    const rows = lyricLines.map((line, index) => {
      const translation = line.extendedLyrics.find((lrc) => lrc.trim() !== '')
      const nextLineTime = lyricLines[index + 1]?.time ?? Infinity
      const blank = !line.text.trim() && !translation
      const row = { index, top, height: lineHeight * (translation ? 2 : 1), translation, nextLineTime, blank }
      top += row.height
      return row
    })
    const heights = rows.map((row, index) => {
      const capacity = Math.max(row.height, maxRows * lineHeight)
      let height = row.height
      for (let i = index + 1; i < rows.length && height + rows[i].height <= capacity; i++) height += rows[i].height
      return height
    })
    return { rows, heights, offsets: rows.map((row) => row.top) }
  }, [lyricLines, lineHeight, maxRows])

  const offsets = layout.offsets
  const trackY = useSharedValue(offsets[Math.max(0, windowLine)] ?? 0)
  const first = Math.max(0, windowLine - PREPARED_LINES)
  const limit = Math.min(layout.rows.length, Math.max(0, windowLine) + maxRows + PREPARED_LINES)
  const visibleLine = useDerivedValue(() => Math.min(Math.max(first, currentLine.value), Math.max(first, limit - 1)))
  useAnimatedReaction(
    () => {
      const index = Math.max(0, currentLine.value)
      return { index, mounted: index >= first && index < limit, source, generation: clockGeneration.value, lineHeight }
    },
    (next, previous) => {
      if (!next.mounted) return
      const target = offsets[next.index] ?? 0
      const sameGeometry = previous?.mounted && previous.source === next.source && previous.lineHeight === next.lineHeight
      if (sameGeometry && previous.generation === next.generation && previous.index === next.index) return
      const advancing = sameGeometry && previous.generation === next.generation &&
        next.index > previous.index && next.index - previous.index <= PREPARED_LINES
      trackY.value = advancing
        ? withTiming(target, HANDOFF_TIMING)
        : target
    },
    [currentLine, first, limit, source, clockGeneration, lineHeight, offsets, trackY]
  )
  const trackStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -trackY.value }] }), [trackY])
  const heights = layout.heights
  const stageStyle = useAnimatedStyle(() => ({ height: heights[visibleLine.value] ?? lineHeight }),
    [heights, visibleLine, lineHeight])
  const handleLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    const measured = nativeEvent.layout.width
    if (measured > 0) setWidth((previous) => Math.abs(previous - measured) < 0.5 ? previous : measured)
  }, [])

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7}
      style={[styles.container, style, availableHeight ? { minHeight: availableHeight } : null]}>
      {layout.rows.length ? (
        <Animated.View onLayout={handleLayout} style={[styles.stage, stageStyle]}>
          <Animated.View style={[styles.track, trackStyle]}>
            {layout.rows.slice(first, limit).map((row) => (
              <View key={source + ':' + row.index} style={[styles.row, { top: row.top, height: row.height }]}>
                <MiniRow index={row.index} lineTime={lyricLines[row.index].time} nextLineTime={row.nextLineTime}
                  text={lyricLines[row.index].text} translation={row.translation}
                  words={wordLyricEnabled || forced ? wordLines[row.index] ?? null : null}
                  wordEnabled={wordLyricEnabled || forced}
                  timed={!row.blank && row.index <= Math.max(0, windowLine) + PREPARED_LINES && width > 0}
                  blank={row.blank} currentLine={currentLine} clock={position} width={width}
                  fontSize={fontSize} fontSizeSp={fontSizeSp} lineHeight={lineHeight} fontFamily={fontFamily}
                  fontWeight={fontWeight} textAlign={textAlign} playedColor={playedColor} unplayedColor={unplayedColor}
                  activeTranslation={activeTranslation} inactiveTranslation={inactiveTranslation} labelPrefix={labelPrefix} />
              </View>
            ))}
          </Animated.View>
        </Animated.View>
      ) : <Text size={fontSizeSp} color={inactiveTranslation} style={{ textAlign }}>...</Text>}
    </TouchableOpacity>
  )
}

const styles = createStyle({
  container: {
    width: '100%',
    paddingVertical: CONTAINER_PADDING_VERTICAL,
    paddingLeft: 20,
    paddingRight: 20,
  },
  stage: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  track: {
    width: '100%',
    height: '100%',
  },
  row: {
    position: 'absolute',
    width: '100%',
    overflow: 'hidden',
  },
})

export default memo(MiniLyric)
