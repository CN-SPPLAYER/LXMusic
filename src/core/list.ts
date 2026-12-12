import { LIST_IDS } from '@/config/constant'
import listAction from '@/store/list/action'
import listState from '@/store/list/state'
import settingState from '@/store/setting/state'
import { fixNewMusicInfoQuality } from '@/utils'
import { saveListPrevSelectId } from '@/utils/data'
import { playList } from '@/core/player/player'
import { clearPlayedList } from '@/core/player/playedList'

export const playOnlineList = async (
  listId: string,
  list: LX.Music.MusicInfoOnline[],
  index: number,
  isSkipPlay: boolean = false
) => {
  const targetMusic = list[index]
  if (targetMusic) {
    console.log('[PLAYER][play_song]', {
      listId,
      index,
      musicId: targetMusic.id,
      musicName: targetMusic.name,
      musicSource: targetMusic.source,
      metaSongId: targetMusic.meta?.songId,
    })
  }

  await overwriteListMusics(LIST_IDS.TEMP, [...list])
  await setTempList(listId, list)
  clearPlayedList()
  setActiveList(LIST_IDS.TEMP)
  if (!isSkipPlay) void playList(LIST_IDS.TEMP, index)
}

export const overwriteListFull = async (data: LX.List.ListActionDataOverwrite) => {
  await global.list_event.list_data_overwrite(data)
}

export const createUserList = async (position: number, listInfos: LX.List.UserListInfo[]) => {
  await global.list_event.list_create(position, listInfos)
}

export const removeUserList = async (ids: string[]) => {
  await global.list_event.list_remove(ids)
}

export const updateUserList = async (listInfos: LX.List.UserListInfo[]) => {
  await global.list_event.list_update(listInfos)
}

export const updateUserListPosition = async (position: number, ids: string[]) => {
  await global.list_event.list_update_position(position, ids)
}

export const addListMusics = async (
  id: string,
  musicInfos: LX.Music.MusicInfo[],
  addMusicLocationType: LX.AddMusicLocationType
) => {
  await global.list_event.list_music_add(id, musicInfos, addMusicLocationType)
}

export const moveListMusics = async (
  fromId: string,
  toId: string,
  musicInfos: LX.Music.MusicInfo[],
  addMusicLocationType: LX.AddMusicLocationType
) => {
  await global.list_event.list_music_move(fromId, toId, musicInfos, addMusicLocationType)
}

export const removeListMusics = async (listId: string, ids: string[]) => {
  await global.list_event.list_music_remove(listId, ids)
}

export const updateListMusics = async (
  infos: Array<{ id: string; musicInfo: LX.Music.MusicInfo }>
) => {
  await global.list_event.list_music_update(infos)
}

export const updateListMusicPosition = async (listId: string, position: number, ids: string[]) => {
  await global.list_event.list_music_update_position(listId, position, ids)
}

export const overwriteListMusics = async (listId: string, musicInfos: LX.Music.MusicInfo[]) => {
  await global.list_event.list_music_overwrite(listId, musicInfos)
}

export const clearListMusics = async (ids: string[]) => {
  await global.list_event.list_music_clear(ids)
}

export const overwriteList = async (
  listInfoFull:
    | LX.List.MyDefaultListInfoFull
    | LX.List.MyLoveListInfoFull
    | LX.List.UserListInfoFull
) => {
  let userListInfo
  switch (listInfoFull.id) {
    case LIST_IDS.DEFAULT:
    case LIST_IDS.LOVE:
      break

    default:
      userListInfo = listInfoFull as LX.List.UserListInfo
      await updateUserList([
        {
          name: userListInfo.name,
          id: userListInfo.id,
          source: userListInfo.source,
          sourceListId: userListInfo.sourceListId,
          locationUpdateTime: userListInfo.locationUpdateTime,
          origin: userListInfo.origin,
        },
      ])
      break
  }
  await overwriteListMusics(
    listInfoFull.id,
    listInfoFull.list.map((m) => fixNewMusicInfoQuality(m))
  )
}
export const createList = async ({
  name,
  id = `userlist_${Date.now()}`,
  list = [],
  source,
  sourceListId,
  origin,
  position = -1,
}: {
  name?: string
  id?: string
  list?: LX.Music.MusicInfo[]
  source?: LX.OnlineSource
  sourceListId?: string
  origin?: LX.List.UserListInfo['origin']
  position?: number
}) => {
  await createUserList(position < 0 ? listState.userList.length : position, [
    {
      id,
      name: name ?? 'list',
      source,
      sourceListId,
      origin: origin ?? (source && sourceListId ? 'collected' : 'created'),
      locationUpdateTime: position < 0 ? null : Date.now(),
    },
  ])
  if (list) await addListMusics(id, list, settingState.setting['list.addMusicLocationType'])
}

export const setActiveList = (id: string) => {
  saveListPrevSelectId(id)
  if (listState.activeListId == id) return
  listAction.setActiveList(id)
}

export const setUserList = (lists: LX.List.UserListInfo[]) => {
  listAction.setUserLists(lists)
}

export const setTempList = async (id: string, list: LX.Music.MusicInfoOnline[]) => {
  await overwriteListMusics(LIST_IDS.TEMP, list)
  listAction.setTempListMeta({ id })
}

export const setFetchingListStatus = (id: string, status: boolean) => {
  listAction.setFetchingListStatus(id, status)
}

export { getUserLists, getListMusics } from '@/utils/listManage'
