import Event from './Event'
import { type Source as SonglistSource } from '@/store/songlist/state'
import { type SearchType } from '@/store/search/state'
import DownloadTask = LX.Download.DownloadTask
import type { MvPlaybackRequest } from '@/core/mv'
import { locatePlayingList } from '@/core/listLocator'
import { ensureListLocateOpeners } from '@/core/listLocateRoutes'

class AppEvent extends Event {

  focus() {
    this.emit('focus')
  }

  mylistUpdated(
    lists: Array<LX.List.MyDefaultListInfo | LX.List.MyLoveListInfo | LX.List.UserListInfo>
  ) {
    this.emit('mylistUpdated', lists)
  }

  mylistToggled(id: string) {
    this.emit('listToggled', id)
  }

  musicToggled() {
    this.emit('musicToggled')
  }

  setProgress(progress: number, maxPlayTime?: number) {
    this.emit('setProgress', progress, maxPlayTime)
  }

  setVolume(volume: number) {
    this.emit('setVolume', volume)
  }

  setVolumeIsMute(isMute: boolean) {
    this.emit('setVolumeIsMute', isMute)
  }

  play() {
    this.emit('play')
  }

  pause() {
    this.emit('pause')
  }

  stop() {
    this.emit('stop')
  }

  error() {
    this.emit('error')
  }

  playerPlaying() {
    this.emit('playerPlaying')
  }

  playerPause() {
    this.emit('playerPause')
  }

  playerEnded() {
    this.emit('playerEnded')
  }

  playerError() {
    this.emit('playerError')
  }

  playerLoadstart() {
    this.emit('playerLoadstart')
  }

  playerEmptied() {
    this.emit('playerEmptied')
  }

  playerWaiting() {
    this.emit('playerWaiting')
  }

  picUpdated() {
    this.emit('picUpdated')
  }

  webdavPicUpdated(musicId: string, picUrl: string) {
    this.emit('webdavPicUpdated', musicId, picUrl)
  }

  lyricUpdated() {
    this.emit('lyricUpdated')
  }

  lyricOffsetUpdate() {
    this.emit('lyricOffsetUpdate')
  }

  myListMusicUpdate(ids: string[]) {
    if (!ids.length) return
    this.emit('myListMusicUpdate', ids)
  }

  downloadListUpdate() {
    this.emit('downloadListUpdate')
  }

  musicInfoUpdate(musicInfo: LX.Music.MusicInfo) {
    this.emit('musicInfoUpdate', musicInfo)
  }

  playHistoryUpdated() {
    this.emit('playHistoryUpdated')
  }

  playStatsUpdated() {
    this.emit('playStatsUpdated')
  }

  webdavSyncChanged(
    domain: 'lists' | 'playStats' | 'downloadTasks' | 'settings' | 'themes' | 'images' | 'cookies'
  ) {
    this.emit('webdavSyncChanged', domain)
  }

  changeMenuVisible(visible: boolean) {
    this.emit('changeMenuVisible', visible)
  }

  searchTypeChanged(type: SearchType) {
    this.emit('searchTypeChanged', type)
  }

  searchDeepLink(keyword: string, source: string, type: string) {
    this.emit('searchDeepLink', keyword, source, type)
  }

  openSonglistImport() {
    this.emit('openSonglistImport')
  }

  openMyList(listId: string) {
    this.emit('openMyList', listId)
  }

  async jumpListPosition() {
    ensureListLocateOpeners()
    await locatePlayingList()
  }

  showSonglistTagList(source: SonglistSource, activeId: string) {
    this.emit('showSonglistTagList', source, activeId)
  }

  hideSonglistTagList() {
    this.emit('hideSonglistTagList')
  }

  songlistTagInfoChange(name: string, id: string) {
    this.emit('songlistTagInfoChange', name, id)
  }

  selectSyncMode(mode: LX.Sync.ModeType) {
    this.emit('selectSyncMode', mode)
  }

  showArtistSelector(artists: any[], onSelect: (artist: any) => void) {
    this.emit('showArtistSelector', artists, onSelect)
  }

  triggerSearch(text: string) {
    this.emit('triggerSearch', text)
  }
  triggerContextSearch(
    scope: 'mylist' | 'local' | 'webdav' | 'onedrive' | 'setting',
    text: string
  ) {
    this.emit('triggerContextSearch', scope, text)
  }

  openLocalMusicSearchResult(kind: 'local-folder' | 'local-album' | 'local-artist', value: string) {
    this.emit('openLocalMusicSearchResult', kind, value)
  }

  openSettingGroup(groupId: string) {
    this.emit('openSettingGroup', groupId)
  }

  settingSoloBack() {
    this.emit('settingSoloBack')
  }

  download_list_changed() {
    this.emit('download_list_changed')
  }
  download_task_add(task: DownloadTask) {
    this.emit('download_task_add', task)
  }
  download_progress_update(payload: { id: string; progress: DownloadTask['progress'] }) {
    this.emit('download_progress_update', payload)
  }
  download_status_update(payload: {
    id: string
    status: DownloadTask['status']
    errorMsg?: string
  }) {
    this.emit('download_status_update', payload)
  }
  download_metadata_update(payload: {
    id: string
    metadataStatus: DownloadTask['metadataStatus']
  }) {
    this.emit('download_metadata_update', payload)
  }
  download_quality_update(payload: { id: string; quality: string }) {
    this.emit('download_quality_update', payload)
  }
  showVideoPlayer(request: string | MvPlaybackRequest) {
    this.emit('showVideoPlayer', request)
  }
  playlist_updated(data: { source: string; listId: string }) {
    this.emit('playlist_updated', data)
  }

  showPlaylist() {
    this.emit('showPlaylist')
  }

  switchToLyricPage() {
    this.emit('switchToLyricPage')
  }
}

type EventMethods = Omit<EventType, keyof Event>

declare class EventType extends AppEvent {
  on<K extends keyof EventMethods>(event: K, listener: EventMethods[K]): any
  off<K extends keyof EventMethods>(event: K, listener: EventMethods[K]): any
}

type AppEventTypes = Omit<EventType, keyof Omit<Event, 'on' | 'off'>>
export const createAppEventHub = (): AppEventTypes => {
  return new AppEvent()
}
