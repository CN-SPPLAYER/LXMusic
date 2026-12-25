import { memo, useCallback } from 'react'
import { View, TouchableOpacity } from 'react-native'
import { usePlayMusicInfo } from '@/store/player/hook'
import { useTheme } from '@/store/theme/hook'
import { navigations } from '@/navigation'
import commonState from '@/store/common/state'
import { createStyle, toast, clipboardWriteText } from '@/utils/tools'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import {
  handleLikeMusic,
  handleTxLikeMusic,
  handleKgLikeMusic,
  handleShowArtistDetail,
} from '@/components/OnlineList/listAction'
import playerState from '@/store/player/state'
import { useIsWyLiked, useIsTxLiked, useIsKgLiked } from '@/store/user/hook'
import { useWindowDimensions } from 'react-native'
import { parseColor, toCssRgba } from '@/utils/color'
import { usePlayDetailProfileValue } from '../../usePlayDetailProfileValue'
import usePlayerInk from '../../usePlayerInk'

export default memo(() => {
  const playMusicInfo = usePlayMusicInfo()
  const theme = useTheme()
  const { height: winHeight } = useWindowDimensions()
  const isSmallWindow = winHeight < 700
  const musicInfo = playMusicInfo.musicInfo
    ? 'progress' in playMusicInfo.musicInfo
      ? playMusicInfo.musicInfo.metadata.musicInfo
      : playMusicInfo.musicInfo
    : null

  const handleArtistPress = () => {
    if (
      !musicInfo ||
      (musicInfo.source !== 'wy' && musicInfo.source !== 'tx' && musicInfo.source !== 'kg')
    )
      return
    void handleShowArtistDetail(
      commonState.componentIds[commonState.componentIds.length - 1]?.id!,
      musicInfo,
      undefined,
      { forceSelector: true }
    )
  }

  const handleAlbumPress = () => {
    if (!musicInfo) return
    if (musicInfo.source !== 'wy' && musicInfo.source !== 'tx' && musicInfo.source !== 'kg') return
    const meta = musicInfo.meta
    const albumId = meta && 'albumId' in meta && meta.albumId != null ? meta.albumId : undefined
    const albumName = meta && 'albumName' in meta ? meta.albumName : ''
    const albumMid = meta && 'albumMid' in meta && meta.albumMid ? meta.albumMid : albumId
    if (!albumId || !albumName) return
    if (musicInfo.source === 'tx') {
      navigations.pushAlbumDetailScreen(
        commonState.componentIds[commonState.componentIds.length - 1]?.id!,
        { id: String(albumId), mid: albumMid, name: albumName, source: 'tx' }
      )
    } else {
      navigations.pushAlbumDetailScreen(
        commonState.componentIds[commonState.componentIds.length - 1]?.id!,
        { id: String(albumId), name: albumName, source: musicInfo.source }
      )
    }
  }

  const handleLikePress = useCallback(() => {
    const info = playerState.playMusicInfo.musicInfo
    if (!info) return
    const musicInfo = 'progress' in info ? info.metadata.musicInfo : info
    if (musicInfo.source === 'wy') {
      handleLikeMusic(musicInfo as LX.Music.MusicInfoOnline)
    } else if (musicInfo.source === 'tx') {
      handleTxLikeMusic(musicInfo as LX.Music.MusicInfoOnline)
    } else if (musicInfo.source === 'kg') {
      handleKgLikeMusic(musicInfo as LX.Music.MusicInfoOnline)
    }
  }, [])

  const songName = musicInfo?.name || ''
  const artistText = musicInfo?.singer || ''
  const rawInfo = musicInfo as unknown as {
    fee?: number
    originCoverType?: number
    origin?: number
    original?: boolean
    isVip?: boolean
    is_vip?: number
    privilege?: number
    pay?: { pay_play?: number; pay_info?: { play?: number } }
    meta?: { _types?: Record<string, unknown>; fee?: number; privilege?: number }
  } | null
  const tags: string[] = []
  const isOriginal =
    rawInfo?.originCoverType === 1 ||
    rawInfo?.origin === 1 ||
    rawInfo?.original === true
  if (isOriginal) tags.push('原唱')
  const feeValue = rawInfo?.fee ?? rawInfo?.meta?.fee
  const payPlay = rawInfo?.pay?.pay_play ?? rawInfo?.pay?.pay_info?.play
  const isVip =
    feeValue === 1 ||
    feeValue === 4 ||
    rawInfo?.isVip === true ||
    Number(rawInfo?.is_vip) === 1 ||
    (rawInfo?.privilege != null && rawInfo?.privilege > 0 && rawInfo?.privilege !== 8) ||
    (payPlay != null && payPlay > 0)
  if (isVip) tags.push('VIP')
  const typesMap = rawInfo?.meta?._types
  if (typesMap) {
    if ('master' in typesMap || 'atmos' in typesMap) tags.push('臻品')
    else if ('flac24bit' in typesMap || 'hires' in typesMap) tags.push('Hi-Res')
    else if ('flac' in typesMap) tags.push('SQ')
    else if ('320k' in typesMap) tags.push('HQ')
  }
  const albumMeta = musicInfo?.meta
  const albumName =
    albumMeta && 'albumName' in albumMeta && typeof albumMeta.albumName === 'string'
      ? albumMeta.albumName
      : ''
  const albumId =
    albumMeta && 'albumId' in albumMeta && albumMeta.albumId != null ? albumMeta.albumId : undefined
  const canOpenAlbum = Boolean(
    albumId &&
      musicInfo &&
      (musicInfo.source === 'wy' || musicInfo.source === 'tx' || musicInfo.source === 'kg')
  )
  const artists = musicInfo?.artists || []

  const wySongId = (musicInfo?.source === 'wy' && musicInfo.meta?.songId) || ''
  const isWyLiked = useIsWyLiked(wySongId)

  const txLikeKey = (() => {
    if (musicInfo?.source !== 'tx') return ''
    const rawSongMid =
      (musicInfo.meta as any)?.songmid || (musicInfo.meta as any)?.strMediaMid || musicInfo.id
    const songMid =
      typeof rawSongMid === 'string' && rawSongMid.startsWith('tx_')
        ? rawSongMid.slice(3)
        : rawSongMid
    const songId = (musicInfo.meta as any)?.id
    const isNumericId = songId && /^\d+$/.test(String(songId))
    return isNumericId ? String(songId) : songMid
  })()
  const isTxLiked = useIsTxLiked(txLikeKey)

  const kgSongId =
    (musicInfo?.source === 'kg' && ((musicInfo.meta as any)?.hash || musicInfo.meta?.songId)) || ''
  const isKgLiked = useIsKgLiked(kgSongId)

  const isLiked =
    musicInfo?.source === 'wy'
      ? isWyLiked
      : musicInfo?.source === 'tx'
        ? isTxLiked
        : musicInfo?.source === 'kg'
          ? isKgLiked
          : false
  const showLikeBtn =
    musicInfo?.source === 'wy' || musicInfo?.source === 'tx' || musicInfo?.source === 'kg'

  const dynamicInk = usePlayerInk()
  const songNameColor = dynamicInk ?? (theme.isDark ? theme['c-font'] : theme['c-primary'])
  const secondaryColor =
    dynamicInk != null
      ? toCssRgba(parseColor(dynamicInk), 0.78)
      : theme.isDark
        ? theme['c-font-label']
        : theme['c-primary-alpha-200']

  const handleSongNamePress = useCallback(() => {
    const songInfo = `${songName} - ${artistText}`
    clipboardWriteText(songInfo)
    toast('已复制')
  }, [songName, artistText])

  return (
    <View style={[styles.container, isSmallWindow && { marginTop: 8, marginBottom: 4 }]}>
      <View style={styles.songNameRow}>
        <TouchableOpacity
          onPress={handleSongNamePress}
          activeOpacity={0.6}
          style={styles.songNameTouch}
        >
          <Text numberOfLines={1} size={28} bold color={songNameColor} style={styles.songName}>
            {songName}
          </Text>
        </TouchableOpacity>
        {showLikeBtn && (
          <TouchableOpacity onPress={handleLikePress} activeOpacity={0.6} style={styles.heartBtn}>
            <Icon
              name={isLiked ? 'love-filled' : 'love'}
              color={isLiked ? '#ff4d4f' : songNameColor}
              size={28}
            />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.artistAlbumRow}>
        {artists.length > 0 ? (
          <TouchableOpacity style={styles.artistButton} onPress={handleArtistPress}>
            <Text style={styles.artistText} size={16} color={secondaryColor}>
              {artists.map((artist) => artist.name).join('、')}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.artistButton}
            onPress={() =>
              void handleShowArtistDetail(
                commonState.componentIds[commonState.componentIds.length - 1]?.id!,
                musicInfo!,
                undefined,
                { forceSelector: true }
              )
            }
          >
            <Text style={styles.artistText} size={16} color={secondaryColor}>
              {artistText}
            </Text>
          </TouchableOpacity>
        )}
        {albumName ? (
          <>
            <Text style={styles.separator} size={16} color={secondaryColor}>
              {' · '}
            </Text>
            {canOpenAlbum ? (
              <TouchableOpacity style={styles.albumButton} onPress={handleAlbumPress}>
                <Text style={styles.albumText} size={16} color={secondaryColor} numberOfLines={1}>
                  {albumName}
                </Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.albumText} size={16} color={secondaryColor} numberOfLines={1}>
                {albumName}
              </Text>
            )}
          </>
        ) : null}
        {tags.map((tag) => (
          <View
            key={tag}
            style={[styles.metaTag, { borderColor: secondaryColor }]}
          >
            <Text size={10} color={secondaryColor}>
              {tag}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
})

const styles = createStyle({
  container: {
    paddingHorizontal: 20,
    marginTop: 20,
    marginBottom: 10,
  },
  songNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  songNameTouch: {
    flex: 1,
  },
  songName: {
    flexShrink: 1,
  },
  heartBtn: {
    paddingHorizontal: 5,
  },
  artistAlbumRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
  },
  artistButton: {
    flexShrink: 1,
    maxWidth: '100%',
  },
  artistText: {
    flexShrink: 1,
  },
  separator: {},
  albumButton: {
    flexShrink: 1,
    maxWidth: '100%',
  },
  albumText: {
    flexShrink: 1,
  },
})
