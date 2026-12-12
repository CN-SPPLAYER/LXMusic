import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { Dimensions, InteractionManager, PanResponder, StyleSheet, View } from 'react-native'
import Animated, {
  Easing as RNEasing,
  ReduceMotion,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import PluginManage from '@/screens/Home/Views/PluginManage'
import ThemePage from '@/screens/Home/Views/Theme'
import DownloadPage from '@/screens/Home/Views/Download'
import XiaoaiSpeaker from '@/screens/Home/Views/XiaoaiSpeaker'
import SettingPage from '@/screens/Home/Views/Setting'
import Header from './Header'
import PageContent from '@/components/PageContent'
import { closeToolPage, useToolPage, type ToolPageKey } from '@/core/toolOverlay'
import { requestSettingDetailBack, setSettingDetailTitle } from '@/core/common'
import commonState from '@/store/common/state'
import { drawerProbeTransition } from '@/utils/drawerPerfProbe'

const DURATION = 260
const SNAP_BACK_DURATION = 160
const EDGE_WIDTH = 26
const POP_RATIO = 0.28
const OPEN_PREHEAT_FRAMES = 2
const CLOSE_SETTLE_FRAMES = 2

export default memo(({ variant = 'overlay' }: { variant?: 'overlay' | 'pane' }) => {
  const key = useToolPage()
  const isPane = variant === 'pane'

  const width = Dimensions.get('window').width
  const translateX = useSharedValue(width)
  const [warmed, setWarmed] = useState(false)
  const [onTop, setOnTop] = useState(false)
  const [shownKey, setShownKey] = useState<ToolPageKey | null>(null)
  const [settingEpoch, setSettingEpoch] = useState(0)

  const shownKeyRef = useRef<ToolPageKey | null>(null)
  shownKeyRef.current = shownKey
  const runToken = useRef(0)

  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      console.log('[Drawer][Tool] warmed by InteractionManager')
      setWarmed(true)
    })
    const timer = setTimeout(() => {
      console.log('[Drawer][Tool] warmed by timeout')
      setWarmed(true)
    }, 800)
    return () => {
      task.cancel()
      clearTimeout(timer)
    }
  }, [])

  const isSettingSubPage = () =>
    Boolean(commonState.settingDetailTitle || (global as any).lx.settingDetailActive)

  const finishClose = useCallback(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const wasSetting = shownKeyRef.current === 'setting'
        setOnTop(false)
        setShownKey(null)
        if (wasSetting && isSettingSubPage()) setSettingEpoch((v) => v + 1)
        setSettingDetailTitle(null)
        ;(global as any).lx.settingDetailActive = false
      })
    })
  }, [])

  const handleAnimationEnd = useCallback(
    (opened: boolean, finished: boolean, detailKey: string, token: number) => {
      drawerProbeTransition(false, { surface: 'tool', key: detailKey })
      if (token !== runToken.current) return
      if (!finished || !opened) finishClose()
    },
    [finishClose]
  )

  useEffect(() => {
    if (!warmed) return
    const token = ++runToken.current
    const opening = key != null
    console.log(
      `[Drawer][Tool] 开合 key=${key} opening=${opening} token=${token} width=${width} warmed=${warmed}`
    )
    if (opening) {
      setShownKey(key)
      setOnTop(true)
      if (key === 'setting') setSettingEpoch((v) => v + 1)
    }
    drawerProbeTransition(true, { surface: 'tool', key: key ?? 'close' })
    cancelAnimation(translateX)

    const start = () => {
      if (runToken.current !== token) return
      translateX.value = withTiming(
        opening ? 0 : width,
        {
          duration: DURATION,
          easing: RNEasing.out(RNEasing.cubic),
          reduceMotion: ReduceMotion.Never,
        },
        (finished) => {
          'worklet'
          runOnJS(handleAnimationEnd)(opening, finished === true, key ?? 'close', token)
        }
      )
    }

    if (!opening) {
      start()
      return
    }
    let frame = 0
    let raf = 0
    const preheat = () => {
      frame += 1
      if (frame >= OPEN_PREHEAT_FRAMES) {
        start()
        return
      }
      raf = requestAnimationFrame(preheat)
    }
    raf = requestAnimationFrame(preheat)
    return () => {
      cancelAnimationFrame(raf)
    }
  }, [key, warmed, width, translateX, handleAnimationEnd])

  const prevWidthRef = useRef(width)
  useEffect(() => {
    if (prevWidthRef.current === width) return
    prevWidthRef.current = width
    if (key != null) closeToolPage()
  }, [width, key])

  useEffect(() => {
    console.log(`[Drawer][Tool] onTop=${onTop} shownKey=${shownKey}`)
  }, [onTop, shownKey])

  useEffect(() => {
    console.log(`[Drawer][Tool] warmed=${warmed} key=${key}`)
  }, [warmed, key])

  useEffect(() => {
    if (key != null || shownKey != null || !onTop) return
    setOnTop(false)
    translateX.value = width
    setSettingDetailTitle(null)
    ;(global as any).lx.settingDetailActive = false
  }, [key, shownKey, onTop, width, translateX])

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (evt) => evt.nativeEvent.pageX <= EDGE_WIDTH,
      onMoveShouldSetPanResponder: (_evt, g) =>
        Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_evt, g) => {
        translateX.value = Math.max(0, g.dx)
      },
      onPanResponderRelease: (_evt, g) => {
        if (g.dx > width * POP_RATIO) {
          closeToolPage()
          return
        }
        translateX.value = withTiming(0, {
          duration: SNAP_BACK_DURATION,
          easing: RNEasing.out(RNEasing.cubic),
          reduceMotion: ReduceMotion.Never,
        })
      },
      onPanResponderTerminate: () => {
        translateX.value = withTiming(0, {
          duration: SNAP_BACK_DURATION,
          easing: RNEasing.out(RNEasing.cubic),
          reduceMotion: ReduceMotion.Never,
        })
      },
    })
  ).current

  const slideStyle = useAnimatedStyle(
    () => ({
      transform: [{ translateX: translateX.value }],
    }),
    []
  )

  if (!warmed) return null

  return (
    <Animated.View
      pointerEvents={onTop ? 'auto' : 'none'}
      style={[StyleSheet.absoluteFill, slideStyle, { zIndex: onTop ? 1200 : -1 }]}
      {...(isPane ? {} : panResponder.panHandlers)}
    >
      <PageContent>
        <View style={styles.body}>
          <View
            style={[styles.page, shownKey === 'plugin' ? null : styles.pageHidden]}
            pointerEvents={shownKey === 'plugin' ? 'auto' : 'none'}
          >
            <PluginManage onBack={closeToolPage} />
          </View>
          <View
            style={[styles.page, shownKey === 'theme' ? null : styles.pageHidden]}
            pointerEvents={shownKey === 'theme' ? 'auto' : 'none'}
          >
            <ThemePage onBack={closeToolPage} />
          </View>
          <View
            style={[styles.page, shownKey === 'download' ? null : styles.pageHidden]}
            pointerEvents={shownKey === 'download' ? 'auto' : 'none'}
          >
            <DownloadPage onBack={closeToolPage} />
          </View>
          { }
          <View
            style={[styles.page, shownKey === 'xiaoai' ? null : styles.pageHidden]}
            pointerEvents={shownKey === 'xiaoai' ? 'auto' : 'none'}
          >
            <Header navId="nav_xiaoai" onBack={closeToolPage} />
            <View style={styles.content}>
              <XiaoaiSpeaker />
            </View>
          </View>
          <View
            style={[styles.page, shownKey === 'setting' ? null : styles.pageHidden]}
            pointerEvents={shownKey === 'setting' ? 'auto' : 'none'}
          >
            <Header navId="nav_setting" onBack={closeToolPage} />
            <View style={styles.content}>
              <SettingPage key={`setting_${settingEpoch}`} />
            </View>
          </View>
        </View>
      </PageContent>
    </Animated.View>
  )
})

const styles = StyleSheet.create({
  body: { flex: 1 },
  page: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  content: { flex: 1 },
  pageHidden: { opacity: 0 },
})
