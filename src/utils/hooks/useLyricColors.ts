import { useMemo } from 'react'
import usePlayerInk from '@/screens/PlayDetail/usePlayerInk'
import { useSettingValue } from '@/store/setting/hook'
import { luminance, parseColor, toCssRgba } from '@/utils/color'

export interface LyricColors {
  active: string
  inactive: string
  activeTranslation: string
  inactiveTranslation: string
  wordUnplayed: string
}

export default function useLyricColors(): LyricColors | null {
  const ink = usePlayerInk()
  const customPlayed = useSettingValue('player.wordLyricPlayedColor')
  const customUnplay = useSettingValue('player.wordLyricUnplayColor')
  return useMemo(() => {
    if (!ink) {
      if (!customPlayed && !customUnplay) return null
      return {
        active: customPlayed || '#08e664',
        inactive: 'rgba(255,255,255,0.7)',
        activeTranslation: customPlayed || '#08e664',
        inactiveTranslation: 'rgba(255,255,255,0.6)',
        wordUnplayed: customUnplay || 'rgba(255,255,255,0.45)',
      }
    }
    const rgb = parseColor(ink)
    const isLightText = luminance(rgb) > 0.5
    const rgba = (alpha: number) => toCssRgba(rgb, alpha)
    return {
      active: customPlayed || '#ef6976',
      inactive: rgba(isLightText ? 0.46 : 0.44),
      activeTranslation: customPlayed || rgba(isLightText ? 0.78 : 0.72),
      inactiveTranslation: rgba(isLightText ? 0.42 : 0.36),
      wordUnplayed: customUnplay || rgba(isLightText ? 0.34 : 0.3),
    }
  }, [ink, customPlayed, customUnplay])
}
