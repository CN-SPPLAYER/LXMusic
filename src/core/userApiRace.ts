import type { UserApiAdapter } from './userApi'

export interface MusicUrlResult {
  type: string
  url: string
  isQualityFallback: boolean
  ekey?: string
  format?: string
}

interface Candidate {
  adapter: UserApiAdapter
  songInfo: LX.Music.MusicInfo
  quality: string
}

export interface RacePlanInput {
  apiSource: string
  apiSourceMode: 'global' | 'platform'
  apiSourceBySource: Partial<Record<LX.OnlineSource, string>>
  disabledUserApis: string[]
  cloudApiIds: string[]
}

export const planRaceUserApiIds = (
  source: LX.OnlineSource,
  input: RacePlanInput
): string[] => {
  const disabled = new Set(input.disabledUserApis ?? [])
  if (input.apiSourceMode === 'platform') {
    const configured = input.apiSourceBySource?.[source] || input.apiSource
    return configured && !disabled.has(configured) ? [configured] : []
  }
  const globalId = input.apiSource
  if (globalId && !input.cloudApiIds.includes(globalId)) {
    return disabled.has(globalId) ? [] : [globalId]
  }
  return input.cloudApiIds.filter((id) => !disabled.has(id))
}

export const raceUserApiMusicUrl = (
  candidates: Candidate[]
): Promise<MusicUrlResult> => {
  return new Promise((resolve, reject) => {
    if (!candidates.length) {
      reject(new Error('no available music url source'))
      return
    }
    let settled = false
    let remaining = candidates.length
    let lastError: unknown = new Error('all music url sources failed')
    const requests = candidates.map(({ adapter, songInfo, quality }) => {
      try {
        return adapter.getMusicUrl!(songInfo, quality as LX.Quality)
      } catch (error) {
        lastError = error
        remaining--
        return null
      }
    })
    if (remaining === 0) {
      settled = true
      reject(lastError instanceof Error ? lastError : new Error('all music url sources failed'))
      return
    }
    const cancelOthers = () => {
      for (const request of requests) request?.canceleFn()
    }
    const failOne = (error: unknown) => {
      if (settled) return
      lastError = error
      remaining--
      if (remaining <= 0) {
        settled = true
        reject(lastError instanceof Error ? lastError : new Error('all music url sources failed'))
      }
    }
    for (const request of requests) {
      if (!request) continue
      request.promise.then(
        (result) => {
          if (settled) return
          if (!result || typeof result.url !== 'string' || result.url.length < 10) {
            failOne(new Error('invalid plugin URL response'))
            return
          }
          settled = true
          cancelOthers()
          resolve(result as MusicUrlResult)
        },
        failOne
      )
    }
  })
}
