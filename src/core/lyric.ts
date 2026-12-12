import {
  play as lrcPlay,
  setLyric as lrcSetLyric,
  pause as lrcPause,
  setPlaybackRate as lrcSetPlaybackRate,
  toggleTranslation as lrcToggleTranslation,
  toggleRoma as lrcToggleRoma,
  init as lrcInit,
  syncTime as lrcSyncTime,
} from '@/plugins/lyric'
import {
  playDesktopLyric,
  syncDesktopLyricTime,
  setDesktopLyric,
  pauseDesktopLyric,
  setDesktopLyricPlaybackRate,
  toggleDesktopLyricTranslation,
  toggleDesktopLyricRoma,
} from '@/core/desktopLyric'
import { getPosition } from '@/plugins/player'
import playerState from '@/store/player/state'

export const init = async () => {
  return lrcInit()
}

const handleSetLyric = async (
  lyric: string,
  translation = '',
  romalrc = '',
  wordLyric?: string
) => {
  lrcSetLyric(lyric, translation, romalrc, wordLyric)
  await setDesktopLyric(lyric, translation, romalrc, wordLyric)
}

export const handlePlay = (time: number) => {
  lrcPlay(time)
  void playDesktopLyric(time)
}

export const syncPlayTime = (time: number) => {
  lrcSyncTime(time)
  void syncDesktopLyricTime(time)
}

export const pause = () => {
  lrcPause()
  void pauseDesktopLyric()
}

export const stop = () => {
  void handleSetLyric('')
}

export const setPlaybackRate = async (playbackRate: number) => {
  lrcSetPlaybackRate(playbackRate)
  await setDesktopLyricPlaybackRate(playbackRate)
  if (playerState.isPlay) {
    setTimeout(() => {
      void getPosition().then((position) => {
        handlePlay(position * 1000)
      })
    })
  }
}

export const toggleTranslation = async (isShowTranslation: boolean) => {
  lrcToggleTranslation(isShowTranslation)
  await toggleDesktopLyricTranslation(isShowTranslation)
  if (playerState.isPlay) play()
}

export const toggleRoma = async (isShowLyricRoma: boolean) => {
  lrcToggleRoma(isShowLyricRoma)
  await toggleDesktopLyricRoma(isShowLyricRoma)
  if (playerState.isPlay) play()
}

export const play = () => {
  void getPosition().then((position) => {
    handlePlay(position * 1000)
    setTimeout(() => {
      if (!playerState.isPlay) return
      void getPosition().then((pos) => {
        handlePlay(pos * 1000)
      })
    }, 500)
  })
}

export const setLyric = async () => {
  if (!playerState.musicInfo.id) return
  if (playerState.musicInfo.lrc) {
    const tlrc = playerState.musicInfo.tlrc ?? ''
    const rlrc = playerState.musicInfo.rlrc ?? ''
    const lxlrc = playerState.musicInfo.lxlrc ?? ''
    await handleSetLyric(playerState.musicInfo.lrc, tlrc, rlrc, lxlrc)
  }

  if (playerState.isPlay) play()
}
