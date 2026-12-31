import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { View, PanResponder } from 'react-native'
import {
  isCurrentWordLyricForced,
  useLrcPlay,
  useLrcSet,
  useLrcWordSet,
} from '@/plugins/lyric'
import { createStyle } from '@/utils/tools'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'
import { usePlayDetailProfileValue } from '../usePlayDetailProfileValue'
import { setSpText } from '@/utils/pixelRatio'
import settingState from '@/store/setting/state'
import PlayLine, { type PlayLineType } from '../components/PlayLine'
import QueLyricList from '../components/QueLyricList'

export default () => {
  const lyricLines = useLrcSet()
  const wordLines = useLrcWordSet()
  const { line } = useLrcPlay()
  const activeLine =
    lyricLines.length > 0 ? Math.min(Math.max(line, 0), lyricLines.length - 1) : 0
  const lrcFontSize = usePlayDetailProfileValue('playDetail.horizontal.style.lrcFontSize')
  const lyricTextAlign = usePlayDetailProfileValue('playDetail.style.align')
  const isWordLyricEnabled = useSettingValue('player.isEnableWordByWordLyric')
  const shouldShowWordLyric = isWordLyricEnabled || isCurrentWordLyricForced()
  const isLyricBold = useSettingValue('player.isLyricBold')
  const isShowLyricProgressSetting = usePlayDetailProfileValue(
    'playDetail.isShowLyricProgressSetting'
  )
  const [previewFontSize, setPreviewFontSize] = useState<number | null>(null)
  const size = (previewFontSize ?? lrcFontSize) / 10
  const lineHeight = Math.round(setSpText(size) * 1.3)
  const fontWeight = isLyricBold ? ('700' as const) : ('400' as const)
  const playLineRef = useRef<PlayLineType>(null)
  const dragTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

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

  useEffect(() => {
    return () => {
      if (dragTimerRef.current) clearTimeout(dragTimerRef.current)
    }
  }, [])

  const handleDragChange = useCallback(
    (dragging: boolean, index: number) => {
      if (!isShowLyricProgressSetting) return
      if (dragTimerRef.current) {
        clearTimeout(dragTimerRef.current)
        dragTimerRef.current = null
      }
      if (dragging) {
        const target = lyricLines[index]
        if (target) {
          playLineRef.current?.setExternalTime(target.time)
          playLineRef.current?.setVisible(true)
        }
        return
      }
      dragTimerRef.current = setTimeout(() => {
        dragTimerRef.current = null
        playLineRef.current?.setVisible(false)
        playLineRef.current?.setExternalTime(null)
      }, 3000)
    },
    [isShowLyricProgressSetting, lyricLines]
  )

  const handlePlayLine = useCallback((time: number) => {
    playLineRef.current?.setVisible(false)
    playLineRef.current?.setExternalTime(null)
    global.app_event.setProgress(time)
  }, [])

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
      <QueLyricList
        lyricLines={lyricLines}
        wordLines={wordLines}
        activeLine={activeLine}
        fontSize={setSpText(size)}
        fontSizeSp={size}
        lineHeight={lineHeight}
        textAlign={lyricTextAlign}
        fontWeight={fontWeight}
        shouldShowWordLyric={shouldShowWordLyric}
        enablePress={isShowLyricProgressSetting}
        onPressLine={handleLinePress}
        onDragChange={handleDragChange}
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
})
