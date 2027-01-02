import { useEffect } from 'react'
import CookieManager from '@react-native-cookies/cookies'
import { clearCookiesByDomain } from '@/utils/cookies'
import { log } from '@/utils/log'
import { toast } from '@/utils/tools'

const WY_DOMAIN = 'https://music.163.com'

const syncCookieToNative = async (cookie: string) => {
  try {
    await clearCookiesByDomain(WY_DOMAIN)

    if (cookie) {
      const cookiePairs = cookie.split(';').map((pair) => pair.trim())
      await Promise.all(
        cookiePairs.map(async (pair) => {
          const [name, ...valueParts] = pair.split('=')
          if (!name || valueParts.length === 0) return
          await CookieManager.set(WY_DOMAIN, {
            name: name.trim(),
            value: valueParts.join('=').trim(),
            domain: '.music.163.com',
            path: '/',
          })
        })
      )
    }
  } catch (error) {
    toast('Cookie 同步失败，部分请求可能异常', 'long')
    throw error
  }
}

export default () => {
  useEffect(() => {
    const handleCookieSet = (cookie: string) => {
      void syncCookieToNative(cookie).catch((error) =>
        log.error('ACCOUNT cookie_sync_failed platform=wy stage=sync_native reason=unknown', error)
      )
    }

    global.app_event.on('wy-cookie-set', handleCookieSet)
    return () => {
      global.app_event.off('wy-cookie-set', handleCookieSet)
    }
  }, [])

  return null
}
