const KEY_PATTERN = /^[A-Za-z0-9_\-.]+$/
const MAX_KEY_LEN = 64
const MAX_VALUE_LEN = 8192

export const sanitizeCookie = (raw?: string | null): string => {
  if (!raw) return ''
  let text = String(raw)
  text = text.replace(/^\s*cookie\s*:\s*/i, '')
  text = text.replace(/[\r\n\t\u2028\u2029；;&]+/g, ';')

  const seen = new Set<string>()
  const parts: string[] = []
  for (const segment of text.split(';')) {
    const item = segment.trim()
    if (!item) continue
    const eq = item.indexOf('=')
    if (eq <= 0) continue
    const key = item.slice(0, eq).trim()
    const value = item.slice(eq + 1).trim()
    if (!key || key.length > MAX_KEY_LEN || !KEY_PATTERN.test(key)) continue
    if (value.length > MAX_VALUE_LEN) continue
    if (seen.has(key)) continue
    seen.add(key)
    parts.push(`${key}=${value}`)
  }
  return parts.join('; ')
}

const cookieWarned = new Set<string>()

export const sanitizeCookieWithLog = (raw?: string | null, tag = 'cookie'): string => {
  const before = raw ? String(raw).length : 0
  const cleaned = sanitizeCookie(raw)
  if (before > 2000 && !cookieWarned.has(tag)) {
    cookieWarned.add(tag)
    const keys = cleaned
      ? cleaned
          .split('; ')
          .map((kv) => kv.slice(0, kv.indexOf('=')))
          .join(',')
      : '(none)'
    console.warn(
      `[COOKIE] ${tag} 原始长度 ${before} 异常（正常 300~600），清洗后 ${cleaned.length} 字节；保留键：${keys}`
    )
  }
  return cleaned
}
