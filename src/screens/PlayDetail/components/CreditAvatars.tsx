import { memo, useEffect, useMemo, useState } from 'react'
import { View } from 'react-native'
import Image from '@/components/common/Image'
import { usePlayMusicInfo } from '@/store/player/hook'
import kg from '@/utils/musicSdk/kg/musicSearch'
import wy from '@/utils/musicSdk/wy/musicSearch'
import tx from '@/utils/musicSdk/tx/musicSearch'

interface Artist {
  name?: string
  picUrl?: string
  avatar?: string
  cover?: string
  singerPic?: string
}

const picture = (artist?: Artist) => artist?.picUrl || artist?.avatar || artist?.cover || artist?.singerPic || ''

export const creditNames = (text: string) => {
  const match = /^\s*(?:作\s*[词詞曲]|[词詞曲]|编\s*曲|編曲|演唱|歌手|原唱|主唱|制作人|製作人|混音|和声|录音|监制|作词作曲|词曲|arranger|composer|producer|lyrics|vocals?)\s*[:：]\s*(.+)$/i.exec(text)
  if (!match) return []
  const names = match[1].split(/[,，、/;&；＆]/).map(name => name.trim()).filter(name => name && name.length <= 40 && !/[:：]/.test(name))
  return [...new Set(names)].slice(0, 4)
}

const Pictures = ({ names, size, align }: { names: string[]; size: number; align: string }) => {
  const { musicInfo: raw } = usePlayMusicInfo()
  const music = raw && 'progress' in raw ? raw.metadata.musicInfo : raw
  const [photos, setPhotos] = useState<{ music: typeof music; urls: string[] } | null>(null)
  useEffect(() => {
    if (!music) return
    let cancelled = false
    const sdk = music.source === 'kg' ? kg : music.source === 'wy' ? wy : music.source === 'tx' ? tx : null
    const load = async () => {
      const urls: string[] = []
      for (const name of names) {
        if (cancelled) return
        const known = music.artists?.find(person => person.name === name)
        let url = picture(known)
        if (!url && sdk) {
          try {
            const result = await sdk.searchSinger(name, 1, 2)
            const matches: Artist[] = result?.list?.filter((person: Artist) => person.name?.trim() === name) ?? []
            if (matches.length === 1) url = picture(matches[0])
          } catch {}
        }
        if (url && !urls.includes(url)) urls.push(url)
      }
      if (!cancelled) setPhotos({ music, urls })
    }
    void load()
    return () => { cancelled = true }
  }, [music, names])
  if (!photos || photos.music !== music || !photos.urls.length) return null
  const side = Math.min(36, size)
  return (
    <View pointerEvents="none" style={{ flexDirection: 'row', columnGap: 6, marginTop: 4, justifyContent: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center' }}>
      {photos.urls.map(url => <Image key={url} url={url} style={{ width: side, height: side, borderRadius: side / 2 }} />)}
    </View>
  )
}

export default memo(({ text, size, align }: { text: string; size: number; align: string }) => {
  const names = useMemo(() => creditNames(text), [text])
  return names.length ? <Pictures key={text} names={names} size={size} align={align} /> : null
})
