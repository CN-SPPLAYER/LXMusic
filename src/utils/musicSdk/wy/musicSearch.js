import { httpFetch } from '../../request'
import { sizeFormate, formatPlayTime } from '../../index'
import { eapiRequest } from './utils/index'
import settingState from '@/store/setting/state'
import musicDetailApi from './musicDetail'

const NETEASE_SONG_ID_RXP = /(?:https?:\/\/)?(?:y\.)?music\.163\.com\/(?:m\/)?song\?id=(\d+)/i

const safeDecode = (value) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

const extractSongId = (value) => {
  if (!value) return null
  const text = safeDecode(value)
  const match = text.match(NETEASE_SONG_ID_RXP) || value.match(NETEASE_SONG_ID_RXP)
  return match ? match[1] : null
}

const getFirstSerpApiSongId = (result) => {
  const list = Array.isArray(result?.organic_results) ? result.organic_results : []
  for (const item of list) {
    const songId = extractSongId(item.link) || extractSongId(item.redirect_link)
    if (songId) return songId
  }
  return null
}

const uniqueListBySongId = (list) => {
  const ids = new Set()
  return list.filter((item) => {
    const id = String(item.songmid || item.meta?.songId || item.id || '')
    if (!id || ids.has(id)) return false
    ids.add(id)
    return true
  })
}

