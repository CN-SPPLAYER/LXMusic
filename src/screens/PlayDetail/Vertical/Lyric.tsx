import { memo, useMemo, useEffect, useRef, useCallback, useState } from 'react'
import {
  View,
  FlatList,
  FlatListProps,
  LayoutChangeEvent,
  Platform,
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
import Text from '@/components/common/Text'
import Image from '@/components/common/Image'
import LyricWord from '../components/LyricWord'
import { buildSyncedWords } from '../components/syncedWordLyric'
import InterludeDots, { isBreathingInterlude } from '../components/InterludeDots'
import { setSpText } from '@/utils/pixelRatio'
import settingState from '@/store/setting/state'
import playerState from '@/store/player/state'
import { useWindowDimensions } from 'react-native'
import useLyricColors, { type LyricColors } from '@/utils/hooks/useLyricColors'
import { togglePlay } from '@/core/player/player'
import { useIsPlay, usePlayerMusicInfo } from '@/store/player/hook'
import { Icon } from '@/components/common/Icon'
import LiquidGlass, {
  PLAY_DETAIL_GLASS_SOURCE_ID,
  useLiquidGlassActive,
} from '@/components/player/PlayerBar/LiquidGlass'
import usePlayerInk from '../usePlayerInk'
import { parseColor, toCssRgba } from '@/utils/color'
import { useLyricFontFamily } from '@/core/lyricFont'

type FlatListType = FlatListProps<Line>

interface LineProps {
  line: Line
  lineNum: number
  activeLine: number
  wordLines: WordLines
  nextLineTime: number
  theme: ReturnType<typeof useTheme>
  fontSize: number
  lineHeight: number
  textAlign: 'left' | 'center' | 'right'
  fontWeight: '700' | '400'
  shouldShowWordLyric: boolean
  enablePress: boolean
  onLayout: (lineNum: number, height: number, width: number) => void
  onPress: (index: number) => void
  isSmallWindow?: boolean
  lyricColors?: LyricColors | null
}
const LrcLine = memo(
  ({
    line,
    lineNum,
    activeLine,
    wordLines,
    nextLineTime,
    theme,
    fontSize,
    lineHeight,
    textAlign,
    fontWeight: lineFontWeight,
    shouldShowWordLyric,
    enablePress,
    onLayout,
    onPress,
    isSmallWindow,
    lyricColors,
  }: LineProps) => {
    const isActive = activeLine == lineNum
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
    const displaySize = fontSize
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
        ? ([
            theme.isDark ? theme['c-font'] : theme['c-primary-font-active'],
            theme['c-primary'],
            1,
          ] as const)
        : ([theme['c-450'], theme['c-400'], 0.26] as const)
    }, [isActive, theme, lyricColors])
    const wordPlayedColor = lyricColors
      ? lyricColors.active
      : theme.isDark
        ? theme['c-font']
        : theme['c-primary-font-active']
    const wordTranslationPlayedColor = lyricColors
      ? lyricColors.activeTranslation
      : theme['c-primary']
    const wordUnplayedColor = lyricColors?.wordUnplayed ?? theme['c-450']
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
    const isBlankLine = line.text.trim() === '' && line.extendedLyrics.every((lrc) => !lrc.trim())
    const interludeEnd = Number.isFinite(nextLineTime) ? nextLineTime : 0
    const showInterludeDots =
      isActive && isBlankLine && isBreathingInterlude(line.time, interludeEnd)

    const handleLayout = ({ nativeEvent }: LayoutChangeEvent) => {
      onLayout(lineNum, nativeEvent.layout.height, nativeEvent.layout.width)
    }

    const handlePress = useCallback(() => {
      onPress(lineNum)
    }, [onPress, lineNum])

    const lineBody = (
      <View
        style={[styles.line, isSmallWindow && { paddingTop: 6, paddingBottom: 6 }]}
        onLayout={handleLayout}
      >
        {isBlankLine ? (
          showInterludeDots ? (
            <InterludeDots
              startTimeMs={line.time}
              endTimeMs={interludeEnd}
              color={wordPlayedColor}
              fontSize={displaySize}
              lineHeight={lineHeight}
              align={textAlign}
            />
          ) : (
            <View style={{ height: lineHeight }} />
          )
        ) : shouldShowWordLyric && wordLines[lineNum]?.length ? (
          <LyricWord
            text={line.text}
            words={wordLines[lineNum]}
            lineTime={line.time}
            total={lineTotal > 0 ? lineTotal : 4000}
            unplayedColor={wordUnplayedColor}
            playedColor={wordPlayedColor}
            isActive={isActive}
            size={displaySize}
            textAlign={textAlign}
            fontWeight={lineFontWeight}
            lineHeight={lineHeight}
            rowLabel={`姝岃瘝椤典富琛?{lineNum}`}
          />
        ) : (
          <AnimatedColorText
            style={{
              ...styles.lineText,
              textAlign,
              lineHeight,
              fontWeight: lineFontWeight,
              includeFontPadding: false,
              fontFamily: lyricFontFamily,
            }}
            textBreakStrategy="simple"
            color={colors[0]}
            opacity={colors[2]}
            opacityDuration={200}
            size={displaySize}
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
              size={displaySize * 0.75}
              textAlign={textAlign}
              fontWeight={lineFontWeight}
              lineHeight={lineHeight * 0.75}
              rowLabel={`姝岃瘝椤电炕璇?{lineNum}`}
              style={{ paddingTop: 5 }}
            />
          ) : (
            <AnimatedColorText
              key={index}
              style={{
                ...styles.lineTranslationText,
                textAlign,
                lineHeight: lineHeight * 0.75,
                fontWeight: lineFontWeight,
                includeFontPadding: false,
                fontFamily: lyricFontFamily,
              }}
              textBreakStrategy="simple"
              color={colors[1]}
              opacity={colors[2]}
              opacityDuration={200}
              size={displaySize * 0.75}
              animate={isActive || animateColor}
            >
              {lrc}
            </AnimatedColorText>
          )
        )}
      </View>
    )
    const animatedBody = (
      <View style={styles.lineWrap}>
        <Animated.View onLayout={handleRowLayout} style={[{ width: '100%' }, activeScaleStyle]}>
          {lineBody}
        </Animated.View>
      </View>
    )
    return enablePress ? (
      <TouchableOpacity activeOpacity={0.7} onPress={handlePress}>
        {animatedBody}
      </TouchableOpacity>
    ) : (
      animatedBody
    )
  },
  (prevProps, nextProps) => {
    const unchanged =
      prevProps.line === nextProps.line &&
      prevProps.wordLines === nextProps.wordLines &&
      prevProps.nextLineTime === nextProps.nextLineTime &&
      prevProps.theme === nextProps.theme &&
      prevProps.lyricColors === nextProps.lyricColors &&
      prevProps.fontSize === nextProps.fontSize &&
      prevProps.lineHeight === nextProps.lineHeight &&
      prevProps.textAlign === nextProps.textAlign &&
      prevProps.fontWeight === nextProps.fontWeight &&
      prevProps.shouldShowWordLyric === nextProps.shouldShowWordLyric &&
      prevProps.enablePress === nextProps.enablePress &&
      prevProps.isSmallWindow === nextProps.isSmallWindow &&
      prevProps.onPress === nextProps.onPress
    if (!unchanged) return false
    return prevProps.activeLine != nextProps.lineNum && nextProps.activeLine != nextProps.lineNum
  }
)

