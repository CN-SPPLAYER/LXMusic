import {
  getUserInfo as kgGetUserInfo,
  getUserPlaylists as kgGetUserPlaylists,
  addSongToPlaylist as kgAddSongToPlaylist,
  removeSongsFromPlaylist as kgRemoveSongsFromPlaylist,
  subscribePlaylist as kgSubscribePlaylist,
  unsubscribePlaylist as kgUnsubscribePlaylist,
  getPlaylistSongs as kgGetPlaylistSongs,
  sendCaptcha as kgSendCaptcha,
  loginByPhone as kgLoginByPhone,
  refreshToken as kgRefreshToken,
  getVerifyInfo as kgGetVerifyInfo,
  verifyUserInfo as kgVerifyUserInfo,
  buildCookieString as kgBuildCookieString,
} from './utils/api'

export default {
  async getUserInfo(cookie) {
    const result = await kgGetUserInfo(cookie)
    if (!result.success || !result.data)
      throw new Error(result.message || 'Failed to get user info')
    return result.data
  },

  async getUserPlaylists(cookie) {
    const result = await kgGetUserPlaylists(cookie)
    if (!result.success) throw new Error(result.message || 'Failed to get playlists')
    return {
      createdList: result.data?.createdList || [],
      collectedList: result.data?.collectedList || [],
      total: result.data?.total || 0,
    }
  },

  async addSongToPlaylist(cookie, listId, songInfo) {
    const result = await kgAddSongToPlaylist(cookie, Number(listId), songInfo)
    if (!result.success) throw new Error(result.message || 'Failed to add song')
    return result
  },

  async removeSongsFromPlaylist(cookie, listId, fileIds) {
    const result = await kgRemoveSongsFromPlaylist(
      cookie,
      Number(listId),
      fileIds.map((id) => Number(id))
    )
    if (!result.success) throw new Error(result.message || 'Failed to remove songs')
    return result
  },

  async subscribePlaylist(cookie, playlistInfo) {
    const result = await kgSubscribePlaylist(cookie, playlistInfo)
    if (!result.success) throw new Error(result.message || 'Failed to subscribe playlist')
    return result
  },

  async unsubscribePlaylist(cookie, listId) {
    const result = await kgUnsubscribePlaylist(cookie, Number(listId))
    if (!result.success) throw new Error(result.message || 'Failed to unsubscribe playlist')
    return result
  },

  async getPlaylistSongs(cookie, globalCollectionId, page = 1, pagesize = 100) {
    const result = await kgGetPlaylistSongs(cookie, globalCollectionId, page, pagesize)
    if (!result.success) throw new Error(result.message || 'Failed to get playlist songs')
    return {
      list: result.data?.list || [],
      total: result.data?.total || 0,
    }
  },

  async sendCaptcha(mobile) {
    return kgSendCaptcha(mobile)
  },

  async loginByPhone(mobile, code, userid) {
    return kgLoginByPhone(mobile, code, undefined, userid)
  },

  async refreshToken(token, userid) {
    return kgRefreshToken(token, userid)
  },

  async getVerifyInfo(eventid) {
    return kgGetVerifyInfo(eventid)
  },

  async verifyUserInfo(eventid, vType, verifycode, sid, edt) {
    return kgVerifyUserInfo(eventid, vType, verifycode, sid, edt)
  },

  buildCookieString(data) {
    return kgBuildCookieString(data)
  },
}
