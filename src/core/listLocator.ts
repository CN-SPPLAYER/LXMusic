import { setNavActiveId } from '@/core/common'
import commonState from '@/store/common/state'
import listState from '@/store/list/state'
import playerState from '@/store/player/state'
import { LIST_IDS, type NAV_ID_Type } from '@/config/constant'
import { toast } from '@/utils/tools'
import {
  describeRegisteredLocators,
  describeSong,
  listKeyOf,
  logLocateFail,
  logLocateInfo,
  setLocatorDescriber,
  unwrapMusicInfo,
} from '@/core/listLocateLog'

export interface ListLocator {
  navId?: NAV_ID_Type | (() => NAV_ID_Type)
  priority?: number
  isActive?: () => boolean

  activate?: (musicInfo: LX.Music.MusicInfo, listId: string) => boolean | void

  scroll: (musicInfo: LX.Music.MusicInfo, listId: string) => boolean | void
  delay?: number
}

export type ListOpener = (
  listId: string,
  musicInfo: LX.Music.MusicInfo
) => boolean | void | Promise<boolean | void>

type KeyMatcher = (listId: string) => boolean

interface LocatorEntry {
  match: KeyMatcher
  locator: ListLocator
  order: number
  label: string
}

interface OpenerEntry {
  match: KeyMatcher
  open: ListOpener
  order: number
  label: string
}

const DEFAULT_DELAY = 200
const REOPEN_DELAY = 600
const MAX_ATTEMPTS = 3
const MAX_DUMP = 60

let orderSeed = 0
const locators: LocatorEntry[] = []
const openers: OpenerEntry[] = []

const toMatcher = (key: string | KeyMatcher): KeyMatcher =>
  typeof key === 'function' ? key : (listId) => listId === key

const toLabel = (key: string | KeyMatcher): string =>
  typeof key === 'function' ? '<matcher>' : key

export const registerListLocator = (key: string | KeyMatcher, locator: ListLocator) => {
  const entry: LocatorEntry = {
    match: toMatcher(key),
    locator,
    order: ++orderSeed,
    label: toLabel(key),
  }
  locators.push(entry)
  return () => {
    const index = locators.indexOf(entry)
    if (index > -1) locators.splice(index, 1)
  }
}

export const registerListOpener = (key: string | KeyMatcher, open: ListOpener) => {
  const entry: OpenerEntry = {
    match: toMatcher(key),
    open,
    order: ++orderSeed,
    label: toLabel(key),
  }
  openers.push(entry)
  return () => {
    const index = openers.indexOf(entry)
    if (index > -1) openers.splice(index, 1)
  }
}

export const ONLINE_PLAYLIST_NAV_IDS: NAV_ID_Type[] = [
  'nav_my_playlist',
  'nav_tx_playlist',
  'nav_kg_playlist',
]

export const isOnlinePlaylistNav = (navId: NAV_ID_Type) => ONLINE_PLAYLIST_NAV_IDS.includes(navId)

export const isUserListKey = (listId: string) =>
  listId === LIST_IDS.DEFAULT ||
  listId === LIST_IDS.LOVE ||
  listId === LIST_IDS.DOWNLOAD ||
  listState.allList.some((item) => item.id === listId)

export const getPlayingMusicInfo = (): LX.Music.MusicInfo | null =>
  unwrapMusicInfo(playerState.playMusicInfo.musicInfo)

export const getPlayingListId = (): string =>
  listKeyOf(playerState.playMusicInfo.sourceListId) || listKeyOf(playerState.playMusicInfo.listId)

const isActiveEntry = (entry: LocatorEntry) =>
  entry.locator.isActive ? entry.locator.isActive() : true

const navIdOf = (locator: ListLocator): NAV_ID_Type | undefined =>
  typeof locator.navId === 'function' ? locator.navId() : locator.navId

const describeEntry = (entry: LocatorEntry) => {
  const nav = navIdOf(entry.locator)
  return `${entry.label}|nav=${nav ?? '-'}|prio=${entry.locator.priority ?? 0}|${
    isActiveEntry(entry) ? 'active' : 'hidden'
  }`
}

const describeMatchingLocators = (listId: string): string => {
  const matched = locators.filter((entry) => entry.match(listId))
  if (!matched.length) return '无'
  return matched.map(describeEntry).join(' ; ')
}

setLocatorDescriber(describeMatchingLocators)

