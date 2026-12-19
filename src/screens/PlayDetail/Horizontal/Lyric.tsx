import { memo, useMemo, useEffect, useRef, useCallback, useState } from 'react'
import {
  View,
  FlatList,
  type FlatListProps,
  type NativeSyntheticEvent,
  type NativeScrollEvent,
  type LayoutChangeEvent,
  TouchableOpacity,
  PanResponder,
} from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import {
  type Line,
  type WordLines,
  isCurrentWordLyricForced,
  useLrcPlay,
  useLrcSet,
  useLrcWordSet,
} from '@/plugins/lyric'
import { createStyle } from '@/utils/tools'
import { updateSetting } from '@/core/common'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import { usePlayDetailProfileValue } from '../usePlayDetailProfileValue'
import { AnimatedColorText } from '@/components/common/Text'
import { setSpText } from '@/utils/pixelRatio'
import settingState from '@/store/setting/state'
import playerState from '@/store/player/state'
import PlayLine, { type PlayLineType } from '../components/PlayLine'
import LyricWord from '../components/LyricWord'
import { buildSyncedWords } from '../components/syncedWordLyric'
import useLyricColors, { type LyricColors } from '@/utils/hooks/useLyricColors'
import usePageScale from './usePageScale'
import { useLyricFontFamily } from '@/core/lyricFont'

type FlatListType = FlatListProps<Line>

