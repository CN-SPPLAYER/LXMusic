const QR_KEY_URL = 'https://interface.music.163.com/api/login/qrcode/unikey?type=3'
const QR_CHECK_URL = 'https://interface.music.163.com/api/login/qrcode/client/login'
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

const REQUEST_HEADERS = {
  Accept: 'application/json',
  'Accept-Encoding': 'identity',
  'User-Agent': USER_AGENT,
}

const extractCookie = (rawSetCookie: string | null, bodyCookie: string): string => {
  const source = [rawSetCookie ?? '', bodyCookie].filter(Boolean).join('; ')
  if (!source) return ''
  const musicU = source.match(/(?:^|[,;\s])MUSIC_U=([^;,\s]+)/)?.[1] ?? ''
  const csrf = source.match(/(?:^|[,;\s])__csrf=([^;,\s]+)/)?.[1] ?? ''
  const parts: string[] = []
  if (musicU) parts.push(`MUSIC_U=${musicU}`)
  if (csrf) parts.push(`__csrf=${csrf}`)
  if (parts.length > 0) return parts.join('; ')
  return bodyCookie
}

export const getWyQrKey = async () => {
  const resp = await global.fetch(QR_KEY_URL, {
    method: 'GET',
    headers: REQUEST_HEADERS,
  })
  const body = (await resp.json()) as any
  const unikey = String(body?.unikey ?? '')
  if (!unikey) throw new Error(body?.message || body?.msg || '获取二维码失败')
  return { unikey, qrurl: `https://music.163.com/login?codekey=${unikey}` }
}

export const checkWyQrStatus = async (unikey: string) => {
  const url = `${QR_CHECK_URL}?key=${encodeURIComponent(unikey)}&type=3`
  const resp = await global.fetch(url, {
    method: 'GET',
    headers: REQUEST_HEADERS,
  })
  const body = (await resp.json()) as any
  const code = Number(body?.code)
  const message = String(body?.message ?? body?.msg ?? body?.nickname ?? '')
  if (code === 803) {
    const cookie = extractCookie(resp.headers.get('set-cookie'), String(body?.cookie ?? ''))
    return { code, message, cookie }
  }
  return {
    code,
    message,
    cookie: '',
  }
}
