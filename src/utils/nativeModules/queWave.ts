import { NativeEventEmitter, NativeModules } from 'react-native'

const QueWaveModule = NativeModules.QueWaveModule

export const isQueWaveSupported = () => !!QueWaveModule

export const startQueWave = async (sessionId: number, bands: number): Promise<boolean> => {
  if (!QueWaveModule) throw new Error('QueWaveModule unavailable')
  return QueWaveModule.start(sessionId, bands)
}

export const stopQueWave = async (): Promise<void> => {
  if (!QueWaveModule) return
  try {
    await QueWaveModule.stop()
  } catch {}
}

export const queWaveEmitter = QueWaveModule ? new NativeEventEmitter(QueWaveModule) : null

let waveRefCount = 0
let activeSessionId = 0
let activeBands = 0
let waveToken = 0

export const acquireQueWave = async (sessionId: number, bands: number): Promise<void> => {
  waveRefCount++
  if (activeSessionId === sessionId && activeBands === bands) return
  activeSessionId = sessionId
  activeBands = bands
  const token = ++waveToken
  try {
    await startQueWave(sessionId, bands)
  } catch {}
  if (token !== waveToken && waveRefCount === 0) void stopQueWave()
}

export const releaseQueWave = (): void => {
  waveRefCount = Math.max(0, waveRefCount - 1)
  if (waveRefCount > 0) return
  activeSessionId = 0
  activeBands = 0
  waveToken++
  void stopQueWave()
}