interface LineProps {
  line: Line
  lineNum: number
  activeLine: number
  wordLines: WordLines
  nextLineTime: number
  onLayout: (lineNum: number, height: number, width: number) => void
  onPress: (index: number) => void
  lyricColors?: LyricColors | null
  previewFontSize?: number | null
}
const LrcLine = memo(
  ({
    line,
    lineNum,
    activeLine,
    wordLines,
    nextLineTime,
    onLayout,
    onPress,
    lyricColors,
    previewFontSize,
  }: LineProps) => {
    const theme = useTheme()
    const lrcFontSize = usePlayDetailProfileValue('playDetail.horizontal.style.lrcFontSize')
    const textAlign = usePlayDetailProfileValue('playDetail.style.align')
    const { s } = usePageScale()
    const isActive = activeLine == lineNum
    const isPlayed = lineNum < activeLine
    const [animateColor, setAnimateColor] = useState(isActive)
    const wasActiveRef = useRef(isActive)
    useEffect(() => {
      if (isActive) {
        wasActiveRef.current = true
        setAnimateColor(true)
        return
      }
      if (wasActiveRef.current) {
        wasActiveRef.current = false
        const timer = setTimeout(() => setAnimateColor(false), 220)
        return () => clearTimeout(timer)
      }
      setAnimateColor(false)
    }, [isActive])
    const size = (previewFontSize ?? lrcFontSize) / 10
    const lineHeight = Math.round(setSpText(size) * 1.3)
    const lyricFontFamily = useLyricFontFamily()
    const activeScale = useSharedValue(isActive ? 1.12 : 1)
    const rowWidth = useSharedValue(0)

    useEffect(() => {
      activeScale.value = withTiming(isActive ? 1.12 : 1, {
        duration: 640,
        easing: Easing.inOut(Easing.cubic),
      })
    }, [isActive, activeScale])
    const activeScaleStyle = useAnimatedStyle(() => {
      const scale = activeScale.value
      const alignFactor = textAlign === 'left' ? 1 : textAlign === 'right' ? -1 : 0
      const offset = (scale - 1) * rowWidth.value * 0.5 * alignFactor
      return { transform: [{ translateX: offset }, { scale }] }
    })
    const handleRowLayout = useCallback(
      (event: LayoutChangeEvent) => {
        rowWidth.value = event.nativeEvent.layout.width
      },
      [rowWidth]
    )

    const colors = useMemo(() => {
      if (lyricColors) {
        return isActive
          ? ([lyricColors.active, lyricColors.activeTranslation, 1] as const)
          : ([lyricColors.inactive, lyricColors.inactiveTranslation, 0.26] as const)
      }
      return isActive
        ? ([theme['c-primary'], theme['c-primary'], 1] as const)
        : ([theme['c-350'], theme['c-300'], 0.26] as const)
    }, [isActive, theme, lyricColors])

    const isWordLyricEnabled = useSettingValue('player.isEnableWordByWordLyric')
    const shouldShowWordLyric = isWordLyricEnabled || isCurrentWordLyricForced()
    const hasWordData = shouldShowWordLyric && !!wordLines[lineNum]?.length
    const isLyricBold = useSettingValue('player.isLyricBold')
    const activeOnlyWeight = isLyricBold || (isActive && !hasWordData) ? 'bold' : 'normal'
    const playedWeight = isLyricBold || ((isPlayed || isActive) && !hasWordData) ? 'bold' : 'normal'
    const wordPlayedColor = lyricColors ? lyricColors.active : theme['c-primary']
    const wordTranslationPlayedColor = lyricColors
      ? lyricColors.activeTranslation
      : theme['c-primary']
    const wordUnplayedColor = lyricColors?.wordUnplayed ?? theme['c-350']
    const mainWords = wordLines[lineNum]
    const translationWords = useMemo(
      () =>
        shouldShowWordLyric && mainWords?.length
          ? line.extendedLyrics.map((lrc) => buildSyncedWords(lrc, mainWords))
          : [],
      [shouldShowWordLyric, mainWords, line.extendedLyrics]
    )
    const wordTotal = mainWords?.length
      ? mainWords[mainWords.length - 1].startTime + mainWords[mainWords.length - 1].time
      : 4000
    const lineTotal = Math.min(wordTotal, nextLineTime - line.time)

    const handleLayout = ({ nativeEvent }: LayoutChangeEvent) => {
      onLayout(lineNum, nativeEvent.layout.height, nativeEvent.layout.width)
    }
    const handlePress = useCallback(() => {
      onPress(lineNum)
    }, [onPress, lineNum])
    return (
      <TouchableOpacity activeOpacity={0.7} onPress={handlePress}>
        <View style={styles.lineWrap}>
          <Animated.View onLayout={handleRowLayout} style={[{ width: '100%' }, activeScaleStyle]}>
        <View
          style={{
            ...styles.line,
            paddingTop: s(10),
            paddingBottom: s(10),
          }}
          onLayout={handleLayout}
        >
          {shouldShowWordLyric && wordLines[lineNum]?.length ? (
            <LyricWord
              text={line.text}
              words={wordLines[lineNum]}
              lineTime={line.time}
              total={lineTotal > 0 ? lineTotal : 4000}
              unplayedColor={wordUnplayedColor}
              playedColor={wordPlayedColor}
              isActive={isActive}
              size={size}
              textAlign={textAlign}
              fontWeight={activeOnlyWeight}
              lineHeight={lineHeight}
              rowLabel={`横屏主行${lineNum}`}
            />
          ) : (
            <AnimatedColorText
              style={{
                ...styles.lineText,
                textAlign,
                lineHeight,
                fontWeight: playedWeight,
                includeFontPadding: false,
                fontFamily: lyricFontFamily,
              }}
              textBreakStrategy="simple"
              color={colors[0]}
              opacity={colors[2]}
              opacityDuration={200}
              size={size}
              animate={isActive || animateColor}
            >
              {line.text}
            </AnimatedColorText>
          )}
          {line.extendedLyrics.map((lrc, index) =>
            translationWords[index]?.length ? (
              <LyricWord
                key={index}
                text={lrc}
                words={translationWords[index]}
                lineTime={line.time}
                total={lineTotal > 0 ? lineTotal : 4000}
                unplayedColor={wordUnplayedColor}
                playedColor={wordTranslationPlayedColor}
                isActive={isActive}
                size={size * 0.8}
                textAlign={textAlign}
                fontWeight={activeOnlyWeight}
                lineHeight={lineHeight * 0.8}
                rowLabel={`横屏翻译${lineNum}`}
                style={{ paddingTop: s(5) }}
              />
            ) : (
              <AnimatedColorText
                key={index}
                style={{
                  ...styles.lineTranslationText,
                  textAlign,
                  paddingTop: s(5),
                  lineHeight: lineHeight * 0.8,
                  fontWeight: activeOnlyWeight,
                  includeFontPadding: false,
                  fontFamily: lyricFontFamily,
                }}
                textBreakStrategy="simple"
                color={colors[1]}
                opacity={colors[2]}
                opacityDuration={200}
                size={size * 0.8}
                animate={isActive || animateColor}
              >
                {lrc}
              </AnimatedColorText>
            )
          )}
        </View>
          </Animated.View>
        </View>
      </TouchableOpacity>
    )
  },
  (prevProps, nextProps) => {
    return (
      prevProps.line === nextProps.line &&
      prevProps.wordLines === nextProps.wordLines &&
      prevProps.nextLineTime === nextProps.nextLineTime &&
      prevProps.activeLine != nextProps.lineNum &&
      nextProps.activeLine != nextProps.lineNum &&
      prevProps.onPress === nextProps.onPress &&
      prevProps.lyricColors === nextProps.lyricColors &&
      prevProps.previewFontSize === nextProps.previewFontSize
    )
  }
)
const EST_LINE_HEIGHT = 80
const recomputeLyricPrefix = (infos: {
  spaceHeight: number
  lineHeights: number[]
  prefixOffsets: number[]
}) => {
  const prefix = new Array(infos.lineHeights.length)
  let off = infos.spaceHeight
  for (let i = 0; i < infos.lineHeights.length; i++) {
    prefix[i] = off
    off += infos.lineHeights[i] ?? EST_LINE_HEIGHT
  }
  infos.prefixOffsets = prefix
}

