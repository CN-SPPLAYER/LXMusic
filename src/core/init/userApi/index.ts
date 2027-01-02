import { Alert } from 'react-native'
import {
  type InitParams,
  onScriptAction,
  sendAction,
  supportsMultiUserApi,
  type ResponseParams,
  type UpdateInfoParams,
  type RequestParams,
} from '@/utils/nativeModules/userApi'
import {
  destroyUserApi,
  log,
  registerUserApiRuntime,
  rejectUserApiRuntime,
  setUserApi,
  setUserApiIgnoredUpdate,
  setUserApiList,
  setUserApiStatus,
  updateUserApiSourceUrl,
  updateUserApisFromUrls,
  type UserApiAdapter,
  type UserApiRuntimeApis,
} from '@/core/userApi'
import { state as userApiState } from '@/store/userApi'
import BackgroundTimer from 'react-native-background-timer'
import { fetchData } from './request'
import { getUserApiList, migrateLegacyBuiltinUserApi } from '@/utils/data'
import { updateSetting } from '@/core/common'
import {
  CLOUD_USER_API_ID,
  LEGACY_BUILTIN_USER_API_ID,
} from '@/config/cloudUserApi'
import { initCloudUserApiSync } from '@/core/cloudUserApi'
import { tipDialog, toast } from '@/utils/tools'
import settingState from '@/store/setting/state'
import { extractQmcMeta } from '@/core/qmc'

const getUpdateAlertSignature = (apiId: string, update: UpdateInfoParams) =>
  `${apiId}\n${update.name || ''}\n${update.log || ''}\n${update.updateUrl || ''}`

const requestId = () => `request__${Math.random().toString().substring(2)}`

const showUpdateAlert = (apiId: string, { name, log: updateLog, updateUrl }: UpdateInfoParams) => {
  if (updateUrl && !userApiState.list.find((api) => api.id === apiId)?.sourceUrl) {
    void updateUserApiSourceUrl(apiId, updateUrl).catch(() => {})
  }
  if (!name && !updateLog) return
  const message =
    `${global.i18n.t('user_api_update_alert', { name: name || apiId })}\n${updateLog || ''}`.trim()
  if (!message) return
  const signature = getUpdateAlertSignature(apiId, { name, log: updateLog, updateUrl })
  if (userApiState.list.find((api) => api.id === apiId)?.ignoredUpdateSignature === signature)
    return
  const buttons = [
    { text: global.i18n.t('close') },
    {
      text: global.i18n.t('version_btn_ignore'),
      onPress: () => void setUserApiIgnoredUpdate(apiId, signature),
    },
    {
      text: global.i18n.t('user_api_btn_auto_update'),
      onPress: () => {
        void (async () => {
          try {
            const api = userApiState.list.find((item) => item.id === apiId)
            if (!api?.sourceUrl && updateUrl) await updateUserApiSourceUrl(apiId, updateUrl)
            const { results } = await updateUserApisFromUrls([apiId])
            const result = results[0]
            if (!result) return
            if (result.status === 'updated') {
              toast(global.i18n.t('user_api_update_done', { name: result.name }))
            } else if (result.status === 'unchanged') {
              toast(global.i18n.t('user_api_update_unchanged'))
            } else if (result.status === 'failed') {
              toast(`${global.i18n.t('user_api_update_failed')}: ${result.message ?? ''}`)
            } else {
              toast(global.i18n.t('user_api_update_no_url'))
            }
          } catch (error) {
            toast(
              `${global.i18n.t('user_api_update_failed')}: ${
                error instanceof Error ? error.message : String(error)
              }`
            )
          }
        })()
      },
    },
  ]
  Alert.alert('', message, buttons)
}

