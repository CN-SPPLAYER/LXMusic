import BackgroundTimer from 'react-native-background-timer'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { setVolume } from '@/plugins/player'
import {
  applySavedAudioFx,
  isSupported as isAudioFxSupported,
  setVirtualizerEnabled,
  setVirtualizerStrength,
} from '@/utils/audioFx'

export type SongTransitionMode = 'mix' | 'fade' | 'gapless' | 'stereo'

const TICK_MS = 40
const FADE_OUT_RATIO = 0.92
const FADE_IN_RATIO = 0.8
const FADE_HOLD_MS = 220
const STEREO_STRENGTH = 700
const RECOVER_TIMEOUT_MS = 15000
const WAIT_START_TIMEOUT_MS = 6000
const MIN_DURATION_SEC = 1
const MAX_DURATION_SEC = 12
const DEFAULT_DURATION_SEC = 4

interface TransitionConfig {
  enabled: boolean
  mode: SongTransitionMode
  duration: number
  volume: number
}

let timer: number | null = null
let pendingResolve: (() => void) | null = null
let recoverTimer: number | null = null
let fadeOutMusicId = ''
let awaitingFadeIn = false
let transitionToken = 0

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    BackgroundTimer.setTimeout(resolve, ms)
  })

const readConfig = (): TransitionConfig => {
  const setting = settingState.setting
  const duration = Number(setting['player.songTransitionDuration'])
  const volume = Number(setting['player.volume'])
  return {
    enabled: setting['player.isEnableSongTransition'] === true,
    mode: setting['player.songTransitionMode'] ?? 'mix',
    duration: clamp(Number.isFinite(duration) ? duration : DEFAULT_DURATION_SEC, MIN_DURATION_SEC, MAX_DURATION_SEC),
    volume: clamp(Number.isFinite(volume) ? volume : 1, 0, 1),
  }
}

const stopRamp = () => {
  if (timer != null) {
    BackgroundTimer.clearInterval(timer)
    timer = null
  }
  const resolve = pendingResolve
  pendingResolve = null
  if (resolve) resolve()
}

const clearRecover = () => {
  if (recoverTimer != null) {
    BackgroundTimer.clearTimeout(recoverTimer)
    recoverTimer = null
  }
}

const restoreVolume = (volume: number) => {
  clearRecover()
  stopRamp()
  void setVolume(volume)
}

const rampVolume = (from: number, to: number, durationMs: number, power: number) =>
  new Promise<void>((resolve) => {
    stopRamp()
    pendingResolve = resolve
    const startAt = Date.now()
    const span = Math.max(80, durationMs)
    const tick = () => {
      const progress = clamp((Date.now() - startAt) / span, 0, 1)
      const shaped = Math.pow(progress, power)
      void setVolume(clamp(from + (to - from) * shaped, 0, 1))
      if (progress >= 1) {
        pendingResolve = null
        stopRamp()
      }
    }
    timer = BackgroundTimer.setInterval(tick, TICK_MS)
  })

const applyStereo = (boost: boolean) => {
  if (!isAudioFxSupported()) return
  try {
    if (boost) {
      setVirtualizerEnabled(true)
      setVirtualizerStrength(STEREO_STRENGTH)
    } else {
      void applySavedAudioFx()
    }
  } catch {}
}

const waitForTrackStart = (token: number, prevId: string) =>
  new Promise<void>((resolve) => {
    const startAt = Date.now()
    const check = () => {
      if (token !== transitionToken) return resolve()
      const nextId = playerState.musicInfo.id
      if (nextId && nextId !== prevId && playerState.isPlay) return resolve()
      if (Date.now() - startAt > WAIT_START_TIMEOUT_MS) return resolve()
      BackgroundTimer.setTimeout(check, 120)
    }
    check()
  })

const runTransition = async (remainingSec: number, config: TransitionConfig) => {
  const token = ++transitionToken
  const { mode, duration, volume } = config
  const stereo = mode === 'stereo'
  if (stereo) applyStereo(true)
  const outScale = mode === 'fade' ? 0.7 : FADE_OUT_RATIO
  const outMs = Math.min(remainingSec * 1000 * outScale, duration * 1000)
  await rampVolume(volume, 0, Math.max(400, outMs), 1.5)
  if (token !== transitionToken) return
  if (mode === 'fade') await sleep(FADE_HOLD_MS)
  if (token !== transitionToken) return
  awaitingFadeIn = true
  clearRecover()
  recoverTimer = BackgroundTimer.setTimeout(() => {
    recoverTimer = null
    if (!awaitingFadeIn) return
    awaitingFadeIn = false
    if (stereo) applyStereo(false)
    restoreVolume(readConfig().volume)
  }, RECOVER_TIMEOUT_MS)
  const prevId = playerState.musicInfo.id
  const { playNext } = await import('@/core/player/player')
  void playNext(true)
  await waitForTrackStart(token, prevId)
  if (token !== transitionToken) return
  handleSongTransitionTrackStart()
}

export const handleSongTransitionProgress = (remainingSec: number) => {
  const config = readConfig()
  if (!config.enabled || config.mode === 'gapless') return
  if (!playerState.isPlay) return
  const musicId = playerState.musicInfo.id
  if (!musicId || fadeOutMusicId === musicId) return
  if (!Number.isFinite(remainingSec) || remainingSec <= 0) return
  if (remainingSec > config.duration) return
  const maxTime = playerState.progress.maxPlayTime
  if (maxTime > 0 && playerState.progress.nowPlayTime < Math.min(maxTime * 0.5, 15)) return
  fadeOutMusicId = musicId
  void runTransition(remainingSec, config)
}

export const handleSongTransitionTrackStart = () => {
  if (!awaitingFadeIn) return
  fadeOutMusicId = ''
  awaitingFadeIn = false
  const config = readConfig()
  if (config.mode === 'stereo') applyStereo(false)
  clearRecover()
  void rampVolume(0, config.volume, config.duration * 1000 * FADE_IN_RATIO, 0.75)
}

export const previewSongTransition = () => {
  const config = readConfig()
  if (!config.enabled || config.mode === 'gapless') return
  if (!playerState.isPlay) return
  if (awaitingFadeIn || timer != null) return
  const musicId = playerState.musicInfo.id
  if (!musicId) return
  fadeOutMusicId = musicId
  void runTransition(Math.max(1, config.duration), config)
}

export const resetSongTransition = (force = false) => {
  if (awaitingFadeIn && !force) return
  const config = readConfig()
  const active = awaitingFadeIn || fadeOutMusicId !== '' || timer != null
  transitionToken++
  awaitingFadeIn = false
  fadeOutMusicId = ''
  if (!active) return
  if (config.mode === 'stereo') applyStereo(false)
  restoreVolume(config.volume)
}
