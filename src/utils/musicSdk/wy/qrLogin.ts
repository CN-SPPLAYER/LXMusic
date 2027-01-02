import AsyncStorage from '@react-native-async-storage/async-storage'
import CryptoJS from 'crypto-js'
import { weapi } from './utils/crypto'

const ANONIMOUS_URL = 'https://music.163.com/weapi/register/anonimous'
const QR_KEY_URL = 'https://music.163.com/weapi/login/qrcode/unikey'
const QR_CHECK_URL = 'https://music.163.com/weapi/login/qrcode/client/login'
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0'
const HEX_UPPER = '0123456789ABCDEF'
const HEX_LOWER = '0123456789abcdef'
const IDENTITY_STORAGE_KEY = '@wy_qr_identity_v1'
const ANONYMOUS_XOR_KEY = '3go8&$833h0k(2)2'
const ANONYMOUS_DEVICE_ID = 'NMUSIC'
const COOKIE_ATTRIBUTES = new Set([
  'path',
  'domain',
  'expires',
  'max-age',
  'samesite',
  'secure',
  'httponly',
  'priority',
  'partitioned',
])

type JsonObject = Record<string, unknown>

const isJsonObject = (value: unknown): value is JsonObject =>
  !!value && typeof value === 'object' && !Array.isArray(value)

const readString = (value: unknown) =>
  typeof value === 'string' ? value : value == null ? '' : String(value)

const readNumber = (value: unknown) => (typeof value === 'number' ? value : Number(value))

const randomHex = (length: number, chars: string) => {
  let text = ''
  for (let i = 0; i < length; i++) text += chars[Math.floor(Math.random() * chars.length)]
  return text
}

const parseCookiePairs = (source: string) => {
  const pairs: Array<[string, string]> = []
  if (!source) return pairs
  const regex = /(?:^|[;,\r\n])\s*([^=;,\s]+)=([^;,\r\n]*)/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(source))) {
    const key = match[1].trim()
    const value = match[2].trim()
    if (!key || COOKIE_ATTRIBUTES.has(key.toLowerCase())) continue
    pairs.push([key, value])
  }
  return pairs
}

const readCookie = (source: string, key: string) =>
  parseCookiePairs(source).find(([name]) => name.toLowerCase() === key.toLowerCase())?.[1] ?? ''

let deviceId = ''
let anonymousToken = ''
let identityPromise: Promise<void> | null = null
let anonymousPromise: Promise<void> | null = null

const persistIdentity = async () => {
  await AsyncStorage.setItem(
    IDENTITY_STORAGE_KEY,
    JSON.stringify({ deviceId, anonymousToken })
  ).catch(() => null)
}

const loadIdentity = () => {
  if (!identityPromise) {
    identityPromise = AsyncStorage.getItem(IDENTITY_STORAGE_KEY)
      .then((raw) => {
        if (!raw) return
        let data: { deviceId?: string; anonymousToken?: string } | null = null
        try {
          data = JSON.parse(raw) as { deviceId?: string; anonymousToken?: string }
        } catch {
          data = null
        }
        if (data?.deviceId) deviceId = String(data.deviceId)
        if (data?.anonymousToken) anonymousToken = String(data.anonymousToken)
      })
      .catch(() => null)
      .then(async () => {
        if (!deviceId) {
          deviceId = randomHex(52, HEX_UPPER)
          await persistIdentity()
        }
      })
  }
  return identityPromise
}

const mergeNeteaseIdentity = (cookie: string) => {
  const map = new Map<string, [string, string]>()
  for (const [key, value] of parseCookiePairs(cookie)) {
    const lower = key.toLowerCase()
    if (lower === 'deviceid' || lower === 'os') continue
    if (lower === 'music_a' && anonymousToken) continue
    if (!map.has(lower)) map.set(lower, [key, value])
  }
  const pairs = Array.from(map.values())
  pairs.push(['deviceId', deviceId])
  pairs.push(['os', 'pc'])
  if (anonymousToken) pairs.push(['MUSIC_A', anonymousToken])
  return pairs.map(([key, value]) => `${key}=${value}`).join('; ')
}

