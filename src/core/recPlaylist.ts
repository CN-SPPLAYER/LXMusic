import { normalizeOnlineMusicInfo } from '@/utils'

export const recSongsCache = new Map<string, LX.Music.MusicInfo[]>()
export const recPlaylistNames = new Map<string, string>()

const keyOf = (song: LX.Music.MusicInfo) => {
  const meta = (song as any)?.meta ?? {}
  const key =
    song?.id ||
    (song as any)?.songmid ||
    (song as any)?.songId ||
    meta.songmid ||
    meta.songId ||
    meta.musicId ||
    meta.hash ||
    ''
  return String(key) || `${song?.name ?? ''}__${song?.singer ?? ''}`
}

export const saveSongsAsPlaylist = async (
  id: string,
  name: string,
  songs: LX.Music.MusicInfo[]
): Promise<string | null> => {
  const step = (stage: string) => {
    if (__DEV__) console.log(`[LIST][rec_playlist] ${stage} id=${id}`)
  }
  step(`enter songs=${songs.length}`)
  if (!songs.length) return null

  const normalized = normalizeOnlineMusicInfo(songs)
  const seen = new Set<string>()
  const unique = normalized.filter((song) => {
    const key = keyOf(song)
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
  const finalSongs = unique.length ? unique : normalized
  step(`after_dedupe=${unique.length} adopted=${finalSongs.length}`)
  if (!finalSongs.length) return null

  recSongsCache.set(id, finalSongs)
  recPlaylistNames.set(id, name)
  step(`cache_only songs=${finalSongs.length}`)
  return id
}
