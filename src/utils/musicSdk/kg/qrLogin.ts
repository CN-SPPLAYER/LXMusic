import { stringMd5 } from 'react-native-quick-md5'
import { httpFetch } from '../../request'

const QR_KEY_URL = 'https://login-user.kugou.com/v2/qrcode'
const QR_CHECK_URL = 'https://login-user.kugou.com/v2/get_userinfo_qrcode'
const SALT_WEB = 'NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt'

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

const DFID = randomChars(24, DFID_POOL)
const MID = BigInt(`0x${stringMd5(randomGuid())}`).toString()

const signWeb = (params: Record<string, string>) => {
  const text = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('')
  return stringMd5(`${SALT_WEB}${text}${SALT_WEB}`)
}

const requestKugou = (base: string, custom: Record<string, string>) => {
  const clienttime = String(Math.floor(Date.now() / 1000))
  const params: Record<string, string> = {
    dfid: DFID,
    mid: MID,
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
  return httpFetch(`${base}?${query}`, {
    method: 'get',
    headers: {
      dfid: DFID,
      mid: MID,
      clienttime,
      'kg-rc': '1',
      'kg-thash': '5d816a0',
      'kg-rec': '1',
      'kg-rf': 'B9EDA08A64250DEFFBCADDEE00F8F25F',
    },
  }).promise
}

export const getKgQrKey = async () => {
  const resp = await requestKugou(QR_KEY_URL, {
    type: '1',
    plat: '4',
    qrcode_txt: QR_TEXT,
    srcappid: '2919',
    clientver: '11440',
  })
  const body = resp.body as any
  const qrcode = String(body?.data?.qrcode ?? '')
  if (!qrcode) throw new Error(body?.msg || body?.error_msg || '获取二维码失败')
  return {
    qrcode,
    qrurl: `https://h5.kugou.com/apps/loginQRCode/html/index.html?appid=3116&qrcode=${qrcode}`,
  }
}

export const checkKgQrStatus = async (qrcode: string) => {
  const resp = await requestKugou(QR_CHECK_URL, {
    plat: '4',
    appid: '3116',
    qrcode,
    srcappid: '2919',
    clientver: '11440',
  })
  const body = resp.body as any
  const data = body?.data ?? {}
  const status = Number(data.status)
  if (status !== 4) return { status, cookie: '' }
  const token = String(data.token ?? '')
  const userid = String(data.userid ?? data.user_id ?? '')
  const vipToken = String(data.vip_token ?? '')
  const vipType = Number(data.vip_type ?? 0)
  return {
    status,
    cookie: `token=${token}; userid=${userid}; vip_token=${vipToken}; vip_type=${vipType}`,
  }
}
