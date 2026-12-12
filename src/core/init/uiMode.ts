import { getUiMode } from '@/utils/nativeModules/utils'

export default async () => {
  try {
    const mode = await getUiMode()
    global.lx.isCarMode = mode === 3
  } catch (err) {
    global.lx.isCarMode = false
  }
}
