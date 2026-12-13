import { NativeModules, NativeEventEmitter } from 'react-native'

const { LyricModule } = NativeModules

const getAlpha = (num: number) => num / 100
const getTextSize = (num: number) => num / 10

export const setSendLyricTextEvent = async (isSend: boolean) => {
  return LyricModule.setSendLyricTextEvent(isSend)
}

export const showDesktopLyricView = async ({
  isShowToggleAnima,
  isSingleLine,
  width,
  maxLineNum,
  isLock,
  unplayColor,
  playedColor,
  shadowColor,
  opacity,
  textSize,
  positionX,
  positionY,
  textPositionX,
  textPositionY,
  isWordByWord,
  wordUnplayColor,
  wordPlayedColor,
  fontPath,
}: {
  isShowToggleAnima: boolean
  isSingleLine: boolean
  width: number
  maxLineNum: number
  isLock: boolean
  unplayColor: string
  playedColor: string
  shadowColor: string
  opacity: number
  textSize: number
  positionX: number
  positionY: number
  textPositionX: LX.AppSetting['desktopLyric.textPosition.x']
  textPositionY: LX.AppSetting['desktopLyric.textPosition.y']
  isWordByWord: boolean
  wordUnplayColor: string
  wordPlayedColor: string
  fontPath: string
}): Promise<void> => {
  const params: Record<string, any> = {
    isSingleLine,
    isShowToggleAnima,
    isLock,
    unplayColor,
    playedColor,
    shadowColor,
    alpha: getAlpha(opacity),
    textSize: getTextSize(textSize),
    lyricViewX: positionX,
    lyricViewY: positionY,
    textX: textPositionX.toUpperCase(),
    textY: textPositionY.toUpperCase(),
    width,
    maxLineNum,
    isWordByWord,
    wordUnplayColor,
    wordPlayedColor,
    fontPath,
  }
  return LyricModule.showDesktopLyric(params)
}

export const hideDesktopLyricView = async (): Promise<void> => {
  return LyricModule.hideDesktopLyric()
}

export const play = async (time: number): Promise<void> => {
  return LyricModule.play(time)
}

export const syncTime = async (time: number): Promise<void> => {
  return LyricModule.syncTime(time)
}

export const setTypeface = async (path: string): Promise<void> => {
  return LyricModule.setTypeface(path || '')
}

export const pause = async (): Promise<void> => {
  return LyricModule.pause()
}

export const setLyric = async (
  lyric: string,
  translation: string,
  romalrc: string,
  wordLyric?: string
): Promise<void> => {
  return LyricModule.setLyric(lyric, translation || '', romalrc || '', wordLyric || '')
}

export const setPlaybackRate = async (rate: number): Promise<void> => {
  return LyricModule.setPlaybackRate(rate)
}

export const toggleTranslation = async (isShowTranslation: boolean): Promise<void> => {
  return LyricModule.toggleTranslation(isShowTranslation)
}

export const toggleRoma = async (isShowRoma: boolean): Promise<void> => {
  return LyricModule.toggleRoma(isShowRoma)
}

export const toggleLock = async (isLock: boolean): Promise<void> => {
  return LyricModule.toggleLock(isLock)
}

export const setColor = async (
  unplayColor: string,
  playedColor: string,
  shadowColor: string
): Promise<void> => {
  return LyricModule.setColor(unplayColor, playedColor, shadowColor)
}

export const setWordByWord = async (isWordByWord: boolean): Promise<void> => {
  return LyricModule.setWordByWord(isWordByWord)
}

export const setWordColor = async (
  wordUnplayColor: string,
  wordPlayedColor: string
): Promise<void> => {
  return LyricModule.setWordColor(wordUnplayColor, wordPlayedColor)
}

export const setAlpha = async (alpha: number): Promise<void> => {
  return LyricModule.setAlpha(getAlpha(alpha))
}

export const setTextSize = async (size: number): Promise<void> => {
  return LyricModule.setTextSize(getTextSize(size))
}

export const setShowToggleAnima = async (isShowToggleAnima: boolean): Promise<void> => {
  return LyricModule.setShowToggleAnima(isShowToggleAnima)
}

export const setSingleLine = async (isSingleLine: boolean): Promise<void> => {
  return LyricModule.setSingleLine(isSingleLine)
}

export const setPosition = async (x: number, y: number): Promise<void> => {
  return LyricModule.setPosition(x, y)
}

export const setMaxLineNum = async (maxLineNum: number): Promise<void> => {
  return LyricModule.setMaxLineNum(maxLineNum)
}

export const setWidth = async (width: number): Promise<void> => {
  return LyricModule.setWidth(width)
}

export const setLyricTextPosition = async (
  textX: LX.AppSetting['desktopLyric.textPosition.x'],
  textY: LX.AppSetting['desktopLyric.textPosition.y']
): Promise<void> => {
  return LyricModule.setLyricTextPosition(textX.toUpperCase(), textY.toUpperCase())
}

export const checkOverlayPermission = async (): Promise<void> => {
  return LyricModule.checkOverlayPermission()
}

export const openOverlayPermissionActivity = async (): Promise<void> => {
  return LyricModule.openOverlayPermissionActivity()
}

export const onPositionChange = (
  handler: (position: { x: number; y: number }) => void
): (() => void) => {
  const eventEmitter = new NativeEventEmitter(LyricModule)
  const eventListener = eventEmitter.addListener('set-position', (event) => {
    handler(event as { x: number; y: number })
  })

  return () => {
    eventListener.remove()
  }
}

export const onLyricLinePlay = (
  handler: (lineInfo: { text: string; extendedLyrics: string[] }) => void
): (() => void) => {
  const eventEmitter = new NativeEventEmitter(LyricModule)
  const eventListener = eventEmitter.addListener('lyric-line-play', (event) => {
    handler(event as { text: string; extendedLyrics: string[] })
  })

  return () => {
    eventListener.remove()
  }
}

export const onLockChange = (handler: (isLock: boolean) => void): (() => void) => {
  const eventEmitter = new NativeEventEmitter(LyricModule)
  const eventListener = eventEmitter.addListener('set-lock', (event) => {
    handler((event as { isLock: boolean }).isLock)
  })

  return () => {
    eventListener.remove()
  }
}
