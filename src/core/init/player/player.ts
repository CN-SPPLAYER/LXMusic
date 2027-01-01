import { addPlayedList, clearPlayedList } from '@/core/player/playedList'
import {
  extendRecommendStreamIfNeeded,
  isRecommendStreamNearEnd,
  loadMoreRecommendStream,
} from '@/core/recommendStream'
import { getPlaybackRevision, getPlayIntent, pause, playNext } from '@/core/player/player'
import { handleSongTransitionTrackStart, resetSongTransition } from '@/core/player/songTransition'
import { setStatusText, setIsPlay } from '@/core/player/playStatus'
import { setStop, updateOptions } from '@/plugins/player'
import { delayUpdateMusicInfo } from '@/plugins/player/playList'
import playerState from '@/store/player/state'

export default async (setting: LX.AppSetting) => {
  const setPlayStatus = () => {
    setIsPlay(true)
    if (playerState.statusText === global.i18n.t('player__getting_url')) {
      setStatusText('')
    }
    handleSongTransitionTrackStart()
  }
  const setPauseStatus = () => {
    setIsPlay(false)
    resetSongTransition()
    if (global.lx.isPlayedStop) void pause()
  }

  const handleEnded = () => {
    if (global.lx.isPlayedStop) {
      setStatusText(global.i18n.t('player__end'))
      return
    }
    const revision = getPlaybackRevision()
    const current = () => revision === getPlaybackRevision() && getPlayIntent() && !global.lx.isPlayedStop
    if (!current()) return
    void extendRecommendStreamIfNeeded()
      .catch(() => false)
      .then(async (extended) => {
        if (!current()) return
        if (!extended && isRecommendStreamNearEnd()) await loadMoreRecommendStream().catch(() => 0)
        if (current()) void playNext(true)
      })
  }

  const setStopStatus = () => {
    setIsPlay(false)
    setStatusText('')
    resetSongTransition(true)
    void setStop()
  }

  const updatePic = () => {
    if (playerState.playMusicInfo.musicInfo && playerState.musicInfo.pic) {
      delayUpdateMusicInfo(playerState.musicInfo, playerState.lastLyric)
    }
  }

  const handleConfigUpdated: typeof global.state_event.configUpdated = (keys, settings) => {
    if (keys.includes('player.togglePlayMethod')) {
      const newValue = settings['player.togglePlayMethod']
      if (playerState.playedList.length) clearPlayedList()
      const playMusicInfo = playerState.playMusicInfo
      if (newValue == 'random' && playMusicInfo.musicInfo && !playMusicInfo.isTempPlay)
        addPlayedList({ ...(playMusicInfo as LX.Player.PlayMusicInfo) })
    }
    if (keys.includes('desktopLyric.enable')) {
      void updateOptions(settings['desktopLyric.enable'] as boolean).then(() => {
        if (playerState.playMusicInfo.musicInfo) {
          delayUpdateMusicInfo(playerState.musicInfo, playerState.lastLyric)
        }
      })
    }
    if (keys.includes('player.isEnableSongTransition') && settings['player.isEnableSongTransition'] !== true) {
      resetSongTransition(true)
    }
  }

  global.app_event.on('play', setPlayStatus)
  global.app_event.on('pause', setPauseStatus)
  global.app_event.on('error', setPauseStatus)
  global.app_event.on('stop', setStopStatus)
  global.app_event.on('playerEnded', handleEnded)
  global.app_event.on('picUpdated', updatePic)
  global.state_event.on('configUpdated', handleConfigUpdated)
}