const dumpRegistry = () => {
  if (!locators.length) return '（注册表为空）'
  const rows = locators.slice(-MAX_DUMP).map(describeEntry)
  const more = locators.length > MAX_DUMP ? ` ; …共 ${locators.length} 条` : ''
  return rows.join(' ; ') + more
}

const isBetter = (a: LocatorEntry, b: LocatorEntry) => {
  const aActive = isActiveEntry(a)
  const bActive = isActiveEntry(b)
  if (aActive !== bActive) return aActive
  const aPriority = a.locator.priority ?? 0
  const bPriority = b.locator.priority ?? 0
  if (aPriority !== bPriority) return aPriority > bPriority
  return a.order > b.order
}

const findLocatorEntry = (listId: string): LocatorEntry | null => {
  let found: LocatorEntry | null = null
  for (const entry of locators) {
    if (!entry.match(listId)) continue
    if (!found || isBetter(entry, found)) found = entry
  }
  return found
}

const tryOpenList = async (listId: string, musicInfo: LX.Music.MusicInfo) => {
  const entry = openers.filter((item) => item.match(listId)).pop()
  if (!entry) {
    logLocateInfo(`no_usable_opener (registered=${openers.length}) key=${listId}`)
    return false
  }
  logLocateInfo(`rebuild_list_with_opener key=${listId}`)
  const result = await entry.open(listId, musicInfo)
  logLocateInfo(
    `opener_result ${result === false ? 'false_rejected' : 'true_triggered'} key=${listId}`
  )
  return result !== false
}

const AUDITION_KEY: string = LIST_IDS.DEFAULT

const isUnlocatableKey = (key: string) => key === 'search' || key.startsWith('search__')

const hasAuditionLocator = () => !!findLocatorEntry(AUDITION_KEY)

