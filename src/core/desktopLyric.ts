import {
  hideDesktopLyricView,
  showDesktopLyricView,
  setSendLyricTextEvent,
  setLyric,
  play,
  syncTime,
  setTypeface,
  pause,
  setPlaybackRate,
  toggleTranslation,
  toggleRoma,
  toggleLock,
  setColor,
  setAlpha,
  setTextSize,
  setShowToggleAnima,
  setSingleLine,
  setPosition,
  setMaxLineNum,
  setWidth,
  setLyricTextPosition,
  setWordByWord,
  setWordColor,
  checkOverlayPermission,
  openOverlayPermissionActivity,
  onPositionChange,
  onLockChange,
} from '@/utils/nativeModules/lyricDesktop'
import settingState from '@/store/setting/state'
import playerState from '@/store/player/state'
import { tranditionalize } from '@/utils/simplify-chinese-main'
import { getPosition } from '@/plugins/player'
import { updateSetting } from '@/core/common.ts'
export { onLyricLinePlay } from '@/utils/nativeModules/lyricDesktop'

const isPositionPercent = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100

const DEFAULT_POSITION_Y = 15

const FALLBACK_TEXT_COLOR = 'rgba(7, 197, 86, 1)'
const FALLBACK_SHADOW_COLOR = 'rgba(0, 0, 0, 0.6)'
const FALLBACK_WORD_UNPLAY_COLOR = 'rgba(255, 255, 255, 1)'
const MIN_TEXT_ALPHA = 0.1

const HEX_COLOR_RE = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const FUNC_COLOR_RE =
  /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+)\s*)?\)$/i

const isColorString = (value: unknown): value is string => {
  if (typeof value !== 'string') return false
  const color = value.trim()
  return HEX_COLOR_RE.test(color) || FUNC_COLOR_RE.test(color)
}

const readColorAlpha = (color: string): number => {
  const fn = FUNC_COLOR_RE.exec(color)
  if (fn) return fn[4] == null ? 1 : Number(fn[4])
  const hex = color.slice(1)
  if (hex.length === 8) return parseInt(hex.slice(0, 2), 16) / 255
  if (hex.length === 4) return parseInt(hex.slice(0, 1), 16) / 15
  return 1
}

export const normalizeDesktopLyricColor = (value: unknown): string | null => {
  if (!isColorString(value)) return null
  const color = value.trim()
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color)
  if (!hex) return color
  const alpha = (parseInt(hex[4], 16) / 255).toFixed(3)
  return `rgba(${parseInt(hex[1], 16)}, ${parseInt(hex[2], 16)}, ${parseInt(hex[3], 16)}, ${alpha})`
}

const resolveTextColor = (value: unknown): string => {
  const normalized = normalizeDesktopLyricColor(value)
  if (!normalized) {
    console.warn('[desktopLyric] invalid text color, fallback applied:', value)
    return FALLBACK_TEXT_COLOR
  }
  if (readColorAlpha(normalized) >= MIN_TEXT_ALPHA) return normalized
  console.warn('[desktopLyric] text color is near transparent, fallback applied:', normalized)
  return FALLBACK_TEXT_COLOR
}

const resolveShadowColor = (value: unknown): string => {
  if (isColorString(value)) return value.trim()
  console.warn('[desktopLyric] invalid shadow color, fallback applied:', value)
  return FALLBACK_SHADOW_COLOR
}

const resolveWordColor = (value: unknown, fallback: string): string => {
  const normalized = normalizeDesktopLyricColor(value)
  if (!normalized) {
    console.warn('[desktopLyric] invalid word color, fallback applied:', value)
    return fallback
  }
  if (readColorAlpha(normalized) < MIN_TEXT_ALPHA) {
    console.warn('[desktopLyric] word color is near transparent, fallback applied:', normalized)
    return fallback
  }
  return normalized
}

export const resolveWordUnplayColor = (value: unknown): string =>
  resolveWordColor(value, FALLBACK_WORD_UNPLAY_COLOR)

export const resolveWordPlayedColor = (value: unknown): string =>
  resolveTextColor(value)

const applyDesktopLyricFont = async () => {
  const { applyLyricFont } = require('@/core/lyricFont') as typeof import('@/core/lyricFont')
  await applyLyricFont()
}

const resolveDesktopFontPath = (): string => {
  const { resolveLyricFontPath } = require('@/core/lyricFont') as typeof import('@/core/lyricFont')
  return (
    resolveLyricFontPath(settingState.setting['player.lyricFont']) || 'asset://fonts/Chinese.ttf'
  )
}

