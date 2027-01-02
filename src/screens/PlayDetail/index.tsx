import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Navigation } from 'react-native-navigation'
import useOrientation from '@/hooks/useOrientation'

import Vertical from './Vertical'
import Horizontal from './Horizontal'
import EqualizerPopup from './components/EqualizerPopup'
import PageContent from '@/components/PageContent'
import ErrorBoundary from '@/components/common/ErrorBoundary'
import { OverlayHostProvider } from '@/components/common/OverlayHost'
import { PLAY_DETAIL_GLASS_SOURCE_ID } from '@/components/player/PlayerBar/LiquidGlass'
import StatusBar from '@/components/common/StatusBar'
import { useSettingValue } from '@/store/setting/hook'
import settingActions from '@/store/setting/action'
import { setPlaybackRate } from '@/plugins/player'
import {
  activatePlayDetailProfile,
  beginPlayDetailProfileSync,
  deactivatePlayDetailProfile,
  endPlayDetailProfileSync,
} from '@/core/playDetailProfile'
import usePlainBlurBackground from './usePlainBlurBackground'
import { PlayDetailInkProvider } from './PlayDetailInkContext'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { SystemFontContext } from '@/components/common/Text'
import { useLyricFontFamily } from '@/core/lyricFont'
import { useLyricClockTicker } from '@/core/player/lyricClock'
import { log } from '@/utils/log'

const FIRST_LAYOUT_TIMEOUT = 1800

export default ({ componentId }: { componentId: string }) => {
  useLyricClockTicker()
  const isHorizontalMode = useOrientation() === 'horizontal'
  const style = useSettingValue('playDetail.style.newUI')
  const profiles = useSettingValue('playDetail.profiles')
  const bgDynamic = useSettingValue('playDetail.bgDynamic' as keyof LX.AppSetting) as
    | boolean
    | undefined
  const plainBlurBackground = usePlainBlurBackground()
  const [degraded, setDegraded] = useState(false)
  const laidOutRef = useRef(false)
  const forceDynamicBg = bgDynamic !== false && !plainBlurBackground && !degraded
  const { pic } = usePlayerMusicInfo()
  const lyricFontFamily = useLyricFontFamily()
  const bgPic = pic?.startsWith('/') ? 'file://' + pic : pic || null
  const darkInkAvailable = useMemo(
    () => forceDynamicBg && !plainBlurBackground && !degraded && typeof bgPic === 'string' && bgPic.length > 0,
    [forceDynamicBg, plainBlurBackground, degraded, bgPic]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      if (laidOutRef.current) return
      setDegraded(true)
      log.warn('UI playDetail first_layout_timeout action=degrade_background')
    }, FIRST_LAYOUT_TIMEOUT)
    return () => clearTimeout(timer)
  }, [])

  const handleRootLayout = useCallback(() => {
    laidOutRef.current = true
  }, [])

  const [mountedDirs, setMountedDirs] = useState(() => ({
    vertical: !isHorizontalMode,
    horizontal: isHorizontalMode,
  }))
  useEffect(() => {
    setMountedDirs((prev) =>
      isHorizontalMode
        ? prev.horizontal
          ? prev
          : { ...prev, horizontal: true }
        : prev.vertical
          ? prev
          : { ...prev, vertical: true }
    )
  }, [isHorizontalMode])

  const applyProfile = useCallback(() => {
    const activation = activatePlayDetailProfile(style, isHorizontalMode, profiles, componentId)
    beginPlayDetailProfileSync()
    settingActions.updateSetting(activation.settings)
    endPlayDetailProfileSync()
    if (global.lx.playerStatus.isInitialized) {
      void setPlaybackRate(activation.profile.playbackRate).catch(() => {})
    }
  }, [componentId, isHorizontalMode, profiles, style])

  useEffect(() => {
    applyProfile()
  }, [applyProfile])

  useEffect(() => {
    const appearSubscription = Navigation.events().registerComponentDidAppearListener(
      ({ componentId: appearedId }) => {
        if (appearedId === componentId) applyProfile()
      }
    )
    const disappearSubscription = Navigation.events().registerComponentDidDisappearListener(
      ({ componentId: disappearedId }) => {
        if (disappearedId === componentId) deactivatePlayDetailProfile(componentId)
      }
    )
    return () => {
      appearSubscription.remove()
      disappearSubscription.remove()
    }
  }, [componentId, applyProfile])

  return (
    <SystemFontContext.Provider value={lyricFontFamily}>
    <PlayDetailInkProvider darkInkAvailable={darkInkAvailable}>
    <PageContent
      dynamicCover={bgPic}
      allowDynamicBackground
      forceDynamicBg={forceDynamicBg}
      plainBlurBackground={plainBlurBackground}
      immersiveCover={style === 'v3' && !degraded}
      glassSourceNativeId={PLAY_DETAIL_GLASS_SOURCE_ID}
    >
      <StatusBar />
      <View style={styles.stack} onLayout={handleRootLayout} collapsable={false}>
        <OverlayHostProvider>
          {mountedDirs.vertical ? (
            <View
              style={[styles.layer, isHorizontalMode ? styles.layerHidden : null]}
              pointerEvents={isHorizontalMode ? 'none' : 'auto'}
            >
              <ErrorBoundary title="播放详情页渲染失败">
                <Vertical key="play-detail-vertical" componentId={componentId} />
              </ErrorBoundary>
            </View>
          ) : null}
          {mountedDirs.horizontal ? (
            <View
              style={[styles.layer, isHorizontalMode ? null : styles.layerHidden]}
              pointerEvents={isHorizontalMode ? 'auto' : 'none'}
            >
              <ErrorBoundary title="播放详情页渲染失败">
                <Horizontal key="play-detail-horizontal" componentId={componentId} />
              </ErrorBoundary>
            </View>
          ) : null}
          {}
          <EqualizerPopup />
        </OverlayHostProvider>
      </View>
    </PageContent>
    </PlayDetailInkProvider>
    </SystemFontContext.Provider>
  )
}

const styles = StyleSheet.create({
  stack: {
    flex: 1,
    overflow: 'hidden',
  },
  layer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },

  layerHidden: {
    opacity: 0,
  },
})
