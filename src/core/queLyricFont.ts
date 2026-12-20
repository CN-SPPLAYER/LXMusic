import { useEffect, useState } from 'react'
import { Skia, type SkTypeface } from '@shopify/react-native-skia'
import RNFS from 'react-native-fs'
import { resolveLyricFontPath } from '@/core/lyricFont'
import { useSettingValue } from '@/store/setting/hook'

const typefaceCache = new Map<string, Promise<SkTypeface | null>>()

const decodeTypeface = (base64: string) => {
  if (!base64) return null
  try {
    const data = Skia.Data.fromBase64(base64)
    if (!data) return null
    return Skia.Typeface.MakeFreeTypeFaceFromData(data)
  } catch {
    return null
  }
}

const loadTypeface = (key: string, loader: () => Promise<SkTypeface | null>) => {
  const cached = typefaceCache.get(key)
  if (cached) return cached
  const task = loader().catch(() => null)
  typefaceCache.set(key, task)
  return task
}

const loadAssetTypeface = (bold: boolean) => {
  const path = bold ? 'fonts/Chinese_bold.ttf' : 'fonts/Chinese.ttf'
  return loadTypeface(`asset:${path}`, async () => {
    const base64 = await RNFS.readFileAssets(path, 'base64')
    return decodeTypeface(base64)
  })
}

const loadFileTypeface = (path: string) => {
  return loadTypeface(`file:${path}`, async () => {
    if (!path) return null
    const base64 = await RNFS.readFile(path, 'base64')
    return decodeTypeface(base64)
  })
}

export const loadQueTypeface = (
  fontValue: string | undefined,
  bold: boolean
): Promise<SkTypeface | null> => {
  if (fontValue) {
    const path = resolveLyricFontPath(fontValue)
    return loadFileTypeface(path).then((face) => face ?? loadAssetTypeface(bold))
  }
  return loadAssetTypeface(bold)
}

export const useQueTypeface = (bold: boolean): { typeface: SkTypeface | null; fontKey: string } => {
  const fontValue = useSettingValue('player.lyricFont')
  const [typeface, setTypeface] = useState<SkTypeface | null>(null)
  useEffect(() => {
    let cancelled = false
    setTypeface(null)
    void loadQueTypeface(fontValue || undefined, bold).then((face) => {
      if (!cancelled) setTypeface(face)
    })
    return () => {
      cancelled = true
    }
  }, [fontValue, bold])
  return { typeface, fontKey: `${fontValue || ''}:${bold ? 1 : 0}` }
}
