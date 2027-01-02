import { updateListMusics } from '@/core/list'
import { setMaxplayTime, setNowPlayTime } from '@/core/player/progress'
import { setCurrentTime, getDuration, getPosition } from '@/plugins/player'
import { formatPlayTime2 } from '@/utils/common'
import { savePlayInfo } from '@/utils/data'
import { throttleBackgroundTimer } from '@/utils/tools'
import BackgroundTimer from 'react-native-background-timer'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { onScreenStateChange } from '@/utils/nativeModules/utils'
import { AppState } from 'react-native'
import { updateScrobblePlayTime, updateScrobbleTotalTime } from '@/core/player/scrobble'
import { LIST_IDS } from '@/config/constant.ts'
import listState from '@/store/list/state'
import {
  forceResyncLyricClock,
  pauseLyricClock,
  resetLyricClock,
  syncLyricClock,
  stopLyricClock,
} from '@/core/player/lyricClock'
import { addPlayHistory } from '@/core/player/playHistory'
import { handleSongTransitionProgress } from '@/core/player/songTransition'
import { syncPlayTime } from '@/core/lyric'

const HISTORY_MIN_PLAY_TIME = 5
const SEEK_TIMEOUT_MS = 800
const MAX_SAMPLE_AGE_MS = 500

let historySnapshot: {
  musicInfo: LX.Music.MusicInfo
  listId: string | null
  playTime: number
  maxTime: number
} | null = null

const snapshotPlayHistory = (position: number) => {
  const raw = playerState.playMusicInfo.musicInfo
  if (!raw) return
  const musicInfo = 'progress' in raw ? raw.metadata.musicInfo : raw
  if ('progress' in musicInfo) return
  const listId = playerState.playMusicInfo.listId
  historySnapshot = {
    musicInfo,
    listId: listId === LIST_IDS.TEMP ? listState.tempListMeta.id : listId,
    playTime: position,
    maxTime: playerState.progress.maxPlayTime,
  }
}

const flushPlayHistory = () => {
  const snapshot = historySnapshot
  historySnapshot = null
  if (!snapshot || snapshot.playTime < HISTORY_MIN_PLAY_TIME) return
  void addPlayHistory({
    musicInfo: snapshot.musicInfo,
    playTime: Math.floor(snapshot.playTime),
    maxTime: Math.floor(snapshot.maxTime || 0),
    listId: snapshot.listId,
  })
}

const currentMusicId = () => {
  const raw = playerState.playMusicInfo.musicInfo
  if (!raw) return null
  return 'progress' in raw ? raw.metadata.musicInfo.id : raw.id
}

const delaySavePlayInfo = throttleBackgroundTimer(() => {
  const listIdToSave = playerState.playMusicInfo.listId
  const playInfoToSave: LX.Player.SavedPlayInfo = {
    time: playerState.progress.nowPlayTime,
    maxTime: playerState.progress.maxPlayTime,
    listId: listIdToSave!,
    index: playerState.playInfo.playIndex,
    sourceListId: playerState.playMusicInfo.sourceListId ?? null,
    musicId: currentMusicId(),
  }

  if (listIdToSave === LIST_IDS.TEMP) {
    playInfoToSave.tempMeta = listState.tempListMeta
  }

  void savePlayInfo(playInfoToSave)
}, 2000)