export const locatePlayingList = async (attempt = 0, forcedKey?: string): Promise<boolean> => {
  const rawListId = playerState.playMusicInfo.listId
  const musicInfo = getPlayingMusicInfo()
  logLocateInfo(
    `── 长按定位开始 当前nav=${getActiveNavId()} listId=${rawListId ?? '<空>'} attempt=${attempt}${
      forcedKey ? ` forcedKey=${forcedKey}` : ''
    } ${describeSong(musicInfo)}`
  )

  if (!musicInfo) {
    logLocateFail('no_playing_song', `listId=${rawListId ?? 'none'}`)
    if (attempt === 0) toast('无法定位当前歌曲所在的列表')
    return false
  }

  const sourceKey = listKeyOf(playerState.playMusicInfo.sourceListId)
  const queueKey = listKeyOf(rawListId)
  let listId = forcedKey ?? (sourceKey || queueKey)
  let entry = listId ? findLocatorEntry(listId) : null
  logLocateInfo(
    `key=${listId || '<空>'} source=${sourceKey || '-'} queue=${queueKey || '-'} 匹配定位器=${
      listId ? describeMatchingLocators(listId) : '无'
    }${entry ? '' : '（无命中，继续看 opener）'}`
  )

  if (!entry && !forcedKey && sourceKey && queueKey && sourceKey !== queueKey) {
    const queueEntry = findLocatorEntry(queueKey)
    if (queueEntry) {
      logLocateInfo(`source_list_unregistered, fallback_to_queue key=${queueKey}`)
      listId = queueKey
      entry = queueEntry
    }
  }

  const fallbackToAudition = (reason: string) => {
    if (forcedKey || listId === AUDITION_KEY) return false
    if (!hasAuditionLocator()) {
      logLocateInfo(
        `fallback_unavailable (no 试听列表 locator) reason=${reason} key=${listId || '<空>'}`
      )
      return false
    }
    logLocateInfo(`fallback_to_audition_list reason=${reason} from=${listId || '<空>'}`, true)
    void locatePlayingList(0, AUDITION_KEY)
    return true
  }

  if (listId && !forcedKey && isUnlocatableKey(listId)) {
    logLocateInfo(`unlocatable_key (search list is not a real playlist) key=${listId}`)
    if (fallbackToAudition('search_list')) return true
  }

  if (!listId) {
    logLocateFail('no_list_key', `source=<空> queue=<空> attempt=${attempt}`)
    if (fallbackToAudition('no_list_key')) return true
    if (attempt === 0) toast('无法定位当前歌曲所在的列表')
    return false
  }

  if (!entry) {
    if (attempt === 0 && (await tryOpenList(listId, musicInfo))) {
      logLocateInfo(`rebuild_requested, retry_locate_in_ms=${REOPEN_DELAY} key=${listId}`)
      setTimeout(() => {
        void locatePlayingList(1)
      }, REOPEN_DELAY)
      return true
    }
    if (attempt > 0 && attempt < MAX_ATTEMPTS) {
      logLocateInfo(`retry attempt=${attempt}: list_not_registered, keep_waiting key=${listId}`)
      setTimeout(() => {
        void locatePlayingList(attempt + 1)
      }, REOPEN_DELAY)
      return true
    }
    logLocateFail(
      attempt === 0 ? '没有 key 对应的定位器，也无法重建列表' : '重试后列表仍未注册',
      `key=${listId} attempt=${attempt} 当前注册表=${dumpRegistry()}`
    )
    if (fallbackToAudition(attempt === 0 ? 'no_locator_no_opener' : 'rebuild_timeout')) return true
    if (attempt === 0) toast('无法定位当前歌曲所在的列表')
    return false
  }

  const { locator } = entry
  const navId = navIdOf(locator)
  logLocateInfo(`use_locator ${describeEntry(entry)}`)

  if (locator.activate) {
    let activated: boolean | void
    try {
      activated = locator.activate(musicInfo, listId)
    } catch (error: any) {
      logLocateFail('activate_threw', `key=${listId} ${error?.message ?? error}`)
      return false
    }
    logLocateInfo(
      `activate 返回 ${
        activated === false
          ? 'false（中止）'
          : activated === true
            ? 'true（已打开列表）'
            : 'undefined'
      } key=${listId}`
    )
    if (activated === false) {
      logLocateFail('activate_returned_false, abort_jump', `key=${listId}`)
      return false
    }
    if (activated === true && attempt < MAX_ATTEMPTS) {
      if (navId && navId !== getActiveNavId()) {
        logLocateInfo(`switch_nav ${getActiveNavId()} -> ${navId} key=${listId}`)
        setNavActiveId(navId)
      }
      logLocateInfo(
        `list_opened, relocate_and_scroll_in_ms=${REOPEN_DELAY} key=${listId} attempt=${attempt + 1}`
      )
      setTimeout(() => {
        void locatePlayingList(attempt + 1, forcedKey)
      }, REOPEN_DELAY)
      return true
    }
  }

  if (navId && navId !== getActiveNavId()) {
    logLocateInfo(`switch_nav ${getActiveNavId()} -> ${navId} key=${listId}`)
    setNavActiveId(navId)
  } else if (navId) {
    logLocateInfo(`nav_already_on_target ${navId}, no_switch key=${listId}`)
  } else {
    logLocateInfo(`locator_has_no_nav (pushed page already on top) key=${listId}`)
  }

  const delay = locator.delay ?? DEFAULT_DELAY
  logLocateInfo(`scroll_in_ms=${delay} key=${listId}`)
  setTimeout(() => {
    const playing = getPlayingMusicInfo() ?? musicInfo
    let result: boolean | void
    try {
      result = locator.scroll(playing, listId)
    } catch (error: any) {
      logLocateFail('scroll_threw', `key=${listId} ${error?.message ?? error}`)
      return
    }
    if (result === false) {
      logLocateFail(
        '列表里没有这首歌或列表尚未加载完（scroll 返回 false）',
        `key=${listId} ${describeSong(playing)}`
      )
      if (fallbackToAudition('scroll_not_found')) return
      return
    }
    if (result === true) {
      logLocateInfo(`locate_succeeded key=${listId} ${describeSong(playing)}`, true)
      return
    }
    logLocateInfo(
      `scroll_dispatched (page did not report hit) key=${listId} ${describeSong(playing)}`,
      true
    )
  }, delay)
  return true
}

export const scrollWhenReady = (
  getList: () => Array<{ id: string }> | null | undefined,
  scrollTo: (info: LX.Music.MusicInfo) => void,
  info: LX.Music.MusicInfo,
  options?: { maxTries?: number; interval?: number }
): boolean | void => {
  const maxTries = options?.maxTries ?? 20
  const interval = options?.interval ?? 300
  const contains = () => !!getList()?.some((item) => item.id === info.id)

  if (contains()) {
    scrollTo(info)
    return true
  }

  let tries = 0
  const tick = () => {
    tries += 1
    if (contains()) {
      scrollTo(info)
      return
    }
    if (tries < maxTries) setTimeout(tick, interval)
  }
  setTimeout(tick, interval)
}

export const getActiveNavId = (): NAV_ID_Type => commonState.navActiveId