export const showDesktopLyric = async () => {
  const setting = settingState.setting

  let positionX = setting['desktopLyric.position.x']
  let positionY = setting['desktopLyric.position.y']

  if (!isPositionPercent(positionX)) positionX = (100 - setting['desktopLyric.width']) / 2
  if (!isPositionPercent(positionY)) positionY = DEFAULT_POSITION_Y

  if (
    positionX !== setting['desktopLyric.position.x'] ||
    positionY !== setting['desktopLyric.position.y']
  ) {
    updateSetting({
      'desktopLyric.position.x': positionX,
      'desktopLyric.position.y': positionY,
    })
  }

  await showDesktopLyricView({
    isShowToggleAnima: setting['desktopLyric.showToggleAnima'],
    isSingleLine: setting['desktopLyric.isSingleLine'],
    isLock: setting['desktopLyric.isLock'],
    unplayColor: resolveTextColor(setting['desktopLyric.style.lyricUnplayColor']),
    playedColor: resolveTextColor(setting['desktopLyric.style.lyricPlayedColor']),
    shadowColor: resolveShadowColor(setting['desktopLyric.style.lyricShadowColor']),
    opacity: setting['desktopLyric.style.opacity'],
    textSize: setting['desktopLyric.style.fontSize'],
    width: setting['desktopLyric.width'],
    maxLineNum: setting['desktopLyric.maxLineNum'],
    positionX,
    positionY,
    textPositionX: setting['desktopLyric.textPosition.x'],
    textPositionY: setting['desktopLyric.textPosition.y'],
    isWordByWord: setting['desktopLyric.isWordByWord'],
    wordUnplayColor: resolveWordUnplayColor(setting['desktopLyric.style.wordUnplayColor']),
    wordPlayedColor: resolveWordPlayedColor(setting['desktopLyric.style.lyricPlayedColor']),
    fontPath: resolveDesktopFontPath(),
  })
  let lrc = playerState.musicInfo.lrc ?? ''
  let tlrc = playerState.musicInfo.tlrc ?? ''
  let rlrc = playerState.musicInfo.rlrc ?? ''
  let lxlrc = playerState.musicInfo.lxlrc ?? ''
  if (setting['player.isS2t']) {
    lrc = tranditionalize(lrc)
    tlrc = tranditionalize(tlrc)
    lxlrc = tranditionalize(lxlrc)
  }
  await setLyric(lrc, tlrc, rlrc, lxlrc)
  await applyDesktopLyricFont()
  if (playerState.isPlay && !global.lx.gettingUrlId) {
    void getPosition().then((position) => {
      void play(position * 1000)
    })
  }
}

export const hideDesktopLyric = async () => {
  return hideDesktopLyricView()
}

export const playDesktopLyric = play
export const syncDesktopLyricTime = syncTime
export const setDesktopLyricTypeface = setTypeface
export const pauseDesktopLyric = pause
export const setDesktopLyric = setLyric
export const setDesktopLyricPlaybackRate = setPlaybackRate
export const toggleDesktopLyricTranslation = toggleTranslation
export const toggleDesktopLyricRoma = toggleRoma
export const toggleDesktopLyricLock = toggleLock
export const setDesktopLyricColor = async (
  unplayColor: string | null,
  playedColor: string | null,
  shadowColor: string | null
) => {
  const played = resolveTextColor(
    playedColor ?? settingState.setting['desktopLyric.style.lyricPlayedColor']
  )
  await setColor(
    resolveTextColor(unplayColor ?? settingState.setting['desktopLyric.style.lyricUnplayColor']),
    played,
    resolveShadowColor(shadowColor ?? settingState.setting['desktopLyric.style.lyricShadowColor'])
  )
  await setWordColor(
    resolveWordUnplayColor(settingState.setting['desktopLyric.style.wordUnplayColor']),
    played
  )
}
export const setDesktopLyricWordByWord = async (isWordByWord: boolean) => {
  return setWordByWord(isWordByWord)
}

export const setDesktopLyricWordColor = async (unplayColor: string | null) => {
  const unplay = resolveWordUnplayColor(
    unplayColor ?? settingState.setting['desktopLyric.style.wordUnplayColor']
  )
  const played = resolveWordPlayedColor(settingState.setting['desktopLyric.style.lyricPlayedColor'])
  await setWordColor(unplay, played)
  return { unplayColor: unplay, playedColor: played }
}

export const setDesktopLyricAlpha = setAlpha
export const setDesktopLyricTextSize = setTextSize
export const setShowDesktopLyricToggleAnima = setShowToggleAnima
export const setDesktopLyricSingleLine = setSingleLine
export const setDesktopLyricMaxLineNum = setMaxLineNum
export const setDesktopLyricWidth = setWidth
export const setDesktopLyricTextPosition = async (
  x: LX.AppSetting['desktopLyric.textPosition.x'] | null,
  y: LX.AppSetting['desktopLyric.textPosition.y'] | null
) => {
  return setLyricTextPosition(
    x ?? settingState.setting['desktopLyric.textPosition.x'],
    y ?? settingState.setting['desktopLyric.textPosition.y']
  )
}
export const checkDesktopLyricOverlayPermission = checkOverlayPermission
export const openDesktopLyricOverlayPermissionActivity = openOverlayPermissionActivity
export const onDesktopLyricPositionChange = onPositionChange
export const onDesktopLyricLockChange = onLockChange

export const showRemoteLyric = async (isSend: boolean) => {
  await setSendLyricTextEvent(isSend)
  if (isSend) {
    let lrc = playerState.musicInfo.lrc ?? ''
    let tlrc = playerState.musicInfo.tlrc ?? ''
    let rlrc = playerState.musicInfo.rlrc ?? ''
    let lxlrc = playerState.musicInfo.lxlrc ?? ''
    if (settingState.setting['player.isS2t']) {
      lrc = tranditionalize(lrc)
      tlrc = tranditionalize(tlrc)
      lxlrc = tranditionalize(lxlrc)
    }
    await setLyric(lrc, tlrc, rlrc, lxlrc)
    if (playerState.isPlay && !global.lx.gettingUrlId) {
      void getPosition().then((position) => {
        void play(position * 1000)
      })
    }
  }
}
