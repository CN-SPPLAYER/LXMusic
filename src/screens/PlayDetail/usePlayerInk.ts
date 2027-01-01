import { useTheme } from '@/store/theme/hook'
import usePlainBlurBackground from './usePlainBlurBackground'
import { usePlayDetailInk } from './PlayDetailInkContext'

const INK_ON_DARK = '#ffffff'

export default function usePlayerInk(): string | undefined {
  const isPlainBlurBackground = usePlainBlurBackground()
  const { darkInkAvailable } = usePlayDetailInk()
  if (isPlainBlurBackground) return undefined
  return darkInkAvailable ? INK_ON_DARK : undefined
}

export const usePlayerForeground = (): string => {
  const theme = useTheme()
  const ink = usePlayerInk()
  return ink ?? (theme.isDark ? theme['c-font'] : theme['c-primary'])
}
