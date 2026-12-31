import { memo, useCallback, useMemo, useRef, useState } from 'react'
import {
  View,
  TouchableOpacity,
  PanResponder,
  useWindowDimensions,
} from 'react-native'
import {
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
import Text from '@/components/common/Text'
import Image from '@/components/common/Image'
import { setSpText } from '@/utils/pixelRatio'
import settingState from '@/store/setting/state'
import { togglePlay } from '@/core/player/player'
import { useIsPlay, usePlayerMusicInfo } from '@/store/player/hook'
import { Icon } from '@/components/common/Icon'
import LiquidGlass, {
  PLAY_DETAIL_GLASS_SOURCE_ID,
  useLiquidGlassActive,
} from '@/components/player/PlayerBar/LiquidGlass'
import usePlayerInk from '../usePlayerInk'
import { parseColor, toCssRgba } from '@/utils/color'
import QueLyricList from '../components/QueLyricList'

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
  const activeLine =
    lyricLines.length > 0 ? Math.min(Math.max(line, 0), lyricLines.length - 1) : 0
  const theme = useTheme()

  const lrcFontSize = usePlayDetailProfileValue('playDetail.vertical.style.lrcFontSize')
  const lyricTextAlign = usePlayDetailProfileValue('playDetail.style.align')
  const isWordLyricEnabled = useSettingValue('player.isEnableWordByWordLyric')
  const shouldShowWordLyric = isWordLyricEnabled || isCurrentWordLyricForced()
  const isLyricBold = useSettingValue('player.isLyricBold')
  const [previewFontSize, setPreviewFontSize] = useState<number | null>(null)
  const activeLrcFontSize = previewFontSize ?? lrcFontSize
  const lrcFontSizeValue = activeLrcFontSize / 10
  const lrcLineHeight = Math.round(setSpText(lrcFontSizeValue) * 1.3)
  const lrcFontWeight = isLyricBold ? ('700' as const) : ('400' as const)
  const liquidGlassOn = useLiquidGlassActive()
  const isShowPlayerOnLyric = usePlayDetailProfileValue('playDetail.isShowPlayerOnLyric')
  const isPlay = useIsPlay()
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

  const handleLinePress = useCallback(
    (index: number) => {
      if (!isShowLyricProgressSetting) return
      const target = lyricLines[index]
      if (target) {
        global.app_event.setProgress(target.time / 1000)
      }
    },
    [isShowLyricProgressSetting, lyricLines]
  )

  return (
    <View style={styles.container} {...panResponder.panHandlers}>
      <LyricHeader />
      <View style={styles.lyricArea}>
        <QueLyricList
          lyricLines={lyricLines}
          wordLines={wordLines}
          activeLine={activeLine}
          fontSize={setSpText(lrcFontSizeValue)}
          fontSizeSp={lrcFontSizeValue}
          lineHeight={lrcLineHeight}
          textAlign={lyricTextAlign}
          fontWeight={lrcFontWeight}
          shouldShowWordLyric={shouldShowWordLyric}
          enablePress={isShowLyricProgressSetting}
          onPressLine={handleLinePress}
        />
      </View>
      {isShowPlayerOnLyric ? null : (
        <TouchableOpacity
          style={[
            styles.floatPlayBtn,
            { backgroundColor: liquidGlassOn ? 'transparent' : theme['c-content-background'] },
          ]}
          activeOpacity={0.85}
          onPress={togglePlay}
          accessibilityRole="button"
          accessibilityLabel={isPlay ? '暂停' : '播放'}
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
  lyricArea: {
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
})
