import { AppState } from 'react-native'
import BackgroundTimer from 'react-native-background-timer'

import {
  CLOUD_USER_API_CHECK_INTERVAL,
  CLOUD_USER_API_ID,
  CLOUD_USER_API_LIST_URL,
  CLOUD_USER_API_MIN_INTERVAL,
  CLOUD_USER_API_RAW_BASE,
  CLOUD_USER_API_REQUEST_TIMEOUT,
  CLOUD_USER_API_RETRY_DELAYS,
  CLOUD_USER_API_STARTUP_DELAY,
} from '@/config/cloudUserApi'
import {
  getUserApiList,
  parseUserApiScriptInfo,
  upsertCloudUserApi,
} from '@/utils/data'
import settingState from '@/store/setting/state'
import { log as writeLog } from '@/utils/log'
import {
  destroyUserApi,
  isCloudUserApiId,
  isUserApiRuntimeReady,
  removeUserApi,
  setUserApi,
  setUserApiList,
  waitUserApiReady,
} from './userApi'
import { state as userApiState } from '@/store/userApi'

export type CloudSyncResult = {
  action: 'installed' | 'updated' | 'unchanged' | 'removed' | 'skipped' | 'failed'
  id?: string
  file?: string
  error?: string
}

type GiteeContentItem = {
  type?: string
  name?: string
  path?: string
  sha?: string
  download_url?: string | null
}

let inFlight: Promise<CloudSyncResult> | null = null
let lastAttemptAt = 0
let schedulerStarted = false

const logInfo = (message: string) => {
  console.log(`[CLOUD_API] ${message}`)
}
const logWarn = (message: string, ...params: unknown[]) => {
  console.warn(`[CLOUD_API] ${message}`, ...params)
  writeLog.warn('[CLOUD_API] ', message, ...params)
}

const fetchWithTimeout = async (url: string): Promise<Response> => {
  const controller = new AbortController()
  const timer = BackgroundTimer.setTimeout(() => controller.abort(), CLOUD_USER_API_REQUEST_TIMEOUT)
  try {
    return await fetch(url, {
      headers: {
        Accept: 'application/json, text/plain, */*',
        'User-Agent': 'luoxue-music-mobile',
      },
      signal: controller.signal,
    })
  } finally {
    BackgroundTimer.clearTimeout(timer)
  }
}

const fetchJson = async (url: string): Promise<unknown> => {
  const res = await fetchWithTimeout(url)
  if (!res.ok) throw new Error(`http ${res.status}`)
  return res.json()
}

const fetchText = async (url: string): Promise<string> => {
  const res = await fetchWithTimeout(url)
  if (!res.ok) throw new Error(`http ${res.status}`)
  return res.text()
}

const pickCloudFiles = (items: GiteeContentItem[]): GiteeContentItem[] => {
  const files = items.filter(
    (item) => item && item.type === 'file' && typeof item.name === 'string' && /\.js$/i.test(item.name)
  )
  return files.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))
}

const hashFileKey = (value: string): string => {
  let hash = 0x811c9dc5
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(36)
}

const cloudIdForIndex = (index: number, file: GiteeContentItem): string => {
  if (index === 0) return CLOUD_USER_API_ID
  return `${CLOUD_USER_API_ID}_${hashFileKey(file.path || file.name || String(index))}`
}

const cloudFileUrl = (item: GiteeContentItem): string => {
  if (item.download_url) return item.download_url
  const path = (item.path ?? item.name ?? '').split('/').map(encodeURIComponent).join('/')
  return `${CLOUD_USER_API_RAW_BASE}/${path}`
}

const isCloudConfigured = (): boolean => {
  const setting = settingState.setting
  const disabled = new Set(setting['common.disabledUserApis'] ?? [])
  if (userApiState.list.some((api) => api.origin === 'cloud' && !disabled.has(api.id))) return true
  if (isCloudUserApiId(setting['common.apiSource'])) return true
  if (setting['common.apiSourceMode'] !== 'platform') return false
  return Object.values(setting['common.apiSourceBySource'] ?? {}).some((id) =>
    isCloudUserApiId(id || '')
  )
}

const removeCloudUserApis = async (keepIds?: string[]): Promise<string[]> => {
  const list = await getUserApiList()
  const ids = list
    .filter((api) => api.origin === 'cloud' && (!keepIds || !keepIds.includes(api.id)))
    .map((api) => api.id)
  if (!ids.length) return []
  await removeUserApi(ids)
  return ids
}

const loadCloudRuntimes = async (ids: string[]): Promise<void> => {
  await Promise.allSettled(
    ids.map(async (id) => {
      await setUserApi(id, false)
      await waitUserApiReady(id, 8000)
    })
  )
}

