import { httpFetch } from '../../request'
import { weapi } from './utils/crypto'

const QR_KEY_URL = 'https://music.163.com/weapi/login/qrcode/unikey'
const QR_CHECK_URL = 'https://music.163.com/weapi/login/qrcode/client/login'

const parseSetCookie = (raw: unknown): string => {
  const text = Array.isArray(raw) ? raw.join(', ') : typeof raw === 'string' ? raw : ''
  if (!text) return ''
  return text
    .split(/,(?=[^;,]+=)/)
    .map((item) => item.split(';')[0].trim())
    .filter((item) => item && !/^httponly$/i.test(item))
    .join('; ')
}

export const getWyQrKey = async () => {
  const resp = await httpFetch(QR_KEY_URL, {
    method: 'post',
    headers: { Referer: 'https://music.163.com' },
    form: weapi({ type: 1 }),
  }).promise
  const body = resp.body as any
  const unikey = String(body?.unikey ?? '')
  if (!unikey) throw new Error(body?.message || '获取二维码失败')
  return { unikey, qrurl: `https://music.163.com/login?codekey=${unikey}` }
}

export const checkWyQrStatus = async (unikey: string) => {
  const resp = await httpFetch(QR_CHECK_URL, {
    method: 'post',
    headers: { Referer: 'https://music.163.com' },
    form: weapi({ key: unikey, type: 1 }),
    skipBusinessCheck: true,
  }).promise
  const body = resp.body as any
  const headers = (resp.headers ?? {}) as Record<string, unknown>
  const headerCookie = parseSetCookie(headers['set-cookie'] ?? headers['Set-Cookie'])
  return {
    code: Number(body.code),
    message: String(body.message ?? body.nickname ?? ''),
    cookie: String(body.cookie ?? '') || headerCookie,
  }
}
