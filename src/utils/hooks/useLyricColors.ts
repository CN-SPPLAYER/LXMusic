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
        activeTranslation: 'rgba(255,255,255,0.8)',
        inactiveTranslation: 'rgba(255,255,255,0.6)',
        wordUnplayed: customUnplay || 'rgba(255,255,255,0.45)',
      }
    }
    const rgb = parseColor(ink)
    const isLightText = luminance(rgb) > 0.5
    const rgba = (alpha: number) => toCssRgba(rgb, alpha)
    return {
      active: customPlayed || ink,
      inactive: rgba(isLightText ? 0.8 : 0.74),
      activeTranslation: rgba(isLightText ? 0.82 : 0.76),
      inactiveTranslation: rgba(isLightText ? 0.62 : 0.56),
      wordUnplayed: customUnplay || rgba(isLightText ? 0.44 : 0.38),
    }
  }, [ink, customPlayed, customUnplay])
}
