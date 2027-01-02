import { useCallback, useMemo, useRef } from 'react'
import {
  View,
  PanResponder,
} from 'react-native'
import { useLyricLines } from '@/plugins/lyric'
import { lyricSeekTime } from '@/core/player/lyricTimeline'
import { createStyle } from '@/utils/tools'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'
import { usePlayDetailProfileValue } from '../usePlayDetailProfileValue'
import { setSpText } from '@/utils/pixelRatio'
import settingState from '@/store/setting/state'
import usePageScale from './usePageScale'
import { useQueTypefacePreload } from '@/core/queLyricFont'
import QueLyricList from '../components/QueLyricList'

export default () => {
  useQueTypefacePreload()
  const { lyricLines, wordLines, forced, offsetMs } = useLyricLines()
  const lrcFontSize = usePlayDetailProfileValue('playDetail.horizontal.style.lrcFontSize')
  const textAlign = usePlayDetailProfileValue('playDetail.style.align')
  const { s } = usePageScale()
  const isWordLyricEnabled = useSettingValue('player.isEnableWordByWordLyric')
  const shouldShowWordLyric = isWordLyricEnabled || forced
  const isLyricBold = useSettingValue('player.isLyricBold')
  const isShowLyricProgressSetting = usePlayDetailProfileValue('playDetail.isShowLyricProgressSetting')
  const size = lrcFontSize / 10
  const lineHeight = Math.round(setSpText(size) * 1.3)
  const fontWeight = isLyricBold ? ('700' as const) : ('400' as const)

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
              settingState.setting['playDetail.horizontal.style.lrcFontSize'] !== newSize
            ) {
              updateSetting({ 'playDetail.horizontal.style.lrcFontSize': newSize })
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
      if (target) global.app_event.setProgress(lyricSeekTime(target.time, offsetMs))
    },
    [isShowLyricProgressSetting, lyricLines, offsetMs]
  )

  const handlePlayLine = useCallback((time: number) => {
    global.app_event.setProgress(lyricSeekTime(Math.round(time * 1000), offsetMs))
  }, [offsetMs])

  return (
    <View style={styles.container} {...panResponder.panHandlers}>
      <QueLyricList
        lyricLines={lyricLines}
        wordLines={wordLines}
        offsetMs={offsetMs}
        fontSize={setSpText(size)}
        fontSizeSp={size}
        lineHeight={lineHeight}
        textAlign={textAlign}
        fontWeight={fontWeight}
        shouldShowWordLyric={shouldShowWordLyric}
        enablePress={isShowLyricProgressSetting}
        onPressLine={handleLinePress}
        rowPaddingH={s(20)}
        rowPaddingV={s(10)}
        enablePlayLine={isShowLyricProgressSetting}
        onPlayLine={handlePlayLine}
      />
    </View>
  )
}

const styles = createStyle({
  container: {
    flex: 1,
  },
})