export default async (setting: LX.AppSetting) => {
  const userApiRequestMap = new Map<
    string,
    {
      apiId: string
      resolve: (value: ResponseParams['result']) => void
      reject: (error: Error) => void
      timeout: number
    }
  >()
  const scriptRequestMap = new Map<string, { abort: () => void }>()

  const cancelRequest = (requestKey: string) => {
    const target = scriptRequestMap.get(requestKey)
    if (!target) return
    scriptRequestMap.delete(requestKey)
    target.abort()
  }

  const sendScriptRequest = (
    apiId: string,
    requestKey: string,
    url: string,
    options: RequestParams['options']
  ) => {
    const request = fetchData(url, options)
    request.request
      .then(
        (response: {
          headers: Record<string, string>
          body: unknown
          statusCode: number
          statusMessage: string
          url: string
          ok: boolean
        }) => {
          return sendAction(apiId, 'response', { error: null, requestKey, response })
        }
      )
      .catch((error: Error) => {
        return sendAction(apiId, 'response', { error: error.message, requestKey, response: null })
      })
      .finally(() => scriptRequestMap.delete(requestKey))
    scriptRequestMap.set(requestKey, { abort: request.abort })
  }

  const sendUserApiRequest = (
    apiId: string,
    data: LX.UserApi.UserApiRequestParams
  ): Promise<ResponseParams['result']> => {
    return new Promise<ResponseParams['result']>((resolve, reject) => {
      userApiRequestMap.set(data.requestKey, {
        apiId,
        resolve,
        reject,
        timeout: BackgroundTimer.setTimeout(() => {
          const target = userApiRequestMap.get(data.requestKey)
          if (!target) return
          userApiRequestMap.delete(data.requestKey)
          sendAction(target.apiId, 'cancelRequest', { requestKey: data.requestKey })
          target.reject(new Error('request timeout'))
        }, 20_000),
      })
      sendAction(apiId, 'request', data)
    })
  }

  const cancelUserApiRequest = (requestKey: string) => {
    const target = userApiRequestMap.get(requestKey)
    if (!target) return
    userApiRequestMap.delete(requestKey)
    BackgroundTimer.clearTimeout(target.timeout)
    sendAction(target.apiId, 'cancelRequest', { requestKey })
    target.reject(new Error('cancelled'))
  }

  const handleUserApiResponse = ({ status, result, requestKey, errorMessage }: ResponseParams) => {
    const target = userApiRequestMap.get(requestKey)
    if (!target) return
    userApiRequestMap.delete(requestKey)
    BackgroundTimer.clearTimeout(target.timeout)
    if (status) target.resolve(result)
    else target.reject(new Error(errorMessage ?? 'failed'))
  }

  const createAdapter = (
    apiId: string,
    source: LX.Source,
    actions: LX.UserApi.UserApiSourceInfoActions[]
  ): UserApiAdapter => {
    const adapter: UserApiAdapter = {}
    if (actions.includes('musicUrl')) {
      adapter.getMusicUrl = (songInfo, quality) => {
        const requestKey = requestId()
        return {
          canceleFn() {
            cancelUserApiRequest(requestKey)
          },
          promise: sendUserApiRequest(apiId, {
            requestKey,
            data: { source, action: 'musicUrl', info: { type: quality, musicInfo: songInfo } },
          }).then((response: unknown) => {
            if (!response || typeof response !== 'object' || !('data' in response)) {
              throw new Error('invalid plugin response')
            }
            const data = response.data
            if (
              !data ||
              typeof data !== 'object' ||
              !('url' in data) ||
              typeof data.url !== 'string'
            ) {
              throw new Error('invalid plugin URL response')
            }
            const extra =
              'extra' in data && data.extra && typeof data.extra === 'object' ? data.extra : null
            const qualityValue = extra && 'quality' in extra ? extra.quality : undefined
            const declared =
              typeof qualityValue === 'object' && qualityValue && 'type' in qualityValue
                ? qualityValue.type
                : qualityValue
            const qmcMeta = extractQmcMeta(response) ?? extractQmcMeta(data)
            return {
              type: (typeof declared === 'string' ? declared : quality) as LX.Quality,
              url: data.url,
              isQualityFallback: typeof declared !== 'string',
              ekey: qmcMeta?.ekey,
              format: qmcMeta?.format || undefined,
            }
          }),
        }
      }
    }
    if (actions.includes('lyric')) {
      adapter.getLyric = (songInfo) => {
        const requestKey = requestId()
        return {
          canceleFn() {
            cancelUserApiRequest(requestKey)
          },
          promise: sendUserApiRequest(apiId, {
            requestKey,
            data: { source, action: 'lyric', info: { musicInfo: songInfo } },
          }).then((response: unknown) => {
            if (!response || typeof response !== 'object' || !('data' in response)) {
              throw new Error('invalid plugin lyric response')
            }
            return response.data
          }),
        }
      }
    }
    if (actions.includes('pic')) {
      adapter.getPic = (songInfo) => {
        const requestKey = requestId()
        return {
          canceleFn() {
            cancelUserApiRequest(requestKey)
          },
          promise: sendUserApiRequest(apiId, {
            requestKey,
            data: { source, action: 'pic', info: { musicInfo: songInfo } },
          }).then((response: unknown) => {
            if (!response || typeof response !== 'object' || !('data' in response)) {
              throw new Error('invalid plugin picture response')
            }
            return response.data
          }),
        }
      }
    }
    return adapter
  }

  const handleStateChange = (apiId: string, { status, errorMessage, info }: InitParams) => {
    if (apiId === settingState.setting['common.apiSource']) setUserApiStatus(status, errorMessage)
    if (!status || !info?.sources) {
      rejectUserApiRuntime(apiId, new Error(errorMessage || 'plugin initialization failed'))
      if (errorMessage && apiId === settingState.setting['common.apiSource']) {
        void tipDialog({
          message: `${global.i18n.t('user_api__init_failed_alert', { name: info?.name || apiId })}\n${errorMessage}`,
          btnText: global.i18n.t('ok'),
        })
      }
      if (apiId !== settingState.setting['common.apiSource']) {
        log.warn(
          `ACCOUNT user_api_init_failed name=${info?.name || apiId} reason=unknown action=fallback_to_default`,
          errorMessage
        )
      }
      return
    }

    const apis: UserApiRuntimeApis = {}
    const qualityList: LX.QualityList = {}
    for (const [source, sourceInfo] of Object.entries(info.sources)) {
      if (sourceInfo.type !== 'music') continue
      apis[source as LX.Source] = createAdapter(apiId, source as LX.Source, sourceInfo.actions)
      qualityList[source as LX.Source] = sourceInfo.qualitys
    }
    registerUserApiRuntime(apiId, apis, qualityList)
    global.state_event.apiSourceUpdated(apiId)
  }

  onScriptAction((event) => {
    switch (event.action) {
      case 'init':
        handleStateChange(event.apiId, event.data)
        break
      case 'response':
        handleUserApiResponse(event.data)
        break
      case 'request':
        sendScriptRequest(event.apiId, event.data.requestKey, event.data.url, event.data.options)
        break
      case 'cancelRequest':
        cancelRequest(event.data)
        break
      case 'showUpdateAlert':
        void showUpdateAlert(event.apiId, event.data)
        break
      case 'log':
        break
    }
  })

  const { hadLegacy, migratedToCloud } = await migrateLegacyBuiltinUserApi(
    LEGACY_BUILTIN_USER_API_ID,
    CLOUD_USER_API_ID
  )
  if (hadLegacy) {
    const patch: Partial<LX.AppSetting> = {}
    if (setting['common.apiSource'] === LEGACY_BUILTIN_USER_API_ID) {
      patch['common.apiSource'] = migratedToCloud ? CLOUD_USER_API_ID : ''
    }
    const bySource = setting['common.apiSourceBySource'] ?? {}
    const nextBySource = { ...bySource } as Record<string, string>
    let pinnedChanged = false
    for (const [source, id] of Object.entries(bySource)) {
      if (id === LEGACY_BUILTIN_USER_API_ID) {
        nextBySource[source] = migratedToCloud ? CLOUD_USER_API_ID : ''
        pinnedChanged = true
      }
    }
    if (pinnedChanged) {
      patch['common.apiSourceBySource'] = nextBySource as LX.AppSetting['common.apiSourceBySource']
    }
    if (Object.keys(patch).length) {
      Object.assign(setting, patch)
      updateSetting(patch)
    }
    log.warn(
      `ACCOUNT legacy_builtin_user_api_migrated to=${migratedToCloud ? CLOUD_USER_API_ID : 'none'}`
    )
  }

  const list = await getUserApiList()
  setUserApiList(list)
  const autoIds = list.filter((api) => api.autoUpdate && api.sourceUrl).map((api) => api.id)
  if (autoIds.length) {
    void updateUserApisFromUrls(autoIds)
      .then(({ summary }) => {
        if (summary.updated > 0) log.info(`user_api auto update: ${summary.updated} updated`)
      })
      .catch(() => {})
  }

  const configuredSource = setting['common.apiSource']
  const configuredSourceMissing =
    /^user_api/.test(configuredSource) && !list.some((api) => api.id === configuredSource)
  if (configuredSourceMissing) {
    log.warn(`ACCOUNT api_source_missing id=${configuredSource} action=fallback_sdk`)
    setting['common.apiSource'] = ''
    updateSetting({ 'common.apiSource': '' })
  }

  const disabledIds = new Set(setting['common.disabledUserApis'] ?? [])
  for (const id of disabledIds) destroyUserApi(id)
  const cloudIds = new Set(
    list.filter((api) => api.origin === 'cloud' && !disabledIds.has(api.id)).map((api) => api.id)
  )
  if (disabledIds.has(setting['common.apiSource'])) {
    const fallbackId = Array.from(cloudIds)[0] ?? ''
    log.warn(
      `ACCOUNT api_source_disabled id=${setting['common.apiSource']} action=fallback_to=${fallbackId || 'none'}`
    )
    setting['common.apiSource'] = fallbackId
    updateSetting({ 'common.apiSource': fallbackId })
  }
  const pinnedBySource = setting['common.apiSourceBySource'] ?? {}
  const nextPinnedBySource = { ...pinnedBySource } as Record<string, string>
  let disabledPinnedChanged = false
  for (const [source, id] of Object.entries(pinnedBySource)) {
    if (id && disabledIds.has(id)) {
      delete nextPinnedBySource[source]
      disabledPinnedChanged = true
    }
  }
  if (disabledPinnedChanged) {
    setting['common.apiSourceBySource'] =
      nextPinnedBySource as LX.AppSetting['common.apiSourceBySource']
    updateSetting({ 'common.apiSourceBySource': setting['common.apiSourceBySource'] })
  }
  const configuredApiIds = new Set<string>([setting['common.apiSource']])
  if (setting['common.apiSourceMode'] === 'platform') {
    if (supportsMultiUserApi) {
      for (const apiId of Object.values(setting['common.apiSourceBySource'])) {
        if (apiId) configuredApiIds.add(apiId)
      }
    } else {
      log.warn('ACCOUNT user_api_downgraded reason=unsupported fallback=single_plugin_mode')
    }
  }
  const pluginsToLoad = list.filter(
    (api) => configuredApiIds.has(api.id) || (supportsMultiUserApi && cloudIds.has(api.id))
  )
  void Promise.allSettled(pluginsToLoad.map((api) => setUserApi(api.id, false)))

  initCloudUserApiSync()
}