interface ListLayoutInfo {
  spaceHeight: number
  lineHeights: number[]
  prefixOffsets: number[]
  avgHeight: number
  fallbackHeight: number
}

const recomputeLyricPrefix = (infos: ListLayoutInfo) => {
  let sum = 0
  let cnt = 0
  for (let i = 0; i < infos.lineHeights.length; i++) {
    const h = infos.lineHeights[i]
    if (h > 0) {
      sum += h
      cnt++
    }
  }
  const avg = cnt > 0 ? sum / cnt : infos.fallbackHeight
  const prefix = new Array(infos.lineHeights.length)
  let off = infos.spaceHeight
  for (let i = 0; i < infos.lineHeights.length; i++) {
    prefix[i] = off
    off += infos.lineHeights[i] ?? avg
  }
  infos.prefixOffsets = prefix
  infos.avgHeight = avg
}

const wait = async () => new Promise((resolve) => setTimeout(resolve, 100))

const LyricHeader = memo(() => {
  const musicInfo = usePlayerMusicInfo()
  const theme = useTheme()
  const ink = usePlayerInk()
  const { height } = useWindowDimensions()
  const isSmallWindow = height < 700
  const size = isSmallWindow ? 64 : 84

  if (!musicInfo.name) return null

  const titleColor = ink ?? theme['c-font']
  const secondaryColor = ink ? toCssRgba(parseColor(ink), 0.62) : theme['c-450']
  const coverRadius = size * 0.24

  return (
    <View style={[styles.lyricHeader, isSmallWindow && styles.lyricHeaderSmall]}>
      <View
        style={[
          styles.lyricHeaderCover,
          {
            width: size,
            height: size,
            borderRadius: coverRadius,
            backgroundColor: '#000000',
            shadowColor: ink ?? '#000000',
          },
        ]}
      >
        <Image
          url={musicInfo.pic ?? undefined}
          style={{ width: '100%', height: '100%', borderRadius: coverRadius }}
        />
      </View>
      <View style={styles.lyricHeaderInfo}>
        <Text
          size={isSmallWindow ? 17 : 21}
          numberOfLines={1}
          color={titleColor}
          style={styles.lyricHeaderName}
        >
          {musicInfo.name}
        </Text>
        <Text
          size={isSmallWindow ? 12 : 13}
          numberOfLines={1}
          color={secondaryColor}
          style={styles.lyricHeaderArtist}
        >
          {musicInfo.singer}
        </Text>
      </View>
    </View>
  )
})

