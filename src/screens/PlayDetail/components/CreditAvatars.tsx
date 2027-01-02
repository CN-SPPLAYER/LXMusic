import { memo, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Image, View } from 'react-native'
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

interface CreditProps {
  text: string
  size: number
  width: number
  align: 'left' | 'center' | 'right'
  children: (width: number) => ReactNode
}

const Pictures = ({ names, size, width, align, children }: CreditProps & { names: string[] }) => {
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
  const side = Math.min(28, size)
  const urls = photos && photos.music === music ? photos.urls : []
  const available = Math.max(0, Math.floor((width - size) / (side + 4)))
  const visible = urls.slice(0, available)
  const textWidth = width - visible.length * (side + 4)
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center', columnGap: 4 }}>
      <View style={{ maxWidth: textWidth, flexShrink: 1 }}>{children(textWidth)}</View>
      {visible.map(url => <View key={url} style={{ width: side, height: side, borderRadius: side / 2, overflow: 'hidden' }}>
        <Image source={{ uri: url }} accessibilityLabel={names.join(', ')} resizeMode="cover" style={{ width: side, height: side, borderRadius: side / 2 }} />
      </View>)}
    </View>
  )
}

export default memo((props: CreditProps) => {
  const names = useMemo(() => creditNames(props.text), [props.text])
  return names.length ? <Pictures key={props.text} {...props} names={names} /> : props.children(props.width)
})
