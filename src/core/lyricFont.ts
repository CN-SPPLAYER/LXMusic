import { copyFile, existsFile, mkdir, privateStorageDirectoryPath, unlink } from '@/utils/fs'
import { registerFont } from '@/utils/nativeModules/font'
import { setDesktopLyricTypeface } from '@/core/desktopLyric'
import settingState from '@/store/setting/state'
import { useSettingValue } from '@/store/setting/hook'

export const LYRIC_FONT_FAMILY = 'lx_lyric_font'
export const LYRIC_FONT_DIR = `${privateStorageDirectoryPath}/fonts`

const FONT_EXTENSIONS = ['ttf', 'otf']

const isSupportedFontFile = (filePath: string): boolean => {
  const ext = filePath.toLowerCase().split('.').pop() || ''
  return FONT_EXTENSIONS.includes(ext)
}

export const resolveLyricFontPath = (value: string | undefined): string => {
  if (!value) return ''
  if (value.startsWith('file://')) return value.slice(7)
  return `${LYRIC_FONT_DIR}/${value}`
}

export const useLyricFontFamily = () => {
  const value = useSettingValue('player.lyricFont')
  return value ? LYRIC_FONT_FAMILY : 'Chinese'
}

export const useLyricFontPath = () => {
  const value = useSettingValue('player.lyricFont')
  return value ? resolveLyricFontPath(value) : ''
}

export const applyLyricFont = async (): Promise<void> => {
  const path = resolveLyricFontPath(settingState.setting['player.lyricFont'])
  const exists = path ? await existsFile(path) : false
  if (exists) {
    try {
      await registerFont(LYRIC_FONT_FAMILY, path)
    } catch {}
  }
  if (!isDesktopLyricVisible()) return
  await setDesktopLyricTypeface(exists ? path : 'asset://fonts/Chinese.ttf')
}

export const isDesktopLyricVisible = (): boolean =>
  Boolean(settingState.setting['desktopLyric.enable'])

export const copyLyricFont = async (srcPath: string): Promise<{ path: string; name: string }> => {
  if (!isSupportedFontFile(srcPath)) throw new Error('仅支持 ttf / otf 字体文件')
  if (!(await existsFile(srcPath))) throw new Error('字体文件不存在')
  await mkdir(LYRIC_FONT_DIR)
  const ext = srcPath.toLowerCase().split('.').pop() || 'ttf'
  const fileName = `lyric_${Date.now()}.${ext}`
  const targetPath = `${LYRIC_FONT_DIR}/${fileName}`
  await copyFile(srcPath, targetPath)
  const name = (srcPath.split('/').pop() || 'custom').replace(/\.[^.]+$/, '')
  return { path: fileName, name }
}

export const removeLyricFont = async (): Promise<void> => {
  const current = resolveLyricFontPath(settingState.setting['player.lyricFont'])
  if (current) await unlink(current).catch(() => {})
}