const wait = async () => new Promise((resolve) => setTimeout(resolve, 100))

export default () => {
  const lyricLines = useLrcSet()
  const wordLines = useLrcWordSet()
  const { line } = useLrcPlay()
  const lyricColors = useLyricColors()
  const flatListRef = useRef<FlatList>(null)
  const playLineRef = useRef<PlayLineType>(null)
  const isPauseScrollRef = useRef(true)
  const scrollTimoutRef = useRef<NodeJS.Timeout | null>(null)
  const delayScrollTimeout = useRef<NodeJS.Timeout | null>(null)
  const isDelayScroll = useSettingValue('playDetail.isDelayScroll')
  const isDelayScrollRef = useRef(isDelayScroll)
  isDelayScrollRef.current = isDelayScroll
  const lyricDelayScrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lineRef = useRef({ line: 0, prevLine: 0 })
  const isFirstSetLrc = useRef(true)
  const scrollInfoRef = useRef<NativeSyntheticEvent<NativeScrollEvent>['nativeEvent'] | null>(null)
  const listLayoutInfoRef = useRef<{
    spaceHeight: number
    lineHeights: number[]
    prefixOffsets: number[]
  }>({
    spaceHeight: 0,
    lineHeights: [],
    prefixOffsets: [],
  })
  const scrollCancelRef = useRef<(() => void) | null>(null)
  const isShowLyricProgressSetting = usePlayDetailProfileValue(
    'playDetail.isShowLyricProgressSetting'
  )

  const initialDistanceRef = useRef(0)
  const lastDistanceRef = useRef(0)
  const initialFontSizeRef = useRef(0)
  const lastPreviewRef = useRef<number | null>(null)
  const [previewFontSize, setPreviewFontSize] = useState<number | null>(null)

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: (evt) => evt.nativeEvent.touches.length === 2,
        onMoveShouldSetPanResponder: (evt) => evt.nativeEvent.touches.length === 2,
        onPanResponderGrant: (evt) => {
          if (evt.nativeEvent.touches.length === 2) {
            const dx = evt.nativeEvent.touches[0].pageX - evt.nativeEvent.touches[1].pageX
            const dy = evt.nativeEvent.touches[0].pageY - evt.nativeEvent.touches[1].pageY
            initialDistanceRef.current = Math.sqrt(dx * dx + dy * dy)
            lastDistanceRef.current = initialDistanceRef.current
            initialFontSizeRef.current =
              settingState.setting['playDetail.horizontal.style.lrcFontSize']
          }
        },
        onPanResponderMove: (evt) => {
          if (evt.nativeEvent.touches.length === 2 && initialDistanceRef.current > 0) {
            const dx = evt.nativeEvent.touches[0].pageX - evt.nativeEvent.touches[1].pageX
            const dy = evt.nativeEvent.touches[0].pageY - evt.nativeEvent.touches[1].pageY
            const distance = Math.sqrt(dx * dx + dy * dy)
            if (!Number.isFinite(distance)) return
            lastDistanceRef.current = distance

            const deltaScale = distance / initialDistanceRef.current
            const amplified = 1 + (deltaScale - 1) * 1.45
            const newSize = Math.min(
              420,
              Math.max(80, Math.round((initialFontSizeRef.current * amplified) / 2) * 2)
            )
            if (newSize !== lastPreviewRef.current) {
              lastPreviewRef.current = newSize
              setPreviewFontSize(newSize)
            }
          }
        },
        onPanResponderRelease: () => {
          if (lastDistanceRef.current > 0 && initialDistanceRef.current > 0) {
            const deltaScale = lastDistanceRef.current / initialDistanceRef.current
            const amplified = 1 + (deltaScale - 1) * 1.45
            const newSize = Math.min(
              420,
              Math.max(80, Math.round((initialFontSizeRef.current * amplified) / 2) * 2)
            )
            if (
              Number.isFinite(newSize) &&
              settingState.setting['playDetail.horizontal.style.lrcFontSize'] !== newSize
            ) {
              updateSetting({ 'playDetail.horizontal.style.lrcFontSize': newSize })
            }
          }
          setPreviewFontSize(null)
          lastPreviewRef.current = null
          initialDistanceRef.current = 0
          lastDistanceRef.current = 0
        },
        onPanResponderTerminate: () => {
          if (lastDistanceRef.current > 0 && initialDistanceRef.current > 0) {
            const deltaScale = lastDistanceRef.current / initialDistanceRef.current
            const amplified = 1 + (deltaScale - 1) * 1.45
            const newSize = Math.min(
              420,
              Math.max(80, Math.round((initialFontSizeRef.current * amplified) / 2) * 2)
            )
            if (
              Number.isFinite(newSize) &&
              settingState.setting['playDetail.horizontal.style.lrcFontSize'] !== newSize
            ) {
              updateSetting({ 'playDetail.horizontal.style.lrcFontSize': newSize })
            }
          }
          setPreviewFontSize(null)
          lastPreviewRef.current = null
          initialDistanceRef.current = 0
          lastDistanceRef.current = 0
        },
      }),
    []
  )

  const handleScrollToActive = (index = lineRef.current.line, animated: boolean = false) => {
    if (index < 0) return
    if (!flatListRef.current) return
    try {
      flatListRef.current.scrollToIndex({ index, animated, viewPosition: 0.42 })
    } catch {}
  }

  const handleScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollInfoRef.current = nativeEvent
    if (isPauseScrollRef.current) {
      playLineRef.current?.updateScrollInfo(nativeEvent)
    }
  }
  const handleScrollBeginDrag = () => {
    isPauseScrollRef.current = true
    playLineRef.current?.setVisible(true)
    if (lyricDelayScrollTimer.current) {
      clearTimeout(lyricDelayScrollTimer.current)
      lyricDelayScrollTimer.current = null
    }
    if (delayScrollTimeout.current) {
      clearTimeout(delayScrollTimeout.current)
      delayScrollTimeout.current = null
    }
    if (scrollTimoutRef.current) {
      clearTimeout(scrollTimoutRef.current)
      scrollTimoutRef.current = null
    }
    if (scrollCancelRef.current) {
      scrollCancelRef.current()
      scrollCancelRef.current = null
    }
  }

  const onScrollEndDrag = () => {
    if (!isPauseScrollRef.current) return
    if (scrollTimoutRef.current) clearTimeout(scrollTimoutRef.current)
    scrollTimoutRef.current = setTimeout(() => {
      playLineRef.current?.setVisible(false)
      scrollTimoutRef.current = null
      isPauseScrollRef.current = false
      if (!playerState.isPlay) return
      handleScrollToActive(undefined, true)
    }, 3000)
  }

  useEffect(() => {
    return () => {
      if (delayScrollTimeout.current) {
        clearTimeout(delayScrollTimeout.current)
        delayScrollTimeout.current = null
      }
      if (lyricDelayScrollTimer.current) {
        clearTimeout(lyricDelayScrollTimer.current)
        lyricDelayScrollTimer.current = null
      }
      if (scrollTimoutRef.current) {
        clearTimeout(scrollTimoutRef.current)
        scrollTimoutRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    listLayoutInfoRef.current.lineHeights = []
    lineRef.current.prevLine = 0
    lineRef.current.line = 0
    if (!flatListRef.current) return
    flatListRef.current.scrollToOffset({
      offset: 0,
      animated: false,
    })
    if (!lyricLines.length) return
    playLineRef.current?.updateLyricLines(lyricLines)
    requestAnimationFrame(() => {
      if (isFirstSetLrc.current) {
        isFirstSetLrc.current = false
        setTimeout(() => {
          isPauseScrollRef.current = false
          handleScrollToActive()
        }, 100)
      } else {
        if (delayScrollTimeout.current) clearTimeout(delayScrollTimeout.current)
        delayScrollTimeout.current = setTimeout(() => {
          handleScrollToActive(0)
        }, 100)
      }
    })
  }, [lyricLines])

  useEffect(() => {
    if (line < 0) return
    const isSequential = line - lineRef.current.line === 1
    lineRef.current.prevLine = lineRef.current.line
    lineRef.current.line = line
    if (!flatListRef.current || isPauseScrollRef.current) return

    if (lyricDelayScrollTimer.current) {
      clearTimeout(lyricDelayScrollTimer.current)
      lyricDelayScrollTimer.current = null
    }
    if (isSequential && isDelayScrollRef.current) {
      lyricDelayScrollTimer.current = setTimeout(() => {
        lyricDelayScrollTimer.current = null
        if (isPauseScrollRef.current) return
        handleScrollToActive(line, true)
      }, 600)
      return
    }
    handleScrollToActive(line, isSequential)
  }, [line])

  useEffect(() => {
    requestAnimationFrame(() => {
      playLineRef.current?.updateLayoutInfo(listLayoutInfoRef.current)
      playLineRef.current?.updateLyricLines(lyricLines)
    })
  }, [isShowLyricProgressSetting])

  const handleScrollToIndexFailed: FlatListType['onScrollToIndexFailed'] = (info) => {
    void wait().then(() => {
      handleScrollToActive(info.index)
    })
  }

  const handleLineLayout = useCallback<LineProps['onLayout']>((lineNum, height) => {
    const infos = listLayoutInfoRef.current
    infos.lineHeights[lineNum] = height
    recomputeLyricPrefix(infos)
    playLineRef.current?.updateLayoutInfo(infos)
  }, [])

  const handleSpaceLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    const infos = listLayoutInfoRef.current
    infos.spaceHeight = nativeEvent.layout.height
    recomputeLyricPrefix(infos)
    playLineRef.current?.updateLayoutInfo(infos)
  }, [])

  const handlePlayLine = useCallback((time: number) => {
    playLineRef.current?.setVisible(false)
    global.app_event.setProgress(time)
  }, [])
  const handleLinePress = useCallback(
    (index: number) => {
      if (!isShowLyricProgressSetting) return
      if (scrollTimoutRef.current) {
        clearTimeout(scrollTimoutRef.current)
        scrollTimoutRef.current = null
      }
      if (scrollCancelRef.current) {
        scrollCancelRef.current()
        scrollCancelRef.current = null
      }
      isPauseScrollRef.current = false
      const line = lyricLines[index]
      if (line) {
        global.app_event.setProgress(line.time / 1000)
      }

      handleScrollToActive(index)
    },
    [isShowLyricProgressSetting, lyricLines]
  )

  const renderItem: FlatListType['renderItem'] = useCallback(
    ({ item, index }) => {
      return (
        <LrcLine
          line={item}
          lineNum={index}
          activeLine={line}
          wordLines={wordLines}
          nextLineTime={lyricLines[index + 1]?.time ?? Infinity}
          onLayout={handleLineLayout}
          onPress={handleLinePress}
          lyricColors={lyricColors}
          previewFontSize={previewFontSize}
        />
      )
    },
    [line, wordLines, lyricLines, handleLineLayout, handleLinePress, lyricColors, previewFontSize]
  )
  const getkey: FlatListType['keyExtractor'] = (item, index) => `${index}${item.text}`

  const spaceComponent = useMemo(
    () => <View style={styles.space} onLayout={handleSpaceLayout}></View>,
    [handleSpaceLayout]
  )

  return (
    <View style={styles.container} {...panResponder.panHandlers}>
      <FlatList
        data={lyricLines}
        renderItem={renderItem}
        keyExtractor={getkey}
        style={{ flex: 1 }}
        ref={flatListRef}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={spaceComponent}
        ListFooterComponent={spaceComponent}
        onScrollBeginDrag={handleScrollBeginDrag}
        onScrollEndDrag={onScrollEndDrag}
        fadingEdgeLength={100}
        initialNumToRender={12}
        windowSize={8}
        getItemLayout={(_, index) => {
          const infos = listLayoutInfoRef.current
          const offset = infos.prefixOffsets[index] ?? infos.spaceHeight + index * EST_LINE_HEIGHT
          const length = infos.lineHeights[index] ?? EST_LINE_HEIGHT
          return { length, offset, index }
        }}
        onScrollToIndexFailed={handleScrollToIndexFailed}
        onScroll={handleScroll}
      />
      {isShowLyricProgressSetting ? (
        <PlayLine ref={playLineRef} onPlayLine={handlePlayLine} />
      ) : null}
    </View>
  )
}

const styles = createStyle({
  container: {
    flex: 1,
  },
  lineWrap: {
    width: '100%',
    paddingHorizontal: '10%',
  },
  space: {
    paddingTop: '100%',
  },
  line: {
    paddingTop: 10,
    paddingBottom: 10,
  },
  lineText: {
    textAlign: 'center',
  },
  lineTranslationText: {
    textAlign: 'center',
    paddingTop: 5,
  },
})
