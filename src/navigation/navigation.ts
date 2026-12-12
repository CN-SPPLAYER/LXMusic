import { Navigation, type Options } from 'react-native-navigation'

import {
  HOME_SCREEN,
  PLAY_DETAIL_SCREEN,
  VISUALIZER_SCREEN,
  SONGLIST_DETAIL_SCREEN,
  TOOL_PAGE_SCREEN,
  SIMILAR_SONGS_SCREEN,
  COMMENT_SCREEN,
  ARTIST_DETAIL_SCREEN,
  ALBUM_DETAIL_SCREEN,
  DOWNLOAD_MANAGER_SCREEN,
  THEME_EDITOR_SCREEN,
  PLAY_STATS_SCREEN,
} from './screenNames'

import themeState from '@/store/theme/state'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import commonState from '@/store/common/state'
import commonActions from '@/store/common/action'
import { NAV_SHEAR_NATIVE_IDS, COMPONENT_IDS } from '@/config/constant'
import { getStatusBarStyle, popTo } from './utils'
import { windowSizeTools } from '@/utils/windowSizeTools'
import { log } from '@/utils/log'
import { type ListInfoItem } from '@/store/songlist/state'

const PUSH_SLOT_TIMEOUT = 1200
const inFlightPushes = new Set<string>()

const handlePushError = (err: unknown) => {
  if (__DEV__) console.warn('[Navigation] push failed:', err instanceof Error ? err.message : err)
}

const releasePushSlot = (screen: string) => {
  inFlightPushes.delete(screen)
}

const handleGuardedPushError = (screen: COMPONENT_IDS) => (err: unknown) => {
  releasePushSlot(screen)
  handlePushError(err)
}

const acquirePushSlot = (screen: COMPONENT_IDS) => {
  if (inFlightPushes.has(screen)) {
    if (__DEV__) console.warn('[Navigation] push ignored, slot in flight:', screen)
    return false
  }
  inFlightPushes.add(screen)
  const knownIds = new Set(commonState.componentIds.map((component) => component.id))
  let timer: ReturnType<typeof setTimeout> | null = null
  const stopWatching = () => {
    if (timer) clearTimeout(timer)
    timer = null
    global.state_event.off('componentIdsUpdated', handleIds)
  }
  const handleIds = (ids: Array<{ name: COMPONENT_IDS; id: string }>) => {
    if (!ids.some((component) => component.name === screen && !knownIds.has(component.id))) return
    stopWatching()
    releasePushSlot(screen)
  }
  timer = setTimeout(() => {
    stopWatching()
    releasePushSlot(screen)
  }, PUSH_SLOT_TIMEOUT)
  global.state_event.on('componentIdsUpdated', handleIds)
  return true
}

function slideFromRight() {
  const width = windowSizeTools.getSize().width || 400
  const parallax = Math.round(width * 0.3)
  return {
    push: {
      waitForRender: true,
      content: {
        enter: {
          translationX: {
            from: width,
            to: 0,
            duration: 340,
            interpolation: 'decelerate' as const,
          },
        },
        exit: {
          translationX: {
            from: 0,
            to: -parallax,
            duration: 340,
            interpolation: 'decelerate' as const,
          },
        },
      },
    },
    pop: {
      content: {
        enter: {
          translationX: {
            from: -parallax,
            to: 0,
            duration: 280,
            interpolation: 'decelerate' as const,
          },
        },
        exit: {
          translationX: {
            from: 0,
            to: width,
            duration: 280,
            interpolation: 'decelerate' as const,
          },
        },
      },
    },
  }
}

