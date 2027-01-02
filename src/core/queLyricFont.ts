import { useEffect, useState } from 'react'
import { Skia, type SkTypeface } from '@shopify/react-native-skia'
import RNFS from 'react-native-fs'
import { resolveLyricFontPath } from '@/core/lyricFont'
import { useSettingValue } from '@/store/setting/hook'

type CacheEntry = {
  promise: Promise<SkTypeface | null>
  resolved: SkTypeface | null
  done: boolean
}

const typefaceCache = new Map<string, CacheEntry>()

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
  const entry: CacheEntry = {
    promise: Promise.resolve(null),
    resolved: null,
    done: false,
  }
  entry.promise = loader()
    .then((face) => {
      entry.resolved = face
      entry.done = true
      return face
    })
    .catch(() => {
      entry.done = true
      return null
    })
  typefaceCache.set(key, entry)
  return entry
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

const typefaceKeyOf = (fontValue: string | undefined, bold: boolean) =>
  fontValue ? `font:${resolveLyricFontPath(fontValue)}|${bold ? 'b' : 'r'}` : `asset:${bold ? 'b' : 'r'}`

export const loadQueTypeface = (
  fontValue: string | undefined,
  bold: boolean
): Promise<SkTypeface | null> => {
  if (fontValue) {
    const path = resolveLyricFontPath(fontValue)
    return loadFileTypeface(path).promise.then((face) => face ?? loadAssetTypeface(false).promise)
  }
  return loadAssetTypeface(bold).promise
}

export const getLoadedQueTypeface = (
  fontValue: string | undefined,
  bold: boolean
): SkTypeface | null | undefined => {
  if (fontValue) {
    const path = resolveLyricFontPath(fontValue)
    const entry = typefaceCache.get(`file:${path}`)
    if (!entry) return undefined
    if (!entry.done) return undefined
    if (entry.resolved) return entry.resolved
    const assetEntry = typefaceCache.get('asset:fonts/Chinese.ttf')
    return assetEntry?.done ? assetEntry.resolved : undefined
  }
  const entry = typefaceCache.get(bold ? 'asset:fonts/Chinese_bold.ttf' : 'asset:fonts/Chinese.ttf')
  if (!entry || !entry.done) return undefined
  return entry.resolved
}

export const useQueTypeface = (bold: boolean) => {
  const fontValue = useSettingValue('player.lyricFont')
  const key = typefaceKeyOf(fontValue || undefined, bold)
  const [loaded, setLoaded] = useState<{ key: string; face: SkTypeface | null } | null>(() => {
    const cached = getLoadedQueTypeface(fontValue || undefined, bold)
    return cached === undefined ? null : { key, face: cached }
  })
  useEffect(() => {
    let cancelled = false
    const cached = getLoadedQueTypeface(fontValue || undefined, bold)
    if (cached !== undefined) {
      setLoaded({ key, face: cached })
      return
    }
    setLoaded(null)
    void loadQueTypeface(fontValue || undefined, bold).then((face) => {
      if (!cancelled) setLoaded({ key, face })
    })
    return () => {
      cancelled = true
    }
  }, [fontValue, bold, key])
  const typeface = loaded && loaded.key === key ? loaded.face : null
  return { typeface, syntheticBold: bold && !!fontValue }
}

export const useQueTypefacePreload = () => {
  const fontValue = useSettingValue('player.lyricFont')
  useEffect(() => {
    void loadQueTypeface(fontValue || undefined, false)
    void loadQueTypeface(fontValue || undefined, true)
  }, [fontValue])
}