export default () => {
  let updateTimeout: number | null = null
  let isScreenOn = true
  let seekVersion = 0
  let seekTimer: number | null = null
  let durationRequest = 0
  let requestedSample = 0
  let appliedSample = 0

  const getCurrentTime = (forceResync = false) => {
    if (seekTimer != null) return
    const id = playerState.musicInfo.id
    const version = seekVersion
    const sample = ++requestedSample
    const requestedAt = performance.now()
    void getPosition().catch(() => null).then((rawPosition) => {
      if (sample <= appliedSample || version !== seekVersion || seekTimer != null) return
      if (rawPosition == null || !Number.isFinite(rawPosition) || rawPosition < 0 || id !== playerState.musicInfo.id) return
      if (!forceResync && playerState.isPlay && performance.now() - requestedAt > MAX_SAMPLE_AGE_MS) return
      appliedSample = sample
      const rate = settingState.setting['player.playbackRate'] || 1
      const maxPlayTime = playerState.progress.maxPlayTime
      const position = maxPlayTime > 0 ? Math.min(rawPosition, maxPlayTime) : rawPosition
      setNowPlayTime(position)
      snapshotPlayHistory(position)
      updateScrobblePlayTime(position)

      if (forceResync) {
        forceResyncLyricClock(position * 1000, playerState.isPlay, rate)
      } else {
        syncLyricClock(position * 1000, playerState.isPlay, rate)
      }
      syncPlayTime(position * 1000)

      if (!playerState.isPlay) return
      handleSongTransitionProgress(playerState.progress.maxPlayTime - position)
      if (!playerState.playMusicInfo.isTempPlay && isScreenOn) {
        delaySavePlayInfo()
      }
    })
  }

  const getMaxTime = async () => {
    const request = ++durationRequest
    const track = playerState.playMusicInfo
    const duration = await getDuration().catch(() => null)
    if (request !== durationRequest || track !== playerState.playMusicInfo) return
    if (duration == null || !Number.isFinite(duration) || duration <= 0) return
    setMaxplayTime(duration)
    updateScrobbleTotalTime(duration)

    if (
      playerState.playMusicInfo.musicInfo &&
      'source' in playerState.playMusicInfo.musicInfo &&
      !playerState.playMusicInfo.musicInfo.interval
    ) {
      if (playerState.playMusicInfo.listId) {
        void updateListMusics([
          {
            id: playerState.playMusicInfo.listId,
            musicInfo: {
              ...playerState.playMusicInfo.musicInfo,
              interval: formatPlayTime2(playerState.progress.maxPlayTime),
            },
          },
        ])
      }
    }
  }

  const clearUpdateTimeout = () => {
    appliedSample = requestedSample
    if (updateTimeout == null) return
    BackgroundTimer.clearInterval(updateTimeout)
    updateTimeout = null
  }

  const startUpdateTimeout = () => {
    clearUpdateTimeout()
    if (!isScreenOn || !playerState.isPlay) return
    updateTimeout = BackgroundTimer.setInterval(() => {
      getCurrentTime()
    }, 200 / (settingState.setting['player.playbackRate'] || 1))
    getCurrentTime()
  }

  const cancelSeek = () => {
    seekVersion += 1
    if (seekTimer != null) BackgroundTimer.clearTimeout(seekTimer)
    seekTimer = null
  }

  const setProgress = (time: number, maxTime?: number) => {
    if (!playerState.musicInfo.id || !Number.isFinite(time) || time < 0) return
    const rate = settingState.setting['player.playbackRate'] || 1
    cancelSeek()
    const version = seekVersion
    setNowPlayTime(time)
    updateScrobblePlayTime(time)
    resetLyricClock(time * 1000, playerState.isPlay, rate)
    if (maxTime != null) {
      setMaxplayTime(maxTime)
      updateScrobbleTotalTime(maxTime)
    }
    const finishSeek = (failed: boolean) => {
      if (version !== seekVersion || seekTimer == null) return
      cancelSeek()
      if (playerState.isPlay || (failed && maxTime == null)) getCurrentTime(failed)
    }
    seekTimer = BackgroundTimer.setTimeout(() => finishSeek(false), SEEK_TIMEOUT_MS)
    void setCurrentTime(time).then(() => finishSeek(false), () => finishSeek(true))
  }

  const handlePlay = () => {
    void getMaxTime()
    startUpdateTimeout()
  }

  const handlePause = () => {
    clearUpdateTimeout()
    flushPlayHistory()
    pauseLyricClock()
  }

  const handleStop = () => {
    cancelSeek()
    durationRequest += 1
    clearUpdateTimeout()
    flushPlayHistory()
    setNowPlayTime(0)
    setMaxplayTime(0)
    stopLyricClock(0)
  }

  const handleError = () => {
    cancelSeek()
    durationRequest += 1
    clearUpdateTimeout()
    pauseLyricClock()
  }

  const handleSetPlayInfo = () => {
    cancelSeek()
    durationRequest += 1
    handlePause()
    stopLyricClock(0)
    if (!playerState.playMusicInfo.isTempPlay) {
      const playMusicInfo = playerState.playMusicInfo
      if (!playMusicInfo.listId) return

      const playInfoToSave: LX.Player.SavedPlayInfo = {
        time: playerState.progress.nowPlayTime,
        maxTime: playerState.progress.maxPlayTime,
        listId: playMusicInfo.listId,
        index: playerState.playInfo.playIndex,
        sourceListId: playMusicInfo.sourceListId ?? null,
        musicId: currentMusicId(),
      }

      if (playMusicInfo.listId === LIST_IDS.TEMP) {
        playInfoToSave.tempMeta = listState.tempListMeta
      }

      void savePlayInfo(playInfoToSave)
    }
  }

  const handleConfigUpdated: typeof global.state_event.configUpdated = (keys, settings) => {
    if (keys.includes('player.playbackRate')) startUpdateTimeout()
  }

  const handleScreenStateChanged: Parameters<typeof onScreenStateChange>[0] = (state) => {
    isScreenOn = state == 'ON'
    if (isScreenOn) {
      if (playerState.isPlay) startUpdateTimeout()
    } else clearUpdateTimeout()
  }

  AppState.addEventListener('change', (state) => {
    if (state == 'active') {
      isScreenOn = true
      if (playerState.isPlay) startUpdateTimeout()
    } else if (state == 'background') {
      flushPlayHistory()
    }
  })

  global.app_event.on('play', handlePlay)
  global.app_event.on('pause', handlePause)
  global.app_event.on('stop', handleStop)
  global.app_event.on('error', handleError)
  global.app_event.on('setProgress', setProgress)
  global.app_event.on('musicToggled', handleSetPlayInfo)
  global.state_event.on('configUpdated', handleConfigUpdated)
  onScreenStateChange(handleScreenStateChanged)
}
