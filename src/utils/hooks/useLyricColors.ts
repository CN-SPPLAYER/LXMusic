import { useMemo } from 'react'
import usePlayerInk from '@/screens/PlayDetail/usePlayerInk'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { luminance, parseColor, toCssRgba } from '@/utils/color'

export interface LyricColors {
  active: string
  inactive: string
  activeTranslation: string
  inactiveTranslation: string
  wordUnplayed: string
}

const isTooLightForLightBg = (color: string): boolean => luminance(parseColor(color)) > 0.72

export default function useLyricColors(): LyricColors | null {
  const ink = usePlayerInk()
  const theme = useTheme()
  const customPlayed = useSettingValue('player.wordLyricPlayedColor')
  const customUnplay = useSettingValue('player.wordLyricUnplayColor')
  const inkColor = ink ?? theme['c-font']
  return useMemo(() => {
    const rgb = parseColor(inkColor)
    const isLightText = luminance(rgb) > 0.5
    const rgba = (alpha: number) => toCssRgba(rgb, alpha)
    const active = customPlayed || '#ef6976'
    const customUnplayAllowed =
      Boolean(customUnplay) && (isLightText || !isTooLightForLightBg(customUnplay))
    return {
      active,
      inactive: rgba(isLightText ? 0.46 : 0.44),
      activeTranslation: customPlayed || rgba(isLightText ? 0.78 : 0.72),
      inactiveTranslation: rgba(isLightText ? 0.42 : 0.36),
      wordUnplayed: customUnplayAllowed ? customUnplay : rgba(isLightText ? 0.34 : 0.3),
    }
  }, [inkColor, customPlayed, customUnplay])
}
