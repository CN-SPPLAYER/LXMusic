import { useCallback, useMemo, useRef } from 'react'
import {
  View,
  TouchableOpacity,
  PanResponder,
  useWindowDimensions,
} from 'react-native'
import {
  isCurrentWordLyricForced,
  useLrcPlay,
  useLyricLines,
} from '@/plugins/lyric'
import { createStyle } from '@/utils/tools'
import { updateSetting } from '@/core/common'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import { usePlayDetailProfileValue } from '../usePlayDetailProfileValue'
import { setSpText } from '@/utils/pixelRatio'
import settingState from '@/store/setting/state'
import { togglePlay } from '@/core/player/player'
import { useIsPlay } from '@/store/player/hook'
import { Icon } from '@/components/common/Icon'
import { useQueTypefacePreload } from '@/core/queLyricFont'
import QueLyricList from '../components/QueLyricList'
import LiquidGlass, {
  PLAY_DETAIL_GLASS_SOURCE_ID,
  useLiquidGlassActive,
} from '@/components/player/PlayerBar/LiquidGlass'

export default ({ active = true }: { active?: boolean }) => {
  useQueTypefacePreload()
  const { lyricLines, wordLines } = useLyricLines()
  const { line } = useLrcPlay()
  const { height: winHeight } = useWindowDimensions()
  const isSmallWindow = winHeight < 700
  const theme = useTheme()

  const lrcFontSize = usePlayDetailProfileValue('playDetail.vertical.style.lrcFontSize')
  const lyricTextAlign = usePlayDetailProfileValue('playDetail.style.align')
  const isWordLyricEnabled = useSettingValue('player.isEnableWordByWordLyric')
  const shouldShowWordLyric = isWordLyricEnabled || isCurrentWordLyricForced()
  const isLyricBold = useSettingValue('player.isLyricBold')
  const lrcFontSizeValue = lrcFontSize / 10
  const lrcLineHeight = setSpText(lrcFontSizeValue) * 1.3
  const lrcFontWeight = isLyricBold ? ('700' as const) : ('400' as const)
  const liquidGlassOn = useLiquidGlassActive()
  const isShowPlayerOnLyric = usePlayDetailProfileValue('playDetail.isShowPlayerOnLyric')
  const isPlay = useIsPlay()
  const isShowLyricProgressSetting = settingState.setting['playDetail.isShowLyricProgressSetting']

  const initialDistanceRef = useRef(0)
  const lastDistanceRef = useRef(0)
  const initialFontSizeRef = useRef(0)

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

            const scale = distance / initialDistanceRef.current
            let newSize = Math.round((initialFontSizeRef.current * scale) / 2) * 2
            newSize = Math.max(100, Math.min(newSize, 300))
          }
        },
        onPanResponderRelease: () => {
          if (initialDistanceRef.current > 0 && Number.isFinite(lastDistanceRef.current)) {
            const distance = lastDistanceRef.current
            const scale = distance / initialDistanceRef.current
            let newSize = Math.round((initialFontSizeRef.current * scale) / 2) * 2
            newSize = Math.max(100, Math.min(newSize, 300))
            if (
              Number.isFinite(newSize) &&
              settingState.setting['playDetail.vertical.style.lrcFontSize'] !== newSize
            ) {
              updateSetting({ 'playDetail.vertical.style.lrcFontSize': newSize })
            }
          }
          initialDistanceRef.current = 0
          lastDistanceRef.current = 0
        },
        onPanResponderTerminate: () => {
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
      if (target) global.app_event.setProgress(target.time / 1000)
    },
    [isShowLyricProgressSetting, lyricLines]
  )

  return (
    <View style={styles.container} {...panResponder.panHandlers}>
      <QueLyricList
        lyricLines={lyricLines}
        wordLines={wordLines}
        activeLine={line}
        fontSize={lrcFontSizeValue}
        fontSizeSp={lrcFontSizeValue}
        lineHeight={lrcLineHeight}
        textAlign={lyricTextAlign}
        fontWeight={lrcFontWeight}
        shouldShowWordLyric={shouldShowWordLyric}
        enablePress={isShowLyricProgressSetting}
        onPressLine={handleLinePress}
        active={active}
        isSmallWindow={isSmallWindow}
        rowPaddingH={20}
        rowPaddingV={isSmallWindow ? 6 : 10}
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
  floatPlayBtn: {
    position: 'absolute',
    right: 28,
    bottom: 52,
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
})