export async function pushHomeScreen() {

  const theme = themeState.theme
  const lockLandscape = settingState.setting['common.lockLandscape']
  if (lockLandscape) {
    const { setScreenOrientation } = require('@/utils/nativeModules/utils')
    setScreenOrientation('landscape')
  }

  return Navigation.setRoot({
    root: {
      stack: {
        children: [
          {
            component: {
              name: HOME_SCREEN,
              options: {
                topBar: {
                  visible: false,
                  height: 0,
                  drawBehind: false,
                },
                statusBar: {
                  drawBehind: true,
                  visible: !settingState.setting['common.hideStatusBar'],
                  style: getStatusBarStyle(theme.isDark),
                  backgroundColor: 'transparent',
                },
                navigationBar: {
                  visible: !settingState.setting['common.hideNavigationBar'],
                  backgroundColor: 'transparent',
                },
                orientation: lockLandscape ? ['landscape'] : ['portrait', 'landscape'],
                layout: {
                  componentBackgroundColor: theme['c-root-background'],
                  fitSystemWindows: false,
                },
                gestureEnabled: false,
              },
            },
          },
        ],
      },
    },
  }).then((result) => {
    commonActions.resetComponentIds()
    return result
  })
}
const PLAY_DETAIL_PUSH_LOCK_TIMEOUT = 12000
const PLAY_DETAIL_APPEAR_TIMEOUT = 2600
const PLAY_DETAIL_APPEAR_RETRY_TIMEOUT = 2000
const PLAY_DETAIL_POP_TIMEOUT = 800

type ComponentIdEntry = { name: COMPONENT_IDS; id: string }

let playDetailPushLocked = false
let playDetailPushLockTimer: ReturnType<typeof setTimeout> | null = null
let playDetailPushSeen = false
let playDetailFlowRunning = false

const logPlayDetailNav = (msg: string) => {
  if (__DEV__) console.warn(`[Navigation][playDetail] ${msg}`)
  log.warn(`NAV playDetail ${msg}`)
}

const findPlayDetailComponents = () =>
  commonState.componentIds.filter((c) => c.name === COMPONENT_IDS.playDetail)

const isLiveComponentId = (id?: string | null) =>
  !!id && commonState.componentIds.some((c) => c.id === id)

const purgePlayDetailComponents = () => {
  const entries = findPlayDetailComponents()
  for (const entry of entries) commonActions.removeComponentId(entry.id)
  return entries.length
}

const resolvePushTargetId = (preferred: string) => {
  if (isLiveComponentId(preferred)) return preferred
  const homeId = commonState.componentIds.find((c) => c.name === COMPONENT_IDS.home)?.id
  if (homeId) return homeId
  return commonState.componentIds[commonState.componentIds.length - 1]?.id ?? preferred
}

const popWithTimeout = (id: string) =>
  Promise.race([
    Navigation.pop(id).catch(() => {}),
    new Promise<void>((resolve) => setTimeout(resolve, PLAY_DETAIL_POP_TIMEOUT)),
  ])

const popToWithTimeout = (id: string) =>
  Promise.race([
    popTo(id),
    new Promise<void>((resolve) => setTimeout(resolve, PLAY_DETAIL_POP_TIMEOUT)),
  ])

const watchPlayDetailAppear = (timeout: number) => {
  let finish: (appeared: boolean) => void = () => {}
  const promise = new Promise<boolean>((resolve) => {
    let settled = false
    let subscription: { remove: () => void } | null = null
    let timer: ReturnType<typeof setTimeout> | null = null
    const done = (appeared: boolean) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      subscription?.remove()
      resolve(appeared)
    }
    finish = done
    subscription = Navigation.events().registerComponentDidAppearListener(({ componentName }) => {
      if (componentName !== PLAY_DETAIL_SCREEN) return
      done(true)
    })
    timer = setTimeout(() => done(false), timeout)
  })
  return { promise, dispose: () => finish(false) }
}