const buildRequestCookie = (uri: string) => {
  const nuid = randomHex(64, HEX_LOWER)
  const pairs = parseCookiePairs(mergeNeteaseIdentity(''))
  const map = new Map(pairs)
  map.set('__remember_me', 'true')
  map.set('ntes_kaola_ad', '1')
  map.set('_ntes_nuid', nuid)
  map.set('_ntes_nnid', `${nuid},${Date.now()}`)
  if (!map.has('osver')) map.set('osver', 'Microsoft-Windows-10-Professional-build-22631-64bit')
  if (!map.has('channel')) map.set('channel', 'netease')
  if (!map.has('appver')) map.set('appver', '3.0.18.203152')
  if (!uri.includes('login')) map.set('NMTID', randomHex(32, HEX_LOWER))
  return Array.from(map.entries())
    .map(([key, value]) => `${key}=${value}`)
    .join('; ')
}

const buildForm = (data: Record<string, unknown>, cookie: string) => {
  const { params, encSecKey } = weapi({
    ...data,
    csrf_token: readCookie(cookie, '__csrf'),
  })
  return `params=${encodeURIComponent(params)}&encSecKey=${encodeURIComponent(encSecKey)}`
}

const buildHeaders = (uri: string) => {
  const cookie = buildRequestCookie(uri)
  return {
    cookie,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Referer: 'https://music.163.com',
      'User-Agent': USER_AGENT,
      'Accept-Encoding': 'identity',
      Cookie: cookie,
    },
  }
}

const computeAnonymousUsername = () => {
  let xored = ''
  for (let i = 0; i < ANONYMOUS_DEVICE_ID.length; i++) {
    xored += String.fromCharCode(
      ANONYMOUS_DEVICE_ID.charCodeAt(i) ^
        ANONYMOUS_XOR_KEY.charCodeAt(i % ANONYMOUS_XOR_KEY.length)
    )
  }
  const digest = CryptoJS.MD5(CryptoJS.enc.Utf8.parse(xored)).toString(CryptoJS.enc.Base64)
  return Buffer.from(`${ANONYMOUS_DEVICE_ID} ${digest}`, 'utf8').toString('base64')
}

const ensureAnonymousToken = async () => {
  await loadIdentity()
  if (anonymousToken) return
  if (!anonymousPromise) {
    anonymousPromise = (async () => {
      const { cookie, headers } = buildHeaders('/api/register/anonimous')
      const resp = await global.fetch(ANONIMOUS_URL, {
        method: 'POST',
        headers,
        body: buildForm({ username: computeAnonymousUsername() }, cookie),
      })
      const body: unknown = await resp.json()
      const data = isJsonObject(body) ? body : {}
      const token =
        readString(data.token).trim() ||
        readCookie(String(resp.headers.get('set-cookie') ?? ''), 'MUSIC_A')
      if (token) {
        anonymousToken = token
        await persistIdentity()
      }
    })().finally(() => {
      anonymousPromise = null
    })
  }
  await anonymousPromise
}

export const getWyQrKey = async () => {
  await ensureAnonymousToken()
  const { cookie, headers } = buildHeaders('/api/login/qrcode/unikey')
  const resp = await global.fetch(QR_KEY_URL, {
    method: 'POST',
    headers,
    body: buildForm({ type: 1 }, cookie),
  })
  const body: unknown = await resp.json()
  const data = isJsonObject(body) ? body : {}
  const unikey = readString(data.unikey).trim()
  if (readNumber(data.code) !== 200 || !unikey) {
    throw new Error(readString(data.message) || readString(data.msg) || '获取二维码失败')
  }
  return { unikey, qrurl: `https://music.163.com/login?codekey=${unikey}` }
}

export const checkWyQrStatus = async (unikey: string) => {
  const { cookie: requestCookie, headers } = buildHeaders('/api/login/qrcode/client/login')
  const resp = await global.fetch(QR_CHECK_URL, {
    method: 'POST',
    headers,
    body: buildForm({ key: unikey, type: 1 }, requestCookie),
  })
  const body: unknown = await resp.json()
  const data = isJsonObject(body) ? body : {}
  const code = readNumber(data.code)
  const message = readString(data.message) || readString(data.msg)
  const nickname = readString(data.nickname)
  if (code === 803) {
    const rawSetCookie = resp.headers.get('set-cookie') ?? ''
    const bodyCookie = typeof data.cookie === 'string' ? data.cookie : ''
    const merged = mergeNeteaseIdentity([rawSetCookie, bodyCookie].filter(Boolean).join('; '))
    const hasMusicU = parseCookiePairs(merged).some(
      ([key]) => key.toLowerCase() === 'music_u'
    )
    return { code, message, nickname, cookie: hasMusicU ? merged : '' }
  }
  return { code, message, nickname, cookie: '' }
}