export default {
  limit: 30,
  total: 0,
  page: 0,
  allPage: 1,

  musicSearch(str, page, limit) {
    const searchRequest = eapiRequest('/api/search/song/list/page', {
      keyword: str,
      needCorrect: '1',
      channel: 'typing',
      offset: limit * (page - 1),
      scene: 'normal',
      total: page == 1,
      limit,
    })
    return searchRequest.promise.then(({ body }) => body)
  },

  legacySearch(str, page, limit) {
    const requestObj = httpFetch('https://music.163.com/api/search/get', {
      method: 'get',
      params: {
        s: str,
        type: 1,
        limit,
        offset: limit * (page - 1),
      },
      headers: {
        Referer: 'https://music.163.com',
      },
    })
    return requestObj.promise.then(({ body }) => {
      if (!body || body.code !== 200) throw new Error(`legacy search code ${body?.code ?? 'none'}`)
      return body
    })
  },

  handleLegacyResult(rawList) {
    if (!rawList) return []
    return rawList.map((item) => {
      const artists = Array.isArray(item.artists) ? item.artists : []
      const album = item.album || {}
      const durationMs = Number(item.duration) || 0
      const songId = item.id
      return {
        singer: this.getSinger(artists),
        artists,
        name: item.name,
        fee: item.fee,
        alias: item.alias && item.alias.length ? item.alias[0] : '',
        albumName: album.name || '',
        albumId: album.id,
        source: 'wy',
        interval: formatPlayTime(durationMs / 1000),
        songmid: songId,
        img: '',
        lrc: null,
        types: [],
        _types: {},
        typeUrl: {},
        meta: {
          songId,
          albumName: album.name || '',
          albumId: album.id,
          picUrl: '',
          qualitys: [],
          _qualitys: {},
          fee: item.fee,
          originCoverType: item.originCoverType,
          mv: item.mvid || 0,
        },
      }
    })
  },

  async searchBySerpApi(str) {
    const apiKey = settingState.setting['common.wy_serpapi_key']?.trim()
    if (!apiKey) return []

    try {
      const query = `${str} site:music.163.com`
      const requestObj = httpFetch(
        `https://serpapi.com/search.json?engine=google&google_domain=google.com&hl=zh-cn&num=10&q=${encodeURIComponent(query)}&api_key=${encodeURIComponent(apiKey)}`,
        { method: 'get', timeout: 20000 }
      )
      const { body, statusCode } = await requestObj.promise
      if (statusCode !== 200) throw new Error(`SerpApi status ${statusCode}`)

      const songId = getFirstSerpApiSongId(body)
      if (!songId) return []

      const detail = await musicDetailApi.getList([songId], 0, true)
      return detail?.list || []
    } catch (error) {
      console.log('wy serpapi search failed:', error.message)
      return []
    }
  },

  getSinger(singers) {
    return singers.map((singer) => singer.name).join('、')
  },

  handleResult(rawList) {
    if (!rawList) return []

    return rawList.map((item) => {
      item = item.baseInfo.simpleSongData

      const types = []
      const _types = {}
      let size

      if (item.hr) {
        size = sizeFormate(item.hr.size)
        types.push({ type: 'hires', size })
        _types.hires = { size }
      }
      if (item.sq) {
        size = sizeFormate(item.sq.size)
        types.push({ type: 'flac', size })
        _types.flac = { size }
      }
      if (item.h) {
        size = sizeFormate(item.h.size)
        types.push({ type: '320k', size })
        _types['320k'] = { size }
      }
      if (item.m && !_types['128k']) {
        size = sizeFormate(item.m.size)
        types.push({ type: '128k', size })
        _types['128k'] = { size }
      }
      if (item.l && !_types['128k']) {
        size = sizeFormate(item.l.size)
        types.push({ type: '128k', size })
        _types['128k'] = { size }
      }
      types.reverse()

      return {
        singer: this.getSinger(item.ar),
        artists: item.ar,
        name: item.name,
        fee: item.fee,
        alias: item.alia && item.alia.length ? item.alia[0] : '',
        albumName: item.al.name,
        albumId: item.al.id,
        source: 'wy',
        interval: formatPlayTime(item.dt / 1000),
        songmid: item.id,
        img: item.al.picUrl,
        lrc: null,
        types,
        _types,
        typeUrl: {},
        meta: {
          songId: item.id,
          albumName: item.al.name,
          albumId: item.al.id,
          picUrl: item.al.picUrl,
          qualitys: types,
          _qualitys: _types,
          fee: item.fee,
          originCoverType: item.originCoverType,
          noCopyrightRcmd: item.noCopyrightRcmd,
          mv: item.mv,
        },
      }
    })
  },

  async search(str, page = 1, limit, retryNum = 0, options = {}) {
    if (limit == null) limit = this.limit
    if (++retryNum > 3) return Promise.reject(new Error('try max num'))

    let list = null
    let total = 0
    let source = 'eapi'

    try {
      const result = await this.musicSearch(str, page, limit)
      if (result && result.code === 200) {
        list = this.handleResult(result.data?.resources || [])
        total = result.data?.totalCount || 0
      } else {
        console.log('[WY][search] eapi_unusable code=', result?.code ?? 'none', 'fallback=legacy')
      }
    } catch (err) {
      console.log('[WY][search] eapi_failed', err.message, 'fallback=legacy')
    }

    if (!list) {
      source = 'legacy'
      try {
        const legacy = await this.legacySearch(str, page, limit)
        list = this.handleLegacyResult(legacy?.result?.songs || [])
        total = legacy?.result?.songCount || 0
      } catch (err) {
        console.log('[WY][search] legacy_failed', err.message, 'retry', retryNum)
        return this.search(str, page, limit, retryNum, options)
      }
    }

    if (!list.length) {
      if (source === 'eapi') {
        try {
          const legacy = await this.legacySearch(str, page, limit)
          list = this.handleLegacyResult(legacy?.result?.songs || [])
          total = legacy?.result?.songCount || 0
          source = 'legacy'
        } catch (err) {
          console.log('[WY][search] legacy_failed', err.message, 'retry', retryNum)
          return this.search(str, page, limit, retryNum, options)
        }
      }
    }

    if (!list.length) {
      this.total = 0
      this.page = page
      this.allPage = 0
      return { list: [], allPage: 0, limit: this.limit, total: 0, source: 'wy' }
    }

    try {
      const detail = await musicDetailApi.getList(
        list.map((item) => item.songmid),
        0,
        true
      )
      if (detail?.list?.length) list = detail.list
    } catch (err) {
      console.log('[WY][search] detail_supplement_failed, keep raw result:', err.message)
    }

    if (page === 1 && options.enableSerpApi) {
      const serpList = await this.searchBySerpApi(str)
      if (serpList.length) list = uniqueListBySongId([...serpList, ...list])
    }

    this.total = Math.max(total, list.length)
    this.page = page
    this.allPage = this.total ? Math.ceil(this.total / this.limit) : 1

    return {
      list,
      allPage: this.allPage,
      limit: this.limit,
      total: this.total,
      source: 'wy',
    }
  },

  searchSinger(str, page = 1, limit = 20, retryNum = 0) {
    if (++retryNum > 3) return Promise.reject(new Error('try max num'))
    const searchRequest = eapiRequest('/api/cloudsearch/pc', {
      s: str,
      type: 100,
      limit,
      total: page === 1,
      offset: limit * (page - 1),
    })
    return searchRequest.promise.then(({ body: result }) => {
      if (!result || result.code !== 200) return this.searchSinger(str, page, limit, retryNum)
      const list = this.handleSingerResult(result.result.artists)
      return {
        list,
        total: result.result.artistCount || 0,
        allPage: Math.ceil((result.result.artistCount || 0) / limit),
        limit,
        source: 'wy',
      }
    })
  },

  searchAlbum(str, page = 1, limit = 20, retryNum = 0) {
    if (++retryNum > 3) return Promise.reject(new Error('try max num'))
    const searchRequest = eapiRequest('/api/cloudsearch/pc', {
      s: str,
      type: 10,
      limit,
      total: page === 1,
      offset: limit * (page - 1),
    })
    return searchRequest.promise.then(({ body: result }) => {
      if (!result || result.code !== 200) return this.searchAlbum(str, page, limit, retryNum)
      const list = this.handleAlbumResult(result.result.albums)
      return {
        list,
        total: result.result.albumCount || 0,
        allPage: Math.ceil((result.result.albumCount || 0) / limit),
        limit,
        source: 'wy',
      }
    })
  },
  handleSingerResult(rawList) {
    if (!rawList) return []
    return rawList.map((item) => ({
      id: item.id,
      name: item.name,
      picUrl: item.picUrl,
      alias: item.alias,
      albumSize: item.albumSize,
      songNum: item.musicSize,
      source: 'wy',
    }))
  },

  handleAlbumResult(rawList) {
    if (!rawList) return []
    return rawList.map((item) => ({
      id: item.id,
      name: item.name,
      picUrl: item.picUrl,
      artistName: item.artist.name,
      artistId: item.artist.id,
      size: item.size,
      publishTime: item.publishTime,
      source: 'wy',
    }))
  },

  searchMv(str, page = 1, limit = 20, retryNum = 0) {
    if (++retryNum > 3) return Promise.reject(new Error('try max num'))
    const searchRequest = eapiRequest('/api/cloudsearch/pc', {
      s: str,
      type: 1004,
      limit,
      total: page === 1,
      offset: limit * (page - 1),
    })
    return searchRequest.promise.then(({ body: result }) => {
      if (!result || result.code !== 200) return this.searchMv(str, page, limit, retryNum)
      const rawList = result.result?.mvs || []
      const list = rawList.map((item) => ({
        id: String(item.id || item.mvid || ''),
        name: item.name || item.mvName || item.mv_name || item.title || '未知 MV',
        singer:
          item.artistName ||
          item.artist?.name ||
          item.artists?.map((artist) => artist.name).join('、') ||
          '',
        picUrl: (item.cover || item.coverUrl || item.imgurl || '').replace(/^http:/, 'https:'),
        duration: item.duration || '',
        playCount: item.playCount || 0,
        source: 'wy',
        videoId: String(item.id || item.mvid || ''),
      }))
      const total = result.result?.mvCount || list.length
      return { list, total, allPage: Math.ceil(total / limit), limit, source: 'wy' }
    })
  },
}
