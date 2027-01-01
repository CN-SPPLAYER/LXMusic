import playerState from '@/store/player/state'
import { getPicPath } from '@/core/music'
import { setMusicInfo } from './playInfo'
import { log as coverLog } from '@/utils/log'

export const applyCover = (selection: typeof playerState.playMusicInfo) => {
  const { musicInfo, listId } = selection
  if (!musicInfo) return
  return getPicPath({ musicInfo, listId }).then(url => {
    if (selection !== playerState.playMusicInfo || !url || url === playerState.musicInfo.pic || url === playerState.loadErrorPicUrl) return
    setMusicInfo({ pic: url })
    global.app_event.picUpdated()
  }).catch(() => {
    if (selection === playerState.playMusicInfo) coverLog.warn('PLAYER cover_load_failed')
  })
}
