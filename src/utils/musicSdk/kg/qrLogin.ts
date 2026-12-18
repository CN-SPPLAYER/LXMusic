import { stringMd5 } from 'react-native-quick-md5'

const QR_KEY_URL = 'https://login-user.kugou.com/v2/qrcode'
const QR_CHECK_URL = 'https://login-user.kugou.com/v2/get_userinfo_qrcode'
const SALT_WEB = 'NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt'
const UA_DESKTOP =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

const QR_TEXT = 'https://h5.kugou.com/apps/loginQRCode/html/index.html?appid=3116&'
const DFID_POOL = '1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const GUID_POOL = '0123456789abcdef'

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

let deviceDfid = ''
let deviceMid = ''

const ensureDevice = () => {
  if (deviceMid) return
  deviceDfid = randomChars(24, DFID_POOL)
  deviceMid = hexToDecimal(stringMd5(randomGuid()))
}

const signWeb = (params: Record<string, string>) => {
  const text = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('')
  return stringMd5(`${SALT_WEB}${text}${SALT_WEB}`)
}

const requestKugou = async (base: string, custom: Record<string, string>) => {
  ensureDevice()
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
  let resp: globalThis.Response
  try {
    resp = await global.fetch(`${base}?${query}`, {
      method: 'GET',
      headers: {
        'User-Agent': UA_DESKTOP,
        Accept: 'application/json',
        'Accept-Encoding': 'identity',
        dfid: deviceDfid,
        mid: deviceMid,
        clienttime,
        'kg-rc': '1',
        'kg-thash': '5d816a0',
        'kg-rec': '1',
        'kg-rf': 'B9EDA08A64250DEFFBCADDEE00F8F25F',
      },
    })
  } catch (error) {
    throw new Error(`网络请求失败: ${error instanceof Error ? error.message : String(error)}`)
  }
  const text = await resp.text()
  let body: any = null
  try {
    body = JSON.parse(text)
  } catch {}
  if (!body || typeof body !== 'object') {
    throw new Error(
      `HTTP ${resp.status} 响应异常: ${text.slice(0, 80) || '(空响应)'}`
    )
  }
  return body
}

export const getKgQrKey = async () => {
  const body = await requestKugou(QR_KEY_URL, {
    type: '1',
    plat: '4',
    qrcode_txt: QR_TEXT,
    srcappid: '2919',
    clientver: '11440',
  })
  if (body?.status !== 1) {
    throw new Error(
      `获取二维码失败 status=${body?.status} code=${body?.error_code} ${body?.error_msg || body?.msg || ''}`.trim()
    )
  }
  const qrcode = String(body?.data?.qrcode ?? '')
  if (!qrcode) throw new Error('二维码参数为空')
  return {
    qrcode,
    qrurl: `https://h5.kugou.com/apps/loginQRCode/html/index.html?appid=3116&qrcode=${qrcode}`,
  }
}

export const checkKgQrStatus = async (qrcode: string) => {
  const body = await requestKugou(QR_CHECK_URL, {
    plat: '4',
    appid: '3116',
    qrcode,
    srcappid: '2919',
    clientver: '11440',
  })
  const data = body?.data ?? {}
  const status = Number(data.status)
  if (status !== 4) return { status, cookie: '' }
  const token = String(data.token ?? '')
  const userid = String(data.userid ?? data.user_id ?? '')
  const vipToken = String(data.vip_token ?? '')
  const vipType = Number(data.vip_type ?? 0)
  return {
    status,
    cookie: `token=${token}; userid=${userid}; KugooID=${userid}; t=${token}; mid=${deviceMid}; dfid=${deviceDfid}; vip_token=${vipToken}; vip_type=${vipType}`,
  }
}