export default ({ active = true }: { active?: boolean }) => {
  const lyricLines = useLrcSet()
  const wordLines = useLrcWordSet()
  const { line } = useLrcPlay()
  const lyricColors = useLyricColors()
  const { height: winHeight, width: winWidth } = useWindowDimensions()
  const isSmallWindow = winHeight < 700
  const theme = useTheme()

  const lrcFontSize = usePlayDetailProfileValue('playDetail.vertical.style.lrcFontSize')
  const lyricTextAlign = usePlayDetailProfileValue('playDetail.style.align')
  const isWordLyricEnabled = useSettingValue('player.isEnableWordByWordLyric')
  const shouldShowWordLyric = isWordLyricEnabled || isCurrentWordLyricForced()
  const isLyricBold = useSettingValue('player.isLyricBold')
  const isDelayScroll = useSettingValue('playDetail.isDelayScroll')
  const [previewFontSize, setPreviewFontSize] = useState<number | null>(null)
  const activeLrcFontSize = previewFontSize ?? lrcFontSize
  const lrcFontSizeValue = activeLrcFontSize / 10
  const lrcLineHeight = Math.round(setSpText(lrcFontSizeValue) * 1.3)
  const lrcFontWeight = isLyricBold ? ('700' as const) : ('400' as const)
  const hasTranslationLine = !!lyricLines[0]?.extendedLyrics.length
  const estimatedLineHeight =
    lrcLineHeight + (isSmallWindow ? 12 : 20) + (hasTranslationLine ? lrcLineHeight * 0.75 + 5 : 0)
  const estimatedSpaceHeight = (isSmallWindow ? 0.3 : 1) * winWidth
  const liquidGlassOn = useLiquidGlassActive()
  const isShowPlayerOnLyric = usePlayDetailProfileValue('playDetail.isShowPlayerOnLyric')
  const isPlay = useIsPlay()
  const flatListRef = useRef<FlatList>(null)
  const isPauseScrollRef = useRef(true)
  const scrollTimoutRef = useRef<NodeJS.Timeout | null>(null)
  const delayScrollTimeout = useRef<NodeJS.Timeout | null>(null)
  const isDelayScrollRef = useRef(isDelayScroll)
  isDelayScrollRef.current = isDelayScroll
  const lyricDelayScrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lineRef = useRef({ line: 0, prevLine: 0 })
  const isFirstSetLrc = useRef(true)
  const activeRef = useRef(active)
  const lineValueRef = useRef(line)
  lineValueRef.current = line
  const [isListReady, setIsListReady] = useState(false)
  const initialScrollIndex = useRef(
    line >= 0 && line < lyricLines.length ? line : undefined
  ).current
  const listLayoutInfoRef = useRef<ListLayoutInfo>({
    spaceHeight: estimatedSpaceHeight,
    lineHeights: [],
    prefixOffsets: [],
    avgHeight: estimatedLineHeight,
    fallbackHeight: estimatedLineHeight,
  })
  const scrollCancelRef = useRef<(() => void) | null>(null)
  const isShowLyricProgressSetting = settingState.setting['playDetail.isShowLyricProgressSetting']

  const initialDistanceRef = useRef(0)
  const lastDistanceRef = useRef(0)
  const initialFontSizeRef = useRef(0)
  const lastPreviewRef = useRef<number | null>(null)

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
              settingState.setting['playDetail.vertical.style.lrcFontSize']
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
              settingState.setting['playDetail.vertical.style.lrcFontSize'] !== newSize
            ) {
              updateSetting({ 'playDetail.vertical.style.lrcFontSize': newSize })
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
              settingState.setting['playDetail.vertical.style.lrcFontSize'] !== newSize
            ) {
              updateSetting({ 'playDetail.vertical.style.lrcFontSize': newSize })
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

  const handleScrollBeginDrag = () => {
    isPauseScrollRef.current = true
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
    const infos = listLayoutInfoRef.current
    infos.fallbackHeight = estimatedLineHeight
    recomputeLyricPrefix(infos)
  }, [estimatedLineHeight])

  useEffect(() => {
    listLayoutInfoRef.current.lineHeights = []
    recomputeLyricPrefix(listLayoutInfoRef.current)

    if (isFirstSetLrc.current) {
      isFirstSetLrc.current = false
      lineRef.current.line = lineValueRef.current
      lineRef.current.prevLine = lineRef.current.line
      requestAnimationFrame(() => {
        isPauseScrollRef.current = false
        handleScrollToActive(lineValueRef.current, false)
      })
      return
    }

    lineRef.current.prevLine = 0
    lineRef.current.line = 0
    flatListRef.current?.scrollToOffset({ offset: 0, animated: false })
    if (!lyricLines.length) return
    requestAnimationFrame(() => {
      if (delayScrollTimeout.current) clearTimeout(delayScrollTimeout.current)
      delayScrollTimeout.current = setTimeout(() => {
        handleScrollToActive(0, false)
      }, 100)
    })
  }, [lyricLines])

  useEffect(() => {
    activeRef.current = active
  }, [active])

  useEffect(() => {
    if (line < 0) return
    const isSequential = line - lineRef.current.line === 1
    lineRef.current.prevLine = lineRef.current.line
    lineRef.current.line = line
    if (!activeRef.current) return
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
    if (!active) {
      if (lyricDelayScrollTimer.current) {
        clearTimeout(lyricDelayScrollTimer.current)
        lyricDelayScrollTimer.current = null
      }
      setIsListReady(false)
      return
    }
    setIsListReady(false)
    let cancelled = false
    let lastOffset = -1
    const correct = () => {
      if (cancelled || isPauseScrollRef.current) return
      const infos = listLayoutInfoRef.current
      const index = lineRef.current.line
      const off = infos.prefixOffsets[index] ?? infos.spaceHeight + index * infos.avgHeight
      if (off === lastOffset) return
      lastOffset = off
      handleScrollToActive(index, false)
    }
    let readyTimer: ReturnType<typeof setTimeout> | null = null
    const timers = [100, 350, 700, 1100, 1600].map((d, i) =>
      setTimeout(() => {
        if (cancelled) return
        if (i === 0) isPauseScrollRef.current = false
        correct()
        if (i === 0) {
          readyTimer = setTimeout(() => {
            if (!cancelled) setIsListReady(true)
          }, 120)
        }
        if (i === 4) setIsListReady(true)
      }, d)
    )
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
      if (readyTimer) clearTimeout(readyTimer)
    }
  }, [active])

  const handleScrollToIndexFailed: FlatListType['onScrollToIndexFailed'] = (info) => {
    void wait().then(() => {
      handleScrollToActive(info.index)
    })
  }

  const handleLineLayout = useCallback<LineProps['onLayout']>((lineNum, height) => {
    const infos = listLayoutInfoRef.current
    infos.lineHeights[lineNum] = height
    recomputeLyricPrefix(infos)
  }, [])

  const handleSpaceLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    const infos = listLayoutInfoRef.current
    infos.spaceHeight = nativeEvent.layout.height
    recomputeLyricPrefix(infos)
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
          theme={theme}
          fontSize={lrcFontSizeValue}
          lineHeight={lrcLineHeight}
          textAlign={lyricTextAlign}
          fontWeight={lrcFontWeight}
          shouldShowWordLyric={shouldShowWordLyric}
          enablePress={isShowLyricProgressSetting}
          onLayout={handleLineLayout}
          onPress={handleLinePress}
          isSmallWindow={isSmallWindow}
          lyricColors={lyricColors}
        />
      )
    },
    [
      line,
      wordLines,
      lyricLines,
      theme,
      lrcFontSizeValue,
      lrcLineHeight,
      lyricTextAlign,
      lrcFontWeight,
      shouldShowWordLyric,
      isShowLyricProgressSetting,
      handleLineLayout,
      handleLinePress,
      isSmallWindow,
      lyricColors,
    ]
  )
  const getkey: FlatListType['keyExtractor'] = (item, index) => `${index}${item.text}`

  const spaceComponent = useMemo(
    () => (
      <View
        style={[styles.space, isSmallWindow && { paddingTop: '30%' }]}
        onLayout={handleSpaceLayout}
      ></View>
    ),
    [handleSpaceLayout, isSmallWindow]
  )

  return (
    <View style={styles.container} {...panResponder.panHandlers}>
      <LyricHeader />
      <FlatList
        data={lyricLines}
        renderItem={renderItem}
        keyExtractor={getkey}
        style={{ flex: 1, opacity: isListReady ? 1 : 0 }}
        contentContainerStyle={isSmallWindow ? { paddingBottom: 160 } : undefined}
        ref={flatListRef}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={spaceComponent}
        ListFooterComponent={spaceComponent}
        onScrollBeginDrag={handleScrollBeginDrag}
        onScrollEndDrag={onScrollEndDrag}
        fadingEdgeLength={100}
        initialNumToRender={8}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        initialScrollIndex={initialScrollIndex}
        getItemLayout={(_, index) => {
          const infos = listLayoutInfoRef.current
          const offset = infos.prefixOffsets[index] ?? infos.spaceHeight + index * infos.avgHeight
          const length = infos.lineHeights[index] ?? infos.avgHeight
          return { length, offset, index }
        }}
        onScrollToIndexFailed={handleScrollToIndexFailed}
      />
      {isShowPlayerOnLyric ? null : (
        <TouchableOpacity
          style={[
            styles.floatPlayBtn,
            { backgroundColor: liquidGlassOn ? 'transparent' : theme['c-content-background'] },
          ]}
          activeOpacity={0.85}
          onPress={togglePlay}
          accessibilityRole="button"
          accessibilityLabel={isPlay ? '鏆傚仠' : '鎾斁'}
        >
          {liquidGlassOn ? (
            <LiquidGlass
              enabled
              radius={32}
              shadowEnabled={false}
              sourceNativeId={PLAY_DETAIL_GLASS_SOURCE_ID}
            />
          ) : null}
          <Icon name={isPlay ? 'pause' : 'play'} color={theme['c-font']} rawSize={26} />
        </TouchableOpacity>
      )}
    </View>
  )
}

const styles = createStyle({
  container: {
    flex: 1,
  },
  lyricHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 18,
  },
  lyricHeaderSmall: {
    paddingTop: 4,
    paddingBottom: 10,
  },
  lyricHeaderCover: {
    overflow: 'hidden',
    elevation: 12,
    shadowOpacity: 0.5,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  lyricHeaderInfo: {
    flex: 1,
    marginLeft: 18,
  },
  lyricHeaderName: {
    fontWeight: '700',
    letterSpacing: 0.2,
    textShadowColor: 'rgba(0,0,0,0.28)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  lyricHeaderArtist: {
    marginTop: 6,
    letterSpacing: 0.4,
  },
  floatPlayBtn: {
    position: 'absolute',
    right: 28,
    bottom: 52,
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    elevation: 8,
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  space: {
    paddingTop: '100%',
  },
  lineWrap: {
    width: '100%',
    paddingHorizontal: '10%',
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
