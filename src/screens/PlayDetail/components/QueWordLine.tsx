import { memo, useCallback, useMemo, useState } from 'react'
import { View, type LayoutChangeEvent, type TextStyle } from 'react-native'
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import Text from '@/components/common/Text'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'
import { useLyricFontFamily } from '@/core/lyricFont'
import type { Word } from '@/plugins/lyric'

interface QueWordLineProps {
  text: string
  words: Word[]
  lineTime: number
  width: number
  fontSize: number
  fontSizeSp: number
  lineHeight: number
  textAlign: 'left' | 'center' | 'right'
  fontWeight: '700' | '400'
  isCurrent: boolean
  flowActive: boolean
  opacityAnime: SharedValue<number>
  playedColor: string
  unplayedColor: string
  playbackRate: number
}

const WORD_AHEAD_MS = 150

interface QueWordItemProps {
  word: Word
  lineTime: number
  size: number
  textStyle: TextStyle
  playedColor: string
  unplayedColor: string
  isCurrent: boolean
  flowActive: boolean
  opacityAnime: SharedValue<number>
  playbackRate: number
}

const QueWordItem = memo(
  ({
    word,
    lineTime,
    size,
    textStyle,
    playedColor,
    unplayedColor,
    isCurrent,
    flowActive,
    opacityAnime,
    playbackRate,
  }: QueWordItemProps) => {
    const position = getCurrentPositionMsShared()
    const [wordWidth, setWordWidth] = useState(0)
    const translateY = useSharedValue(0)
    const progress = useSharedValue(0)
    const widthShared = useSharedValue(0)
    const startMs = lineTime + word.startTime
    const wordDuration = Math.max(1, word.time / Math.max(0.1, playbackRate))

    const handleLayout = useCallback(
      (event: LayoutChangeEvent) => {
        const next = event.nativeEvent.layout.width
        if (next <= 0) return
        if (Math.abs(next - widthShared.value) > 0.5) {
          widthShared.value = next
          setWordWidth(next)
        }
      },
      [widthShared]
    )

    useAnimatedReaction(
      () => flowActive && position.value + WORD_AHEAD_MS > startMs,
      (active, prev) => {
        if (active === prev) return
        if (active) {
          const elapsed = Math.max(0, position.value + WORD_AHEAD_MS - startMs)
          const done = Math.min(1, elapsed / wordDuration)
          progress.value = done
          if (done < 1) {
            progress.value = withTiming(1, {
              duration: Math.max(1, wordDuration * (1 - done)),
              easing: Easing.linear,
            })
          }
        } else {
          progress.value = withTiming(0, { duration: 160 })
        }
      },
      [flowActive, startMs, wordDuration]
    )

    useAnimatedReaction(
      () => isCurrent && position.value + WORD_AHEAD_MS > startMs,
      (active, prev) => {
        if (active === prev) return
        if (active) {
          translateY.value = withTiming(-3, {
            duration: 240 + word.time * 10,
            easing: Easing.out(Easing.exp),
          })
        } else {
          translateY.value = withTiming(0, {
            duration: 640,
            easing: Easing.inOut(Easing.cubic),
          })
        }
      },
      [isCurrent, startMs, word.time]
    )

    const clipX = useDerivedValue(() => progress.value * widthShared.value)

    const containerStyle = useAnimatedStyle(() => ({
      transform: [{ translateY: translateY.value }],
    }))

    const playedClipStyle = useAnimatedStyle(() => ({
      opacity: opacityAnime.value,
      transform: [{ translateX: clipX.value - widthShared.value }],
    }))

    const playedContentStyle = useAnimatedStyle(() => ({
      transform: [{ translateX: widthShared.value - clipX.value }],
    }))

    const baseStyle = useAnimatedStyle(() => ({
      opacity: isCurrent ? 0.4 : 0.26,
    }))

    return (
      <Animated.View style={containerStyle} onLayout={handleLayout}>
        <Animated.View style={baseStyle}>
          <Text
            size={size}
            color={unplayedColor}
            style={textStyle}
            numberOfLines={1}
            ellipsizeMode="clip"
            textBreakStrategy="simple"
          >
            {word.text}
          </Text>
        </Animated.View>
        {wordWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                left: 0,
                top: 0,
                bottom: 0,
                width: wordWidth,
                overflow: 'hidden',
              },
              playedClipStyle,
            ]}
          >
            <Animated.View style={[{ width: wordWidth }, playedContentStyle]}>
              <Text
                size={size}
                color={playedColor}
                style={[textStyle, { width: wordWidth }]}
                numberOfLines={1}
                ellipsizeMode="clip"
                textBreakStrategy="simple"
              >
                {word.text}
              </Text>
            </Animated.View>
          </Animated.View>
        ) : null}
      </Animated.View>
    )
  }
)

const QueWordLine = memo(
  ({
    words,
    lineTime,
    width,
    fontSizeSp,
    lineHeight,
    textAlign,
    fontWeight,
    isCurrent,
    flowActive,
    opacityAnime,
    playedColor,
    unplayedColor,
    playbackRate,
  }: QueWordLineProps) => {
    const fontFamily = useLyricFontFamily()
    const justifyContent =
      textAlign === 'center' ? 'center' : textAlign === 'right' ? 'flex-end' : 'flex-start'

    const textStyle: TextStyle = useMemo(
      () => ({
        fontWeight,
        lineHeight,
        fontFamily,
        includeFontPadding: false,
      }),
      [fontWeight, lineHeight, fontFamily]
    )

    return (
      <View
        style={{
          width,
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent,
        }}
      >
        {words.map((word, index) => (
          <QueWordItem
            key={`${index}-${word.text}-${word.startTime}`}
            word={word}
            lineTime={lineTime}
            size={fontSizeSp}
            textStyle={textStyle}
            playedColor={playedColor}
            unplayedColor={unplayedColor}
            isCurrent={isCurrent}
            flowActive={flowActive}
            opacityAnime={opacityAnime}
            playbackRate={playbackRate}
          />
        ))}
      </View>
    )
  }
)

export default QueWordLine