const buildPlayDetailOptions = (skipAnimation: boolean, waitForRender: boolean): Options => {
  const theme = themeState.theme
  const lockLandscape = settingState.setting['common.lockLandscape']
  const winWidth = windowSizeTools.getSize().width || 400
  const parallax = Math.round(winWidth * 0.3)

  return {
    topBar: {
      visible: false,
      height: 0,
      drawBehind: false,
    },
    statusBar: {
      drawBehind: true,
      visible: !settingState.setting['common.hideStatusBar'],
      style: getStatusBarStyle(theme.isDark),
      backgroundColor: 'transparent',
    },
    navigationBar: {
      visible: !settingState.setting['common.hideNavigationBar'],
      backgroundColor: 'transparent',
    },
    layout: {
      componentBackgroundColor: theme['c-content-background'],
      fitSystemWindows: false,
      orientation: lockLandscape ? ['landscape'] : ['portrait', 'landscape'],
    },
    animations: {
      push: skipAnimation
        ? { waitForRender }
        : {
            waitForRender,
            content: {
              enter: {
                translationX: {
                  from: winWidth,
                  to: 0,
                  duration: 340,
                  interpolation: 'decelerate',
                },
              },
              exit: {
                translationX: {
                  from: 0,
                  to: -parallax,
                  duration: 340,
                  interpolation: 'decelerate',
                },
              },
            },
          },
      pop: {
        content: {
          enter: {
            translationX: {
              from: -parallax,
              to: 0,
              duration: 300,
              interpolation: 'decelerate',
            },
          },
          exit: {
            translationX: {
              from: 0,
              to: winWidth,
              duration: 300,
              interpolation: 'decelerate',
            },
          },
        },
      },
    },
  } as Options
}

const applyPlayDetailOrientation = () => {
  const homeId = commonState.componentIds.find((c) => c.name === COMPONENT_IDS.home)?.id
  if (!homeId) return
  Navigation.mergeOptions(homeId, {
    layout: {
      orientation: settingState.setting['common.lockLandscape']
        ? ['landscape']
        : ['portrait', 'landscape'],
    },
  })
}

const runPlayDetailPushAttempt = (
  parentId: string,
  skipAnimation: boolean,
  waitForRender: boolean
) => {
  const watcher = watchPlayDetailAppear(
    waitForRender ? PLAY_DETAIL_APPEAR_TIMEOUT : PLAY_DETAIL_APPEAR_RETRY_TIMEOUT
  )
  requestAnimationFrame(() => {
    void Navigation.push(parentId, {
      component: {
        name: PLAY_DETAIL_SCREEN,
        options: buildPlayDetailOptions(skipAnimation, waitForRender),
      },
    }).catch((err) => {
      handlePushError(err)
      logPlayDetailNav(`push_rejected parent=${parentId}`)
      watcher.dispose()
    })
  })
  return watcher
}

const isPlayDetailComponentId = (id: string) =>
  commonState.componentIds.some((c) => c.id === id && c.name === COMPONENT_IDS.playDetail)

const runPlayDetailPushFlow = async (componentId: string, skipAnimation: boolean) => {
  applyPlayDetailOrientation()

  try {
    const firstParent = resolvePushTargetId(componentId)
    if (isPlayDetailComponentId(firstParent)) return

    const first = runPlayDetailPushAttempt(firstParent, skipAnimation, true)
    if (await first.promise) return

    const stuckEntries = findPlayDetailComponents()
    if (stuckEntries.length) {
      logPlayDetailNav(`push_stuck_mounted count=${stuckEntries.length}`)
    }
    if (isLiveComponentId(firstParent)) {
      await popToWithTimeout(firstParent)
    } else {
      for (const entry of stuckEntries) await popWithTimeout(entry.id)
    }
    purgePlayDetailComponents()

    const retryParent = resolvePushTargetId(componentId)
    if (!isPlayDetailComponentId(retryParent)) {
      const retry = runPlayDetailPushAttempt(retryParent, skipAnimation, false)
      if (await retry.promise) {
        logPlayDetailNav('push_recovered')
        return
      }
      purgePlayDetailComponents()
    }

    const homeId = commonState.componentIds.find((c) => c.name === COMPONENT_IDS.home)?.id
    if (homeId && homeId !== retryParent && !isPlayDetailComponentId(homeId)) {
      const homeFallback = runPlayDetailPushAttempt(homeId, skipAnimation, false)
      if (await homeFallback.promise) {
        logPlayDetailNav('push_recovered_from_home')
        return
      }
    }

    purgePlayDetailComponents()
    logPlayDetailNav('push_failed_after_retry')
  } catch (err) {
    handlePushError(err)
    purgePlayDetailComponents()
  } finally {
    playDetailFlowRunning = false
    releasePlayDetailPushLock()
  }
}

