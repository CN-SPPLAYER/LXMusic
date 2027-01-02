import AsyncStorage from '@react-native-async-storage/async-storage'
import { stringMd5 } from 'react-native-quick-md5'

const QR_KEY_URL = 'https://login-user.kugou.com/v2/qrcode'
const QR_CHECK_URL = 'https://login-user.kugou.com/v2/get_userinfo_qrcode'
const SALT_WEB = 'NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt'
const UA_DESKTOP =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
const QR_TEXT = 'https://h5.kugou.com/apps/loginQRCode/html/index.html?appid=3116&'
const DFID_POOL = '1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const GUID_POOL = '0123456789abcdef'
const DEVICE_STORAGE_KEY = '@kg_qr_device_v1'

type JsonObject = Record<string, unknown>

const isJsonObject = (value: unknown): value is JsonObject =>
  !!value && typeof value === 'object' && !Array.isArray(value)

const readString = (value: unknown) =>
  typeof value === 'string' ? value : value == null ? '' : String(value)

const readNumber = (value: unknown) => (typeof value === 'number' ? value : Number(value))

const randomChars = (length: number, pool: string) => {
  let text = ''
  for (let i = 0; i < length; i++) text += pool[Math.floor(Math.random() * pool.length)]
  return text
}

const randomGuid = () =>
  `${randomChars(8, GUID_POOL)}-${randomChars(4, GUID_POOL)}-4${randomChars(
    3,
    GUID_POOL
  )}-${8 + Math.floor(Math.random() * 4)}${randomChars(3, GUID_POOL)}-${randomChars(12, GUID_POOL)}`

const hexToDecimal = (hex: string): string => {
  const digits: number[] = [0]
  for (const char of hex) {
    let carry = parseInt(char, 16)
    for (let i = 0; i < digits.length; i++) {
      const current = digits[i] * 16 + carry
      digits[i] = current % 10
      carry = Math.floor(current / 10)
    }
    while (carry > 0) {
      digits.push(carry % 10)
      carry = Math.floor(carry / 10)
    }
  }
  while (digits.length > 1 && digits[digits.length - 1] === 0) digits.pop()
  return digits.reverse().join('')
}

let deviceGuid = ''
let deviceDfid = ''
let deviceMid = ''
let devicePromise: Promise<void> | null = null

const persistDevice = async () => {
  await AsyncStorage.setItem(
    DEVICE_STORAGE_KEY,
    JSON.stringify({ guid: deviceGuid, dfid: deviceDfid })
  ).catch(() => null)
}

const ensureDevice = () => {
  if (deviceMid) return Promise.resolve()
  if (!devicePromise) {
    devicePromise = AsyncStorage.getItem(DEVICE_STORAGE_KEY)
      .then((raw) => {
        if (!raw) return
        let data: { guid?: string; dfid?: string } | null = null
        try {
          data = JSON.parse(raw) as { guid?: string; dfid?: string }
        } catch {
          data = null
        }
        if (data?.guid) deviceGuid = String(data.guid)
        if (data?.dfid) deviceDfid = String(data.dfid)
      })
      .catch(() => null)
      .then(async () => {
        let dirty = false
        if (!deviceGuid) {
          deviceGuid = randomGuid()
          dirty = true
        }
        if (!deviceDfid) {
          deviceDfid = randomChars(24, DFID_POOL)
          dirty = true
        }
        deviceMid = hexToDecimal(stringMd5(deviceGuid))
        if (dirty) await persistDevice()
      })
  }
  return devicePromise
}

const signWeb = (params: Record<string, string>) => {
  const text = Object.keys(params)
    .map((key) => `${key}=${params[key]}`)
    .sort()
    .join('')
  return stringMd5(`${SALT_WEB}${text}${SALT_WEB}`)
}

const requestKugou = async (base: string, custom: Record<string, string>) => {
  await ensureDevice()
  const clienttime = String(Math.floor(Date.now() / 1000))
  const params: Record<string, string> = {
    dfid: deviceDfid,
    mid: deviceMid,
    uuid: '-',
    appid: '1001',
    clientver: '20489',
    clienttime,
    ...custom,
  }
  params.signature = signWeb(params)
  const query = Object.keys(params)
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(params[key])}`)
    .join('&')
  let resp: Response
  try {
    resp = await global.fetch(`${base}?${query}`, {
      method: 'GET',
      headers: {
        'User-Agent': UA_DESKTOP,
        'Accept-Encoding': 'identity',
        dfid: deviceDfid,
        clienttime,
        mid: deviceMid,
        'kg-rc': '1',
        'kg-thash': '5d816a0',
        'kg-rec': '1',
        'kg-rf': 'B9EDA08A64250DEFFBCADDEE00F8F25F',
      },
    })
  } catch (error) {
    throw new Error(`网络错误：${error instanceof Error ? error.message : String(error)}`)
  }
  const text = await resp.text()
  let parsed: unknown = null
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    parsed = null
  }
  if (!isJsonObject(parsed)) {
    throw new Error(`获取二维码失败（HTTP ${resp.status}）`)
  }
  return parsed
}

export const getKgQrKey = async () => {
  const body = await requestKugou(QR_KEY_URL, {
    appid: '1001',
    type: '1',
    plat: '4',
    qrcode_txt: QR_TEXT,
    srcappid: '2919',
    clientver: '11440',
  })
  if (readNumber(body.status) !== 1) {
    throw new Error('获取二维码失败')
  }
  const data = isJsonObject(body.data) ? body.data : {}
  const qrcode = readString(data.qrcode).trim()
  if (!qrcode) throw new Error('二维码参数为空')
  return {
    qrcode,
    qrurl: `${QR_TEXT}${qrcode}`,
  }
}

export const checkKgQrStatus = async (qrcode: string) => {
  const body = await requestKugou(QR_CHECK_URL, {
    plat: '4',
    appid: '3116',
    srcappid: '2919',
    qrcode,
    clientver: '11440',
  })
  if (readNumber(body.status) !== 1) {
    return { status: -1, cookie: '', nickname: '', avatar: '', ignored: true }
  }
  const data = isJsonObject(body.data) ? body.data : {}
  const status = readNumber(data.status)
  const nickname = readString(data.nickname)
  const avatar = readString(data.user_img)
  if (status !== 4) {
    return { status, cookie: '', nickname, avatar, ignored: false }
  }
  const token = readString(data.token).trim()
  let userid = readString(data.user_id).trim()
  if (!userid) userid = readString(data.userid).trim()
  if (!token) {
    return { status, cookie: '', nickname, avatar, ignored: false }
  }
  const vipToken = readString(data.vip_token).trim()
  const vipType = readNumber(data.vip_type)
  const parts = [`token=${token}`, `userid=${userid}`]
  if (vipToken) parts.push(`vip_token=${vipToken}`)
  if (vipType > 0) parts.push(`vip_type=${vipType}`)
  if (deviceMid) parts.push(`mid=${deviceMid}`)
  if (deviceDfid) parts.push(`dfid=${deviceDfid}`)
  parts.push('appid=3116')
  return { status, cookie: parts.join('; '), nickname, avatar, ignored: false }
}
