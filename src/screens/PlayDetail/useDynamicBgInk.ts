import usePlainBlurBackground from './usePlainBlurBackground'
import { usePlayDetailInk } from './PlayDetailInkContext'

const INK_ON_DARK = '#ffffff'

export default function useDynamicBgInk(_at = 0.7): string | undefined {
  const isPlainBlurBackground = usePlainBlurBackground()
  const { darkInkAvailable } = usePlayDetailInk()
  return isPlainBlurBackground || !darkInkAvailable ? undefined : INK_ON_DARK
}
