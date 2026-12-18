import { weapi } from './utils/crypto'

const ANONIMOUS_URL = 'https://music.163.com/weapi/register/anonimous'
const QR_KEY_URL = 'https://music.163.com/weapi/login/qrcode/unikey'
const QR_CHECK_URL = 'https://music.163.com/weapi/login/qrcode/client/login'
const ANONIMOUS_USERNAME = 'Tk1VU0lDIGdtVG82R2lvNEZoRWY5MFZqZzhPenc9PQ=='
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0'
const HEX_UPPER = '0123456789ABCDEF'
const HEX_LOWER = '0123456789abcdef'

const randomHex = (length: number, chars: string) => {
  let text = ''
  for (let i = 0; i < length; i++) text += chars[Math.floor(Math.random() * chars.length)]
  return text
}

const readCookie = (source: string, key: string) => {
  const match = source.match(new RegExp(`(?:^|[,;\\s])${key}=([^;,\\s]+)`))
  return match?.[1] ?? ''
}

let musicA = ''
let deviceId = ''
let nuid = ''
let nnid = ''

const ensureIdentity = () => {
  if (!deviceId) deviceId = randomHex(52, HEX_UPPER)
  if (!nuid) {
    nuid = randomHex(64, HEX_LOWER)
    nnid = `${nuid},${Date.now()}`
  }
  return { deviceId, nuid, nnid }
}

const buildCookie = () => {
  const identity = ensureIdentity()
  return `deviceId=${identity.deviceId}; os=pc; osver=Microsoft-Windows-10-Professional-build-22631-64bit; appver=3.0.18.203152; channel=netease; __remember_me=true; ntes_kaola_ad=1; _ntes_nuid=${identity.nuid}; _ntes_nnid=${identity.nnid}${musicA ? `; MUSIC_A=${musicA}` : ''}`
}

const buildHeaders = () => ({
  'Content-Type': 'application/x-www-form-urlencoded',
  Referer: 'https://music.163.com',
  'User-Agent': USER_AGENT,
  'Accept-Encoding': 'identity',
  Cookie: buildCookie(),
})

const buildForm = (data: Record<string, unknown>) => {
  const { params, encSecKey } = weapi(data)
  return `params=${encodeURIComponent(params)}&encSecKey=${encodeURIComponent(encSecKey)}`
}

const ensureAnonymousToken = async () => {
  if (musicA) return
  const resp = await global.fetch(ANONIMOUS_URL, {
    method: 'POST',
    headers: buildHeaders(),
    body: buildForm({ username: ANONIMOUS_USERNAME, csrf_token: '' }),
  })
  const body = (await resp.json()) as any
  const token =
    String(body?.token ?? '').trim() ||
    readCookie(String(resp.headers.get('set-cookie') ?? ''), 'MUSIC_A')
  if (token) musicA = token
}

const extractLoginCookie = (rawSetCookie: string | null, bodyCookie: string) => {
  const source = [rawSetCookie ?? '', bodyCookie].filter(Boolean).join('; ')
  const musicU = readCookie(source, 'MUSIC_U')
  const csrf = readCookie(source, '__csrf')
  const identity = ensureIdentity()
  return [
    musicU ? `MUSIC_U=${musicU}` : '',
    csrf ? `__csrf=${csrf}` : '',
    `deviceId=${identity.deviceId}`,
    'os=pc',
    musicA ? `MUSIC_A=${musicA}` : '',
  ]
    .filter(Boolean)
    .join('; ')
}

export const getWyQrKey = async () => {
  await ensureAnonymousToken()
  const resp = await global.fetch(QR_KEY_URL, {
    method: 'POST',
    headers: buildHeaders(),
    body: buildForm({ type: 1, csrf_token: '' }),
  })
  const body = (await resp.json()) as any
  const unikey = String(body?.unikey ?? '')
  if (!unikey) throw new Error(body?.message || body?.msg || '获取二维码失败')
  return { unikey, qrurl: `https://music.163.com/login?codekey=${unikey}` }
}

export const checkWyQrStatus = async (unikey: string) => {
  const resp = await global.fetch(QR_CHECK_URL, {
    method: 'POST',
    headers: buildHeaders(),
    body: buildForm({ key: unikey, type: 1, csrf_token: '' }),
  })
  const body = (await resp.json()) as any
  const code = Number(body?.code)
  const message = String(body?.message || body?.msg || body?.nickname || '')
  if (code === 803) {
    const cookie = extractLoginCookie(
      resp.headers.get('set-cookie'),
      String(body?.cookie ?? '')
    )
    return { code, message, cookie }
  }
  return { code, message, cookie: '' }
}
