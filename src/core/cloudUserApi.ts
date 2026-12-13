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
  getUserApiScript,
  parseUserApiScriptInfo,
  upsertCloudUserApi,
} from '@/utils/data'
import settingState from '@/store/setting/state'
import { log as writeLog } from '@/utils/log'
import { destroyUserApi, isUserApiRuntimeReady, removeUserApi, setUserApi, setUserApiList, waitUserApiReady } from './userApi'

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

const pickCloudFile = (items: GiteeContentItem[]): GiteeContentItem | null => {
  const files = items.filter(
    (item) => item && item.type === 'file' && typeof item.name === 'string' && /\.js$/i.test(item.name)
  )
  if (!files.length) return null
  files.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))
  return files[0]
}

const cloudFileUrl = (item: GiteeContentItem): string => {
  if (item.download_url) return item.download_url
  const path = (item.path ?? item.name ?? '').split('/').map(encodeURIComponent).join('/')
  return `${CLOUD_USER_API_RAW_BASE}/${path}`
}

const isCloudConfigured = (): boolean => {
  const setting = settingState.setting
  if (setting['common.apiSource'] === CLOUD_USER_API_ID) return true
  if (setting['common.apiSourceMode'] !== 'platform') return false
  return Object.values(setting['common.apiSourceBySource'] ?? {}).includes(CLOUD_USER_API_ID)
}

const removeCloudUserApis = async (keepId?: string): Promise<string[]> => {
  const list = await getUserApiList()
  const ids = list
    .filter((api) => api.origin === 'cloud' && api.id !== keepId)
    .map((api) => api.id)
  if (!ids.length) return []
  await removeUserApi(ids)
  return ids
}

const doSync = async (options: { autoSelect?: boolean } = {}): Promise<CloudSyncResult> => {
  const shouldAutoSelect = Boolean(
    options.autoSelect && !settingState.setting['common.apiSource']
  )
  const shouldLoad = isCloudConfigured() || shouldAutoSelect

  const loadCloudApi = async (changed: boolean): Promise<boolean> => {
    if (!shouldLoad) return false
    if (changed) destroyUserApi(CLOUD_USER_API_ID)
    await setUserApi(CLOUD_USER_API_ID, false)
    try {
      await waitUserApiReady(CLOUD_USER_API_ID, 8000)
      return true
    } catch (error) {
      logWarn(
        `load_failed reason=${error instanceof Error ? error.message : String(error)}`
      )
      return false
    }
  }

  const selectCloudApiIfNeeded = async () => {
    if (!shouldAutoSelect || settingState.setting['common.apiSource']) return
    if (!isUserApiRuntimeReady(CLOUD_USER_API_ID)) {
      try {
        await waitUserApiReady(CLOUD_USER_API_ID, 8000)
      } catch {
        return
      }
    }
    if (settingState.setting['common.apiSource']) return
    const { setApiSource } = require('./apiSource') as typeof import('./apiSource')
    logInfo(`auto_select id=${CLOUD_USER_API_ID}`)
    setApiSource(CLOUD_USER_API_ID)
  }
  try {
    const items = await fetchJson(CLOUD_USER_API_LIST_URL)
    if (!Array.isArray(items)) throw new Error('invalid cloud listing')

    const file = pickCloudFile(items as GiteeContentItem[])
    if (!file) {
      const removed = await removeCloudUserApis()
      if (removed.length) {
        logInfo(`removed_cloud_api ids=${removed.join(',')} reason=cloud_empty`)
        return { action: 'removed' }
      }
      logInfo('cloud_empty local_cloud_api=none')
      return { action: 'unchanged' }
    }

    const list = await getUserApiList()
    const existing = list.find((api) => api.id === CLOUD_USER_API_ID && api.origin === 'cloud')
    const existingScript = existing ? await getUserApiScript(CLOUD_USER_API_ID) : ''
    if (existing && existingScript && file.sha && existing.cloudFileSha === file.sha) {
      const ready = await loadCloudApi(false)
      void selectCloudApiIfNeeded()
      if (ready) logInfo(`sync_checked action=unchanged file=${file.name} sha=${file.sha}`)
      return { action: 'unchanged', id: CLOUD_USER_API_ID, file: file.name }
    }

    const script = (await fetchText(cloudFileUrl(file))).replace(/^﻿/, '')
    if (!parseUserApiScriptInfo(script)) throw new Error('cloud script has no valid header')

    const { changed, isNew } = await upsertCloudUserApi(CLOUD_USER_API_ID, script, file.sha)
    setUserApiList(await getUserApiList())

    await loadCloudApi(changed)
    void selectCloudApiIfNeeded()

    const stale = await removeCloudUserApis(CLOUD_USER_API_ID)
    if (stale.length) logInfo(`removed_stale_cloud_api ids=${stale.join(',')}`)

    logInfo(
      `sync_done action=${changed ? (isNew ? 'installed' : 'updated') : 'unchanged'} ` +
        `file=${file.name} size=${script.length} sha=${file.sha ?? '-'}`
    )
    return {
      action: changed ? (isNew ? 'installed' : 'updated') : 'unchanged',
      id: CLOUD_USER_API_ID,
      file: file.name,
    }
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
