import TrackPlayer, { State } from 'react-native-track-player'
import { updateWidget } from '@/utils/nativeModules/musicWidget'
import BackgroundTimer from 'react-native-background-timer'
import { defaultUrl } from '@/config'
import { btoa } from 'react-native-quick-base64'
import settingState from '@/store/setting/state'
import { webDAVLog } from '@/core/webdavMusic/logger'
import { getPosition, getDuration } from './utils'

const list: LX.Player.Track[] = []

const defaultUserAgent =
  'Mozilla/5.0 (Linux; Android 10; Pixel 3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.79 Mobile Safari/537.36'
const wyStreamHeaders = {
  Referer: 'https://music.163.com/',
  Origin: 'https://music.163.com',
}
const httpRxp = /^(https?:\/\/.+|\/.+)/
const wyMediaUrlRxp = /^https?:\/\/(?:[^/]+\.)?music\.126\.net\//

const nonFileSchemeRxp = /^[a-z][a-z0-9+.-]*:\/\//i

const toLocalFileUri = (path: string): string => {
  if (nonFileSchemeRxp.test(path) && !/^file:\/\//i.test(path)) return path
  const raw = path.startsWith('file://') ? path.slice('file://'.length) : path
  const encoded = raw
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
  return `file://${encoded}`
}

export const state = {
  isPlaying: false,
  prevDuration: -1,
}

const widgetSyncInfo: {
  title: string
  artist: string
  album: string
  artwork: string | undefined
  isPlaying: boolean
} = {
  title: '落雪音乐',
  artist: '未在播放',
  album: '',
  artwork: undefined,
  isPlaying: false,
}
let widgetSyncTimer: ReturnType<typeof BackgroundTimer.setInterval> | null = null

const syncWidgetNow = async () => {
  const [position, duration] = await Promise.all([
    getPosition().catch(() => 0),
    getDuration().catch(() => 0),
  ])
  void updateWidget(
    widgetSyncInfo.title,
    widgetSyncInfo.artist,
    widgetSyncInfo.album,
    widgetSyncInfo.isPlaying,
    widgetSyncInfo.artwork,
    position,
    duration
  ).catch(() => {})
}

const formatMusicInfo = (musicInfo: LX.Player.PlayMusic) => {
  return 'progress' in musicInfo
    ? {
        id: musicInfo.id,
        pic: musicInfo.metadata.musicInfo.meta.picUrl,
        name: musicInfo.metadata.musicInfo.name,
        singer: musicInfo.metadata.musicInfo.singer,
        album: musicInfo.metadata.musicInfo.meta.albumName,
      }
    : {
        id: musicInfo.id,
        pic: musicInfo.meta.picUrl,
        name: musicInfo.name,
        singer: musicInfo.singer,
        album: musicInfo.meta.albumName,
      }
}

const getTrackSource = (musicInfo: LX.Player.PlayMusic) => {
  return 'progress' in musicInfo ? musicInfo.metadata.musicInfo.source : musicInfo.source
}

const biliMediaUrlRxp = /^https?:\/\/(?:[^/]+\.)?bilivideo\.com\//

const getTrackHeaders = (musicInfo: LX.Player.PlayMusic, url?: string) => {
  if (!url || !/^https?:\/\//.test(url)) return undefined

  const rawMusicInfo = 'progress' in musicInfo ? musicInfo.metadata.musicInfo : musicInfo
  const isWebDAV = 'webdav' in rawMusicInfo.meta && rawMusicInfo.meta.webdav === true
  if (isWebDAV) {
    const username = settingState.setting['sync.webdav.username']
    const password = settingState.setting['sync.webdav.password']
    webDAVLog?.info('getTrackHeaders: WebDAV auth', {
      hasUsername: !!username,
      hasPassword: !!password,
    })
    if (username && password) {
      return {
        Authorization: 'Basic ' + btoa(`${username}:${password}`),
      }
    }
  }

  if (wyMediaUrlRxp.test(url)) return undefined
  const source = getTrackSource(musicInfo)
  if (source === 'wy') return wyStreamHeaders
  if (source === 'bilibili') {
    const id = 'progress' in musicInfo ? musicInfo.metadata.musicInfo.id : musicInfo.id
    const bvidMatch = id?.match(/BV[a-zA-Z0-9]+/)
    const bvid = bvidMatch ? bvidMatch[0] : ''
    const headers = {
      Referer: `https://www.bilibili.com/video/${bvid}`,
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/89.0.4389.90 Safari/537.36 Edg/89.0.774.63',
    }
    return headers
  }
  return undefined
}

const getTrackUserAgent = (musicInfo: LX.Player.PlayMusic, url?: string) => {
  if (!url || !/^https?:\/\//.test(url)) return undefined
  if (getTrackSource(musicInfo) === 'wy' && wyMediaUrlRxp.test(url)) return ''
  return defaultUserAgent
}

const buildTrackExtra = (musicInfo: LX.Player.PlayMusic, url?: string) => {
  const headers = getTrackHeaders(musicInfo, url)
  const source = getTrackSource(musicInfo)
  const result: any = {}

  if (source === 'bilibili') {
    if (headers) {
      result.headers = headers
    }
    result.userAgent =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/89.0.4389.90 Safari/537.36 Edg/89.0.774.63'
  } else {
    if (headers) {
      result.headers = headers
    } else {
      const userAgent = getTrackUserAgent(musicInfo, url)
      if (userAgent != null) {
        result.userAgent = userAgent
      }
    }
  }

  webDAVLog?.info('buildTrackExtra', {
    source,
    urlPrefix: url?.substring(0, 80),
    hasHeaders: !!result.headers,
    hasUserAgent: !!result.userAgent,
  })

  return result
}

const buildTracks = (
  musicInfo: LX.Player.PlayMusic,
  url?: LX.Player.Track['url'],
  duration?: LX.Player.Track['duration']
): LX.Player.Track[] => {
  const mInfo = formatMusicInfo(musicInfo)
  const track = [] as LX.Player.Track[]
  const album = mInfo.album || undefined
  const artwork = mInfo.pic && httpRxp.test(mInfo.pic) ? mInfo.pic : undefined
  const extra = typeof url === 'string' ? buildTrackExtra(musicInfo, url) : {}
  if (url) {
    const trackUrl = toLocalFileUri(url)
    console.log(
      `[PLAYER][track] build id=${mInfo.id} source=${getTrackSource(musicInfo)} raw=${url} final=${trackUrl}`
    )
    const trackItem = {
      id: `${mInfo.id}__//${Math.random()}__//${trackUrl}`,
      url: trackUrl,
      title: mInfo.name || 'Unknow',
      artist: mInfo.singer || 'Unknow',
      album,
      artwork,
      ...extra,
      musicId: mInfo.id,
      duration,
    }
    track.push(trackItem)
  }
  track.push({
    id: `${mInfo.id}__//${Math.random()}__//default`,
    url: defaultUrl,
    title: mInfo.name || 'Unknow',
    artist: mInfo.singer || 'Unknow',
    album,
    artwork,
    musicId: mInfo.id,
    duration: 0,
  })
  return track
}

const isTempTrack = (trackId: string) => /\/\/default$/.test(trackId)

export const getCurrentTrackId = async () => {
  const currentTrackIndex = await TrackPlayer.getCurrentTrack()
  return list[currentTrackIndex]?.id
}
export const getCurrentTrack = async () => {
  const currentTrackIndex = await TrackPlayer.getCurrentTrack()
  return list[currentTrackIndex]
}

export const updateMetaData = async (
  musicInfo: LX.Player.MusicInfo,
  isPlay: boolean,
  lyric?: string,
  force = false
) => {
  if (!force && isPlay == state.isPlaying) {
    const duration = await TrackPlayer.getDuration()
    if (state.prevDuration != duration) {
      state.prevDuration = duration
      const trackInfo = await getCurrentTrack()
      if (trackInfo && musicInfo) {
        delayUpdateMusicInfo(musicInfo, lyric)
      }
    }
  } else {
    const [duration, trackInfo] = await Promise.all([TrackPlayer.getDuration(), getCurrentTrack()])
    state.prevDuration = duration
    if (trackInfo && musicInfo) {
      delayUpdateMusicInfo(musicInfo, lyric)
    }
  }
}

export const initTrackInfo = async (musicInfo: LX.Player.PlayMusic, mInfo: LX.Player.MusicInfo) => {
  const tracks = buildTracks(musicInfo)
  await TrackPlayer.add(tracks).then(() => list.push(...tracks))
  const queue = (await TrackPlayer.getQueue()) as LX.Player.Track[]
  await TrackPlayer.skip(queue.findIndex((t) => t.id == tracks[0].id))
  delayUpdateMusicInfo(mInfo)
}

interface PreloadedTrack {
  musicId: string
  trackId: string
}

let preloadedTrack: PreloadedTrack | null = null

export const preloadTrackToQueue = async (musicInfo: LX.Player.PlayMusic, url: string) => {
  if (!url || preloadedTrack?.musicId === musicInfo.id) return
  const tracks = buildTracks(musicInfo, url)
  const track = tracks[0]
  if (!track) return
  await TrackPlayer.add(tracks)
  list.push(...tracks)
  preloadedTrack = { musicId: musicInfo.id, trackId: track.id as string }
}

const takePreloadedTrack = (musicId: string) => {
  if (preloadedTrack?.musicId !== musicId) return null
  const entry = preloadedTrack
  preloadedTrack = null
  return entry
}

export const clearPreloadedTrack = () => {
  preloadedTrack = null
}

const handlePlayMusic = async (musicInfo: LX.Player.PlayMusic, url: string, time: number) => {
  const preloaded = takePreloadedTrack(musicInfo.id)
  let queue = (await TrackPlayer.getQueue()) as LX.Player.Track[]
  let trackId = preloaded?.trackId ?? ''
  let index = trackId ? queue.findIndex((t) => t.id == trackId) : -1
  if (index < 0) {
    const tracks = buildTracks(musicInfo, url)
    const track = tracks[0]
    if (!track) return
    await TrackPlayer.add(tracks).then(() => list.push(...tracks))
    trackId = track.id as string
    queue = (await TrackPlayer.getQueue()) as LX.Player.Track[]
    index = queue.findIndex((t) => t.id == trackId)
  }
  if (index < 0) return
  const currentTrackIndex = await TrackPlayer.getCurrentTrack()
  await TrackPlayer.skip(index)

  if (currentTrackIndex == null) {
    if (!isTempTrack(trackId)) {
      if (time) await TrackPlayer.seekTo(time)
      if (global.lx.restorePlayInfo) {
        await TrackPlayer.pause()
        global.lx.restorePlayInfo = null
      } else {
        await TrackPlayer.play()
      }
    }
  } else {
    await TrackPlayer.pause()
    if (!isTempTrack(trackId)) {
      await TrackPlayer.seekTo(time)
      await TrackPlayer.play()
    }
  }

  if (queue.length > 2) {
    void TrackPlayer.remove(
      Array(queue.length - 2)
        .fill(null)
        .map((_, i) => i)
    ).then(() => {
      list.splice(0, list.length - 2)
    })
  }
}
let playPromise = Promise.resolve()
let actionId = Math.random()
export const playMusic = (musicInfo: LX.Player.PlayMusic, url: string, time: number) => {
  const id = (actionId = Math.random())
  void playPromise.finally(() => {
    if (id != actionId) return
    playPromise = handlePlayMusic(musicInfo, url, time)
  })
}

let prevArtwork: string | undefined
const updateMetaInfo = async (mInfo: LX.Player.MusicInfo, lyric?: string) => {
  state.isPlaying = (await TrackPlayer.getState()) == State.Playing
  let artwork = mInfo.pic ?? prevArtwork
  if (mInfo.pic) prevArtwork = mInfo.pic
  let mainTitle: string
  let artistText: string
  if (!state.isPlaying || lyric == null) {
    mainTitle = mInfo.name ?? 'Unknow'
    artistText = mInfo.singer ?? 'Unknow'
  } else {
    mainTitle = lyric
    artistText = `${mInfo.name}${mInfo.singer ? ` - ${mInfo.singer}` : ''}`
  }
  await TrackPlayer.updateNowPlayingMetadata(
    {
      title: mainTitle,
      artist: artistText,
      album: undefined,
      artwork,
      duration: state.prevDuration || 0,
    },
    state.isPlaying
  )

  const realSongName = mInfo.name ?? 'Unknow'
  const realSinger = mInfo.singer ?? ''
  const realAlbum = mInfo.album ?? ''
  void TrackPlayer.updateNowPlayingTitles(
    (state.prevDuration || 0) * 1000,
    realSongName,
    realSinger,
    realAlbum
  )

  const widgetTitle = mInfo.name ?? '落雪音乐'
  const widgetArtist = mInfo.singer ?? '未在播放'
  const widgetAlbum = mInfo.album ?? ''
  widgetSyncInfo.title = widgetTitle
  widgetSyncInfo.artist = widgetArtist
  widgetSyncInfo.album = widgetAlbum
  widgetSyncInfo.artwork = artwork
  widgetSyncInfo.isPlaying = state.isPlaying

  if (widgetSyncTimer != null) {
    BackgroundTimer.clearInterval(widgetSyncTimer)
    widgetSyncTimer = null
  }
  void syncWidgetNow()
  if (state.isPlaying) {
    widgetSyncTimer = BackgroundTimer.setInterval(() => {
      void syncWidgetNow()
    }, 1000)
  }
}

const debounceUpdateMetaInfoTools = {
  updateMetaPromise: Promise.resolve(),
  musicInfo: null as LX.Player.MusicInfo | null,
  debounce(fn: (musicInfo: LX.Player.MusicInfo, lyric?: string) => void | Promise<void>) {
    let isDelayRun = false
    let timer: number | null = null
    let _musicInfo: LX.Player.MusicInfo | null = null
    let _lyric: string | undefined
    return (musicInfo: LX.Player.MusicInfo, lyric?: string) => {
      if (timer) {
        BackgroundTimer.clearTimeout(timer)
        timer = null
      }
      if (isDelayRun) {
        _musicInfo = musicInfo
        _lyric = lyric
        timer = BackgroundTimer.setTimeout(() => {
          timer = null
          let musicInfo = _musicInfo
          let lyric = _lyric
          _musicInfo = null
          _lyric = undefined
          if (!musicInfo) return
          void fn(musicInfo, lyric)
        }, 500)
      } else {
        isDelayRun = true
        void fn(musicInfo, lyric)
        BackgroundTimer.setTimeout(() => {
          isDelayRun = false
        }, 500)
      }
    }
  },
  init() {
    return this.debounce(async (musicInfo: LX.Player.MusicInfo, lyric?: string) => {
      this.musicInfo = musicInfo
      return this.updateMetaPromise.then(() => {
        if (this.musicInfo?.id === musicInfo.id) {
          this.updateMetaPromise = updateMetaInfo(musicInfo, lyric)
        }
      })
    })
  },
}

export const delayUpdateMusicInfo = debounceUpdateMetaInfoTools.init()
