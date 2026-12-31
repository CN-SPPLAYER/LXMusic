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
    return loadFileTypeface(path).then((face) => face ?? loadAssetTypeface(false))
  }
  return loadAssetTypeface(bold)
}

export const useQueTypeface = (bold: boolean) => {
  const fontValue = useSettingValue('player.lyricFont')
  const [loaded, setLoaded] = useState<{ fontValue: string; bold: boolean; face: SkTypeface | null } | null>(null)
  useEffect(() => {
    let cancelled = false
    void loadQueTypeface(fontValue || undefined, bold).then((face) => {
      if (!cancelled) setLoaded({ fontValue, bold, face })
    })
    return () => {
      cancelled = true
    }
  }, [fontValue, bold])
  const typeface = loaded && loaded.fontValue === fontValue && loaded.bold === bold ? loaded.face : null
  return { typeface, syntheticBold: bold && !!fontValue }
}
