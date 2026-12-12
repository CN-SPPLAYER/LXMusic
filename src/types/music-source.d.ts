declare namespace LX {

  type AnyMusicInfo = LX.Music.MusicInfoOnline

  interface SongListTag {
    id: string
    name: string
  }

  interface SongListCategory {
    name: string
    list: SongListTag[]
  }

  interface SongListItem {
    play_count: string
    id: string
    author: string
    name: string
    img: string
    desc?: string
    source: LX.OnlineSource
  }

  interface SongListDetail {
    info: {
      id: string
      name: string
      img: string
      desc: string
      author: string
      play_count?: string
      source: LX.OnlineSource
    }
    list: AnyMusicInfo[]
  }

  interface LeaderboardItem {
    id: string
    name: string
    bangid?: string | number
    source: LX.OnlineSource
  }

  interface LeaderboardListResult {
    list: AnyMusicInfo[]
    total?: number
    hasMore?: boolean
    source: LX.OnlineSource
  }

  interface MusicSearchResult {
    list: AnyMusicInfo[]
    total?: number
    hasMore?: boolean
    source: LX.OnlineSource
  }

  interface SingerSearchResult {
    list: Array<{
      id: string | number
      name: string
      img?: string
      source: LX.OnlineSource
    }>
    total?: number
    hasMore?: boolean
    source: LX.OnlineSource
  }

  interface AlbumSearchResult {
    list: Array<{
      id: string | number
      name: string
      img?: string
      singer?: string
      publishDate?: string
      source: LX.OnlineSource
    }>
    total?: number
    hasMore?: boolean
    source: LX.OnlineSource
  }
  interface MvSearchResult {
    list: Array<{
      id: string | number
      name: string
      singer?: string
      picUrl?: string
      duration?: string | number
      playCount?: number
      source: LX.OnlineSource
      vid?: string
      videoId?: string
      songId?: string
      mixSongId?: string
    }>
    total?: number
    allPage?: number
    source: LX.OnlineSource
  }

  interface HotSearchResult {
    list: string[]
    source: LX.OnlineSource
  }

  interface CommentItem {
    commentId: string | number
    userName: string
    avatar?: string
    content: string
    time: string | number
    likedCount?: number
    replyCount?: number
  }

  interface CommentResult {
    list: CommentItem[]
    total?: number
    hasMore?: boolean
    source: LX.OnlineSource
  }

  interface ArtistDetail {
    artist: {
      id: string | number
      mid?: string
      name: string
      alias?: string[]
      picUrl?: string
      briefDesc?: string
      albumSize?: number
      songNum?: number
      source: LX.OnlineSource
    }
  }

  interface ArtistSongsResult {
    list: AnyMusicInfo[]
    total?: number
    hasMore?: boolean
    source: LX.OnlineSource
  }

  interface ArtistAlbumsResult {
    hotAlbums: Array<{
      id: string | number
      mid?: string
      name: string
      picUrl?: string
      publishTime?: string
      size?: number
      artist?: string
      source: LX.OnlineSource
    }>
    hasMore?: boolean
    total?: number
  }

  interface AlbumDetail {
    list: AnyMusicInfo[]
    info: {
      id: string | number
      mid?: string
      name: string
      img?: string
      picUrl?: string
      desc?: string
      author?: string
      artist?: string
      artistId?: string | number
      artists?: Array<{ id: string | number; name: string }>
      publishTime?: string
      size?: number
      source: LX.OnlineSource
    }
  }

  interface UserPlaylistItem {
    id: string | number
    name: string
    img?: string
    playCount?: number
    trackCount?: number
    creator?: string
    source: LX.OnlineSource
  }

  interface UserPlaylistsResult {
    createdList?: UserPlaylistItem[]
    collectedList?: UserPlaylistItem[]
    list?: UserPlaylistItem[]
    source: LX.OnlineSource
  }

  interface UserInfo {
    name: string
    avatar?: string
    uid?: string | number
    uin?: string | number
    source: LX.OnlineSource
  }

  interface FavAlbumItem {
    id: string | number
    name: string
    img?: string
    artist?: string
    publishTime?: string
    size?: number
    source: LX.OnlineSource
  }

  interface FavPlaylistItem {
    id: string | number
    name: string
    img?: string
    playCount?: number
    trackCount?: number
    source: LX.OnlineSource
  }

  interface DailyRecResult {
    list: AnyMusicInfo[]
    source: LX.OnlineSource
  }

  interface RecommendSonglistResult {
    list: Array<{
      id: string | number
      name: string
      img?: string
      playCount?: number
      source: LX.OnlineSource
    }>
    hasMore?: boolean
    source: LX.OnlineSource
  }

  interface SongListModule {
    getTags(retryNum?: number): Promise<{
      tags: SongListCategory[]
      hotTag: SongListTag[]
    }>

    getList(
      sortId: string | number,
      tagId: string,
      page: number,
      retryNum?: number
    ): Promise<{
      list: SongListItem[]
      total?: number
      hasMore?: boolean
      source: LX.OnlineSource
    }>

    getListDetail(id: string | number, page: number, retryNum?: number): Promise<SongListDetail>

    getDetailPageUrl(id: string | number): Promise<string> | string

    search(
      text: string,
      page: number,
      limit?: number,
      retryNum?: number
    ): Promise<{
      list: SongListItem[]
      total?: number
      hasMore?: boolean
      source: LX.OnlineSource
    }>

    handleParseId?(link: string, retryNum?: number): Promise<string>
    getListId?(id: string | number): Promise<{ id: string }>

    getSongList?(
      sortId: string | number,
      tagId: string,
      page: number,
      retryNum?: number
    ): Promise<any>
    getSongListRecommend?(retryNum?: number): Promise<any>
    getUserListDetail?(link: string, page: number, retryNum?: number): Promise<SongListDetail>
    getUserListDetailById?(id: string, page: number, limit: number): Promise<SongListDetail>
    getListInfo?(tagId: string, retryNum?: number): Promise<any>

    getListDetailNew?(id: string | number, retryNum?: number): Promise<SongListDetail>
  }

  interface DailyRecModule {
    getList?(cookie: string, retryNum?: number): Promise<DailyRecResult>
    saveStylizedTag?(
      cookie: string,
      categoryId: string,
      tagIds: string,
      retryNum?: number
    ): Promise<any>
    getStylizedList?(cookie: string, retryNum?: number): Promise<any>
    getRecPlaylists?(cookie: string, retryNum?: number): Promise<RecommendSonglistResult>
    getSimilarSongs?(
      songId: string | number,
      limit?: number,
      offset?: number,
      retryNum?: number
    ): Promise<LX.Music.MusicInfoOnline[]>
    getHeartbeatModeList?(
      cookie: string,
      playlistId?: string,
      songId?: string,
      retryNum?: number
    ): Promise<DailyRecResult>

    getGuessRecommend?(
      num?: number,
      from?: number,
      songIds?: Array<string | number>,
      retryNum?: number
    ): Promise<DailyRecResult>
    getHomeFeed?(
      page?: number,
      direction?: number,
      sNum?: number,
      vCache?: any[],
      retryNum?: number
    ): Promise<DailyRecResult>
    getRadarRecommend?(page?: number, retryNum?: number): Promise<DailyRecResult>
    getRecommendSonglist?(
      page?: number,
      num?: number,
      retryNum?: number
    ): Promise<RecommendSonglistResult>
    getRecommendNewsong?(retryNum?: number): Promise<DailyRecResult>
    getSimilarSongs?(songMid: string, limit?: number, retryNum?: number): Promise<DailyRecResult>

    getRecommendSongs?(retryNum?: number): Promise<DailyRecResult>
    getEverydayRecommend?(retryNum?: number): Promise<DailyRecResult>
    getNewSongs?(retryNum?: number): Promise<DailyRecResult>
  }

  interface ArtistModule {
    getDetail(id: string | number, retryNum?: number): Promise<ArtistDetail>

    getSongs(
      id: string | number,
      order?: string,
      limit?: number,
      offset?: number,
      retryNum?: number
    ): Promise<ArtistSongsResult>

    getAlbums(
      id: string | number,
      limit?: number,
      offset?: number,
      retryNum?: number
    ): Promise<ArtistAlbumsResult>

    getSimilar(
      id: string | number,
      retryNum?: number
    ): Promise<ArtistDetail[] | { artists: ArtistDetail[] }>

    getSingerDesc?(artistMid: string, retryNum?: number): Promise<string>
    getAlbumSongCount?(albumMid: string, retryNum?: number): Promise<number>
  }

  interface AlbumModule {
    getAlbum(id: string | number, retryNum?: number): Promise<AlbumDetail>

    getAlbumDetail?(albumMid: string, retryNum?: number): Promise<any>

    getAlbumInfo?(id: string | number): Promise<any>
    getAlbumDetail?(id: string | number, page?: number, limit?: number): Promise<any>
  }

  interface UserModule {
    getUserPlaylists(
      ...args:
        | [uid?: string | number, cookie?: string, retryNum?: number]
        | [retryNum?: number]
        | [cookie?: string]
    ): Promise<UserPlaylistsResult>

    createPlaylist?(name: string, privacyOrRetry?: number | string, retryNum?: number): Promise<any>

    deletePlaylist?(id: string | number, retryNum?: number): Promise<any>

    addSongToPlaylist?(
      ...args:
        | [pid: string | number, tracks: any[], retryNum?: number]
        | [
            listId: string | number,
            songMids: string[],
            retryNum?: number,
            songMeta?: Record<string, { name: string; singer: string }>,
          ]
        | [cookie: string, listId: string | number, songInfo: any]
    ): Promise<any>

    removeSongsFromPlaylist?(
      ...args:
        | [pid: string | number, tracks: any[], retryNum?: number]
        | [listId: string | number, songMids: string[], retryNum?: number]
        | [cookie: string, listId: string | number, fileHash: string]
    ): Promise<any>

    manipulatePlaylistTracks?(
      op: 'add' | 'del',
      pid: string | number,
      tracks: any[],
      retryNum?: number
    ): Promise<any>

    getPlaylistSongs?(
      cookie: string,
      listId: string | number,
      page?: number,
      limit?: number
    ): Promise<{ list: AnyMusicInfo[]; total?: number }>

    getPlaylistDetail?(disstid: string | number, retryNum?: number): Promise<SongListDetail>

    subPlaylist?(id: string | number, isSub: boolean, retryNum?: number): Promise<any>

    unsubscribePlaylist?(
      ...args: [cookie: string, listid: string | number] | [id: string | number, isSub: boolean]
    ): Promise<any>

    subscribePlaylist?(cookie: string, playlistInfo: any): Promise<any>

    getFavPlaylists?(
      page?: number,
      pageSize?: number,
      retryNum?: number
    ): Promise<{
      list: FavPlaylistItem[]
      total?: number
      hasMore?: boolean
    }>

    getAllSubAlbumList?(): Promise<FavAlbumItem[]>

    subAlbum?(id: string | number, isSub: boolean, retryNum?: number): Promise<any>

    likeSong?(
      ...args:
        | [songId: string | number, like: boolean, retryNum?: number]
        | [songMid: string, like: boolean]
    ): Promise<any>

    getLikedSongList?(
      uid: string | number,
      cookie: string,
      retryNum?: number
    ): Promise<AnyMusicInfo[]>

    getFavSongs?(
      page?: number,
      pageSize?: number,
      retryNum?: number
    ): Promise<{
      list: AnyMusicInfo[]
      total?: number
      hasMore?: boolean
    }>

    getLikedListId?(): Promise<string>

    getUid?(cookie: string, retryNum?: number): Promise<string | number>

    getUserInfo?(retryNum?: number): Promise<UserInfo>

    extractUin?(cookie: string): string | undefined

    extractEuin?(cookie: string): string | undefined

    getSublist?(limit?: number, offset?: number, retryNum?: number): Promise<any>

    getAllSublist?(): Promise<any>

    followSinger?(id: string | number, isFollow: boolean, retryNum?: number): Promise<any>

    scrobble?(
      songId: string | number,
      sourceId: string | number,
      duration: number,
      retryNum?: number
    ): Promise<any>

    updatePlaylist?(
      id: string | number,
      name: string,
      desc: string,
      retryNum?: number
    ): Promise<any>

    getCreatedPlaylists?(retryNum?: number): Promise<UserPlaylistsResult>

    getFavoritesMusic?(page?: number, pageSize?: number, retryNum?: number): Promise<any>

    searchSong?(songmid: string): Promise<AnyMusicInfo | null>

    sendSignedRequest?(payload: any): Promise<any>
  }

  interface LeaderboardModule {
    getBoards(retryNum?: number): Promise<{
      list: LeaderboardItem[]
      source: LX.OnlineSource
    }>

    getList(
      bangid: string | number,
      page?: number,
      retryNum?: number
    ): Promise<LeaderboardListResult>

    getDetailPageUrl?(id: string | number): string
  }

  interface MusicSearchModule {
    search(
      str: string,
      page?: number,
      limit?: number,
      retryNum?: number,
      options?: Record<string, unknown>
    ): Promise<MusicSearchResult>

    searchSinger(
      str: string,
      page?: number,
      limit?: number,
      retryNum?: number
    ): Promise<SingerSearchResult>

    searchAlbum(
      str: string,
      page?: number,
      limit?: number,
      retryNum?: number
    ): Promise<AlbumSearchResult>

    searchMv?(
      str: string,
      page?: number,
      limit?: number,
      retryNum?: number
    ): Promise<MvSearchResult>
  }

  interface HotSearchModule {
    getList(retryNum?: number): Promise<HotSearchResult>
  }

  interface HomeFeedArtistItem {
    source: string
    id: string
    name: string
    coverUrl: string
    mid?: string
  }

  interface HomeFeedMvItem {
    source: string
    id: string
    name: string
    artist: string
    coverUrl: string
    playCount: number
    duration: number
    webUrl: string
  }

  interface HomeFeedAlbumItem {
    source: string
    id: string
    name: string
    artist: string
    coverUrl: string
    publishTime: number
  }

  interface HomeFeedModule {
    getNewSongs?(limit?: number): Promise<{ source: string; list: AnyMusicInfo[] }>

    getTopArtists?(
      limit?: number,
      offset?: number
    ): Promise<{ source: string; list: HomeFeedArtistItem[] }>

    getMvFirst?(limit?: number): Promise<{ source: string; list: HomeFeedMvItem[] }>

    getNewAlbums?(
      limit?: number,
      offset?: number
    ): Promise<{ source: string; list: HomeFeedAlbumItem[] }>
  }

  interface CommentModule {
    getComment(musicInfo: AnyMusicInfo, page?: number, limit?: number): Promise<CommentResult>

    getHotComment(musicInfo: AnyMusicInfo, page?: number, limit?: number): Promise<CommentResult>

    sendComment?(songmid: string, content: string, retryNum?: number): Promise<any>
    replyComment?(
      songmid: string,
      content: string,
      commentId: string | number,
      retryNum?: number
    ): Promise<any>
    deleteComment?(songmid: string, commentId: string | number, retryNum?: number): Promise<any>

    getReplyComment?(
      musicInfo: AnyMusicInfo,
      replyId: string | number,
      page?: number,
      limit?: number
    ): Promise<CommentResult>
  }

  interface MusicSourceModule {
    leaderboard: LeaderboardModule
    songList: SongListModule
    musicSearch: MusicSearchModule
    hotSearch: HotSearchModule
    comment: CommentModule
    artist: ArtistModule
    dailyRec: DailyRecModule

    album?: AlbumModule

    user?: UserModule

    homeFeed?: HomeFeedModule

    cookie?: {
      [key: string]: any
    }

    getMusicUrl(songInfo: AnyMusicInfo, type: string): Promise<LX.Music.MusicUrlInfo>

    getLyric(songInfo: AnyMusicInfo): Promise<LX.Music.LyricInfo>

    getPic(songInfo: AnyMusicInfo): Promise<string>

    getMusicDetailPageUrl(songInfo: AnyMusicInfo): string
  }

  interface MusicSdkRegistry {
    wy: MusicSourceModule
    tx: MusicSourceModule
    kg: MusicSourceModule
    [key: string]: MusicSourceModule
  }
}