const releasePlayDetailPushLock = () => {
  playDetailPushLocked = false
  if (playDetailPushLockTimer) {
    clearTimeout(playDetailPushLockTimer)
    playDetailPushLockTimer = null
  }
}

const armPlayDetailPushLock = () => {
  playDetailPushLocked = true
  if (playDetailPushLockTimer) clearTimeout(playDetailPushLockTimer)
  playDetailPushLockTimer = setTimeout(releasePlayDetailPushLock, PLAY_DETAIL_PUSH_LOCK_TIMEOUT)
}

let playDetailPushLockWatched = false

const watchPlayDetailPushLock = () => {
  if (playDetailPushLockWatched) return
  if (!global.state_event) return
  playDetailPushLockWatched = true
  global.state_event.on('componentIdsUpdated', (ids: ComponentIdEntry[]) => {
    const hasPlayDetail = ids.some((c) => c.name === COMPONENT_IDS.playDetail)
    if (hasPlayDetail) {
      playDetailPushSeen = true
      releasePlayDetailPushLock()
    } else if (playDetailPushSeen) {
      playDetailPushSeen = false
      releasePlayDetailPushLock()
    }
  })
}

export const purgeStalePlayDetailComponents = () => {
  if (playDetailFlowRunning) return
  const ids = commonState.componentIds
  let topNonPlayDetail: ComponentIdEntry | undefined
  for (let i = ids.length - 1; i >= 0; i--) {
    if (ids[i].name === COMPONENT_IDS.playDetail) continue
    topNonPlayDetail = ids[i]
    break
  }
  if (topNonPlayDetail?.name !== COMPONENT_IDS.home) return
  const purged = purgePlayDetailComponents()
  if (purged) logPlayDetailNav(`purged_stale_records_on_home_appear count=${purged}`)
}

type PopToResult = 'ok' | 'missing' | 'timeout'

