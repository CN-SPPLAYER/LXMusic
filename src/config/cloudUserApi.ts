
export const CLOUD_USER_API_ID = 'user_api_cloud'

export const LEGACY_BUILTIN_USER_API_ID = 'user_api_builtin_chiyan'

export const CLOUD_USER_API_REPO = {
  owner: 'xiangjiao780',
  repo: 'ame',
  branch: 'master',
  path: '音源',
} as const

const { owner, repo, branch, path } = CLOUD_USER_API_REPO

export const CLOUD_USER_API_LIST_URL =
  `https://gitee.com/api/v5/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}` +
  `?ref=${encodeURIComponent(branch)}`

export const CLOUD_USER_API_RAW_BASE = `https://gitee.com/${owner}/${repo}/raw/${branch}`

export const CLOUD_USER_API_CHECK_INTERVAL = 6 * 60 * 60 * 1000
export const CLOUD_USER_API_MIN_INTERVAL = 30 * 60 * 1000
export const CLOUD_USER_API_STARTUP_DELAY = 3000
export const CLOUD_USER_API_RETRY_DELAYS = [15_000, 60_000, 180_000]
export const CLOUD_USER_API_REQUEST_TIMEOUT = 15_000
