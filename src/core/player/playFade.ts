import BackgroundTimer from 'react-native-background-timer'
import settingState from '@/store/setting/state'
import { setVolume } from '@/plugins/player'

const TICK_MS = 40
const FADE_OUT_MS = 220
const FADE_IN_MS = 220
const FADE_OUT_POWER = 1.5
const FADE_IN_POWER = 0.75

let timer: number | null = null
let safetyTimer: number | null = null
let pendingResolve: ((completed: boolean) => void) | null = null
let token = 0
let currentVolume = -1
let pausedAtZero = false

const clearSafetyTimer = () => {
  if (safetyTimer != null) {
    BackgroundTimer.clearTimeout(safetyTimer)
    safetyTimer = null
  }
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const readVolume = () => {
  const value = Number(settingState.setting['player.volume'])
  return clamp(Number.isFinite(value) ? value : 1, 0, 1)
}

const isEnabled = () => settingState.setting['player.isEnablePlayFade'] === true

const applyVolume = (value: number) => {
  currentVolume = value
  void setVolume(value)
}

const cancelRamp = () => {
  token++
  if (timer != null) {
    BackgroundTimer.clearInterval(timer)
    timer = null
  }
  clearSafetyTimer()
  const resolve = pendingResolve
  pendingResolve = null
  if (resolve) resolve(false)
}

const hasAdjustedVolume = () => {
  if (pausedAtZero) return true
  if (currentVolume < 0) return false
  return Math.abs(currentVolume - readVolume()) > 0.001
}

const rampTo = (target: number, duration: number, power: number): Promise<boolean> => {
  cancelRamp()
  const runToken = token
  const from = currentVolume >= 0 ? currentVolume : readVolume()
  const startAt = Date.now()
  return new Promise<boolean>((resolve) => {
    pendingResolve = resolve
    const tick = () => {
      if (runToken !== token) return
      const progress = clamp((Date.now() - startAt) / Math.max(1, duration), 0, 1)
      const shaped = Math.pow(progress, power)
      applyVolume(clamp(from + (target - from) * shaped, 0, 1))
      if (progress < 1) return
      pendingResolve = null
      if (timer != null) {
        BackgroundTimer.clearInterval(timer)
        timer = null
      }
      resolve(true)
    }
    timer = BackgroundTimer.setInterval(tick, TICK_MS)
    tick()
  })
}

export const fadeOutForPause = async (): Promise<boolean> => {
  if (!isEnabled()) return true
  pausedAtZero = false
  const completed = await rampTo(0, FADE_OUT_MS, FADE_OUT_POWER)
  if (completed) pausedAtZero = true
  return completed
}

export const preparePlayFade = () => {
  cancelRamp()
  if (!isEnabled()) {
    if (pausedAtZero || currentVolume <= 0.001) applyVolume(readVolume())
    pausedAtZero = false
    return
  }
  applyVolume(0)
  pausedAtZero = false
  safetyTimer = BackgroundTimer.setTimeout(() => {
    safetyTimer = null
    if (currentVolume <= 0.001) {
      pausedAtZero = false
      applyVolume(readVolume())
    }
  }, 1200)
}

export const startPlayFade = () => {
  clearSafetyTimer()
  if (!isEnabled()) return
  void rampTo(readVolume(), FADE_IN_MS, FADE_IN_POWER)
}

export const cancelPlayFade = (restore = true) => {
  const adjusted = hasAdjustedVolume()
  cancelRamp()
  if (restore && adjusted) applyVolume(readVolume())
  pausedAtZero = false
}