const popToComponent = async (id: string): Promise<PopToResult> => {
  let timer: ReturnType<typeof setTimeout> | null = null
  try {
    return await Promise.race<PopToResult>([
      Navigation.popTo(id).then(
        () => 'ok' as PopToResult,
        () => 'missing' as PopToResult
      ),
      new Promise<PopToResult>((resolve) => {
        timer = setTimeout(() => resolve('timeout'), PLAY_DETAIL_POP_TIMEOUT)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export function pushPlayDetailScreen(componentId: string, skipAnimation = false) {
  watchPlayDetailPushLock()

  const playDetailEntries = findPlayDetailComponents()
  const existingPlayDetail = playDetailEntries[playDetailEntries.length - 1]
  if (existingPlayDetail) {
    const topId = commonState.componentIds[commonState.componentIds.length - 1]?.id
    if (topId === existingPlayDetail.id) return
    if (playDetailPushLocked) return

    armPlayDetailPushLock()
    playDetailFlowRunning = true
    void popToComponent(existingPlayDetail.id).then((result) => {
      playDetailFlowRunning = false
      releasePlayDetailPushLock()
      if (result === 'missing') {
        logPlayDetailNav(`popTo_stale id=${existingPlayDetail.id}`)
        commonActions.removeComponentId(existingPlayDetail.id)
        requestAnimationFrame(() => pushPlayDetailScreen(componentId, skipAnimation))
      }
    })
    return
  }

  if (playDetailPushLocked || playDetailFlowRunning) return
  armPlayDetailPushLock()
  playDetailFlowRunning = true
  void runPlayDetailPushFlow(componentId, skipAnimation)
}

export function pushVisualizerScreen(componentId: string) {
  if (!acquirePushSlot(COMPONENT_IDS.visualizer)) return
  requestAnimationFrame(() => {
    void Navigation.push(componentId, {
      component: {
        name: VISUALIZER_SCREEN,
        options: {
          topBar: {
            visible: false,
            height: 0,
            drawBehind: false,
          },
          statusBar: {
            drawBehind: true,
            visible: false,
            style: 'light',
            backgroundColor: 'transparent',
          },
          navigationBar: {
            visible: false,
            backgroundColor: '#000',
          },
          layout: {
            componentBackgroundColor: '#000',
            orientation: ['landscape'],
          },
        },
      },
    }).catch(handleGuardedPushError(COMPONENT_IDS.visualizer))
  })
}

export function pushToolPageScreen(componentId: string, page: 'plugin' | 'theme' | 'download') {
  const theme = themeState.theme
  void Navigation.push(componentId, {
    component: {
      name: TOOL_PAGE_SCREEN,
      passProps: { page },
      options: {
        topBar: { visible: false, height: 0, drawBehind: false },
        statusBar: {
          drawBehind: true,
          visible: !settingState.setting['common.hideStatusBar'],
          style: getStatusBarStyle(theme.isDark),
          backgroundColor: 'transparent',
        },
        navigationBar: {
          visible: !settingState.setting['common.hideNavigationBar'],
          backgroundColor: 'transparent',
        },
        layout: {
          componentBackgroundColor: theme['c-content-background'],
          fitSystemWindows: false,
        },
      },
    },
  }).catch(handlePushError)
}

export function pushCommentScreen(componentId: string) {
  if (!acquirePushSlot(COMPONENT_IDS.comment)) return
  requestAnimationFrame(() => {
    const theme = themeState.theme

    void Navigation.push(componentId, {
      component: {
        name: COMMENT_SCREEN,
        options: {
          topBar: {
            visible: false,
            height: 0,
            drawBehind: false,
          },
          statusBar: {
            drawBehind: true,
            visible: !settingState.setting['common.hideStatusBar'],
            style: getStatusBarStyle(theme.isDark),
            backgroundColor: 'transparent',
          },
          navigationBar: {
            visible: !settingState.setting['common.hideNavigationBar'],
            backgroundColor: 'transparent',
          },
          layout: {
            componentBackgroundColor: theme['c-content-background'],
            fitSystemWindows: false,
          },
          animations: {
            push: {
              content: {
                translationX: {
                  from: windowSizeTools.getSize().width,
                  to: 0,
                  duration: 300,
                },
              },
            },
            pop: {
              content: {
                translationX: {
                  from: 0,
                  to: windowSizeTools.getSize().width,
                  duration: 300,
                },
              },
            },
          },
        },
      },
    }).catch(handleGuardedPushError(COMPONENT_IDS.comment))
  })
}

const ARTIST_PUSH_DEDUPE_WINDOW = 600
let lastArtistPushKey = ''
let lastArtistPushAt = 0
let lastArtistPushComponentId = ''

const findTopArtistComponentId = () => {
  for (let i = commonState.componentIds.length - 1; i >= 0; i--) {
    const component = commonState.componentIds[i]
    if (component.name === COMPONENT_IDS.ARTIST_DETAIL) return component.id
  }
  return ''
}

export function pushArtistDetailScreen(
  componentId: string,
  artistInfo: { id: string; mid?: string; name: string; picUrl?: string; source?: string }
) {
  const pushKey = `${artistInfo?.source ?? ''}:${artistInfo?.id ?? ''}`
  const now = Date.now()
  if (pushKey === lastArtistPushKey && now - lastArtistPushAt < ARTIST_PUSH_DEDUPE_WINDOW) {
    return Promise.resolve(findTopArtistComponentId() || lastArtistPushComponentId)
  }
  lastArtistPushKey = pushKey
  lastArtistPushAt = now

  const theme = themeState.theme
  return Navigation.push(componentId, {
    component: {
      name: ARTIST_DETAIL_SCREEN,
      passProps: {
        artistInfo,
      },
      options: {
        topBar: {
          visible: false,
          height: 0,
        },
        statusBar: {
          drawBehind: true,
          visible: !settingState.setting['common.hideStatusBar'],
          style: getStatusBarStyle(theme.isDark),
          backgroundColor: 'transparent',
        },
        layout: {
          componentBackgroundColor: theme['c-page-base'],
          fitSystemWindows: false,
        },
        popGesture: true,
        animations: slideFromRight(),
      },
    },
  }).then(
    (id) => {
      lastArtistPushComponentId = id
      return id
    },
    (err) => {
      handlePushError(err)
      return ''
    }
  )
}

export function pushAlbumDetailScreen(componentId: string, albumInfo: any) {
  if (!acquirePushSlot(COMPONENT_IDS.ALBUM_DETAIL_SCREEN)) return Promise.resolve('')
  const theme = themeState.theme
  return Navigation.push(componentId, {
    component: {
      name: ALBUM_DETAIL_SCREEN,
      passProps: {
        albumInfo,
      },
      options: {
        topBar: {
          visible: false,
          height: 0,
        },
        statusBar: {
          drawBehind: true,
          visible: !settingState.setting['common.hideStatusBar'],
          style: getStatusBarStyle(theme.isDark),
          backgroundColor: 'transparent',
        },
        layout: {
          componentBackgroundColor: theme['c-page-base'],
          fitSystemWindows: false,
        },
        popGesture: true,
        animations: slideFromRight(),
      },
    },
  }).catch((err) => {
    handleGuardedPushError(COMPONENT_IDS.ALBUM_DETAIL_SCREEN)(err)
    return ''
  })
}

export function pushDownloadManagerScreen(componentId: string) {
  const theme = themeState.theme
  return Navigation.push(componentId, {
    component: {
      name: DOWNLOAD_MANAGER_SCREEN,
      options: {
        topBar: {
          visible: false,
          height: 0,
        },
        statusBar: {
          drawBehind: true,
          visible: !settingState.setting['common.hideStatusBar'],
          style: getStatusBarStyle(theme.isDark),
          backgroundColor: 'transparent',
        },
        layout: {
          componentBackgroundColor: theme['c-page-base'],
          fitSystemWindows: false,
        },
        animations: slideFromRight(),
      },
    },
  })
}

export function pushPlayStatsScreen(componentId: string) {
  const theme = themeState.theme
  return Navigation.push(componentId, {
    component: {
      name: PLAY_STATS_SCREEN,
      options: {
        topBar: {
          visible: false,
          height: 0,
        },
        statusBar: {
          drawBehind: true,
          visible: !settingState.setting['common.hideStatusBar'],
          style: getStatusBarStyle(theme.isDark),
          backgroundColor: 'transparent',
        },
        layout: {
          componentBackgroundColor: theme['c-page-base'],
          fitSystemWindows: false,
        },
        animations: slideFromRight(),
      },
    },
  })
}

export function pushSimilarSongsScreen(
  componentId: string,
  similarSongs: LX.Music.MusicInfoOnline[]
) {
  const theme = themeState.theme
  return Navigation.push(componentId, {
    component: {
      name: SIMILAR_SONGS_SCREEN,
      passProps: {
        similarSongs,
      },
      options: {
        topBar: {
          visible: false,
          height: 0,
        },
        statusBar: {
          drawBehind: true,
          visible: !settingState.setting['common.hideStatusBar'],
          style: getStatusBarStyle(theme.isDark),
          backgroundColor: 'transparent',
        },
        layout: {
          componentBackgroundColor: theme['c-page-base'],
          fitSystemWindows: false,
        },
        animations: slideFromRight(),
      },
    },
  })
}

export function pushThemeEditorScreen(componentId: string, themeId?: string) {
  const theme = themeState.theme
  return Navigation.push(componentId, {
    component: {
      name: THEME_EDITOR_SCREEN,
      passProps: {
        themeId: themeId || '',
      },
      options: {
        topBar: {
          visible: false,
          height: 0,
        },
        statusBar: {
          drawBehind: true,
          visible: !settingState.setting['common.hideStatusBar'],
          style: getStatusBarStyle(theme.isDark),
          backgroundColor: 'transparent',
        },
        layout: {
          componentBackgroundColor: theme['c-page-base'],
          fitSystemWindows: false,
        },
        popGesture: false,
        animations: slideFromRight(),
      },
    },
  })
}