const doSync = async (options: { autoSelect?: boolean } = {}): Promise<CloudSyncResult> => {
  const disabledIds = new Set(settingState.setting['common.disabledUserApis'] ?? [])
  const shouldAutoSelect = Boolean(
    options.autoSelect && !settingState.setting['common.apiSource']
  )
  const shouldLoad = isCloudConfigured() || shouldAutoSelect

  const selectCloudApiIfNeeded = async (preferredId?: string) => {
    if (!shouldAutoSelect || settingState.setting['common.apiSource'] || !preferredId) return
    if (!isUserApiRuntimeReady(preferredId)) {
      try {
        await waitUserApiReady(preferredId, 8000)
      } catch {
        return
      }
    }
    if (settingState.setting['common.apiSource']) return
    const { setApiSource } = require('./apiSource') as typeof import('./apiSource')
    logInfo(`auto_select id=${preferredId}`)
    setApiSource(preferredId)
  }

  try {
    const items = await fetchJson(CLOUD_USER_API_LIST_URL)
    if (!Array.isArray(items)) throw new Error('invalid cloud listing')

    const files = pickCloudFiles(items as GiteeContentItem[])
    if (!files.length) {
      const removed = await removeCloudUserApis()
      if (removed.length) {
        logInfo(`removed_cloud_api ids=${removed.join(',')} reason=cloud_empty`)
        return { action: 'removed' }
      }
      logInfo('cloud_empty local_cloud_api=none')
      return { action: 'unchanged' }
    }

    const keepIds = files.map((file, index) => cloudIdForIndex(index, file))
    const list = await getUserApiList()
    let anyInstalled = false
    let anyUpdated = false

    const downloads = files.map((file, index) => {
      const id = keepIds[index]
      const existing = list.find((api) => api.id === id && api.origin === 'cloud')
      if (existing && existing.cloudFileSha && file.sha && existing.cloudFileSha === file.sha) {
        return Promise.resolve({ index, file, script: null as string | null })
      }
      return fetchText(cloudFileUrl(file))
        .then((raw) => ({ index, file, script: raw.replace(/^\uFEFF/, '') }))
        .catch((error) => {
          logWarn(
            `download_failed file=${file.name} reason=${error instanceof Error ? error.message : String(error)}`
          )
          return { index, file, script: null as string | null }
        })
    })

    const results = await Promise.all(downloads)
    for (const { index, file, script } of results) {
      if (script == null) continue
      if (!parseUserApiScriptInfo(script)) {
        logWarn(`skip_invalid_script file=${file.name}`)
        continue
      }
      const id = keepIds[index]
      const { changed, isNew } = await upsertCloudUserApi(id, script, file.sha)
      if (changed && isUserApiRuntimeReady(id)) destroyUserApi(id)
      if (changed && isNew) anyInstalled = true
      else if (changed) anyUpdated = true
      logInfo(
        `upsert_cloud file=${file.name} id=${id} action=${changed ? (isNew ? 'installed' : 'updated') : 'unchanged'} size=${script.length}`
      )
    }
    setUserApiList(await getUserApiList())

    if (shouldLoad) await loadCloudRuntimes(keepIds.filter((id) => !disabledIds.has(id)))
    void selectCloudApiIfNeeded(keepIds.find((id) => !disabledIds.has(id)))

    const stale = await removeCloudUserApis(keepIds)
    if (stale.length) logInfo(`removed_stale_cloud_api ids=${stale.join(',')}`)

    const action = anyInstalled ? 'installed' : anyUpdated ? 'updated' : 'unchanged'
    logInfo(`sync_done action=${action} count=${files.length} primary=${files[0]?.name ?? '-'}`)
    return { action, id: keepIds[0], file: files[0]?.name }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    logWarn(`sync_failed reason=${message}`)
    return { action: 'failed', error: message }
  }
}

export const syncCloudUserApi = (options: {
  force?: boolean
  autoSelect?: boolean
} = {}): Promise<CloudSyncResult> => {
  if (inFlight) return inFlight
  const now = Date.now()
  if (!options.force && now - lastAttemptAt < CLOUD_USER_API_MIN_INTERVAL) {
    return Promise.resolve({ action: 'skipped' })
  }
  lastAttemptAt = now
  const task = doSync(options).finally(() => {
    inFlight = null
  })
  inFlight = task
  return task
}

export const initCloudUserApiSync = () => {
  if (schedulerStarted) return
  schedulerStarted = true

  const ensureConfigured = (attempt: number) => {
    void syncCloudUserApi({ force: true, autoSelect: true }).then(() => {
      if (isCloudConfigured()) return
      if (attempt >= CLOUD_USER_API_RETRY_DELAYS.length) return
      BackgroundTimer.setTimeout(
        () => ensureConfigured(attempt + 1),
        CLOUD_USER_API_RETRY_DELAYS[attempt]
      )
    })
  }

  BackgroundTimer.setTimeout(() => {
    ensureConfigured(0)
  }, CLOUD_USER_API_STARTUP_DELAY)

  BackgroundTimer.setInterval(() => {
    void syncCloudUserApi()
  }, CLOUD_USER_API_CHECK_INTERVAL)

  AppState.addEventListener('change', (state) => {
    if (state === 'active') void syncCloudUserApi()
  })
}
