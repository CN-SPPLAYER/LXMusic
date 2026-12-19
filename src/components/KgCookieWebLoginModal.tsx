import { forwardRef, useCallback, useImperativeHandle, useRef } from 'react'
import { StyleSheet } from 'react-native'
import WebView from 'react-native-webview'
import CookieManager, { type Cookies } from '@react-native-cookies/cookies'
import {
  WebLoginFooter,
  WebLoginFrame,
  type WebLoginFrameType,
} from '@/components/login/WebLoginUI'
import { log } from '@/utils/log'
import { toast } from '@/utils/tools'

const LOGIN_URL = 'https://www.kugou.com/'
const COOKIE_URLS = [LOGIN_URL, 'https://login-user.kugou.com/']

export interface KgCookieWebLoginModalType {
  show: () => void
}

const decodeValue = (value: string) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

const decodeParam = (value: string) => decodeValue(value.replace(/\+/g, ' '))

const parseKuGoo = (raw: string) => {
  const query = decodeValue(raw)
    .trim()
    .replace(/^"+|"+$/g, '')
    .replace(/^\?/, '')
  let userid = ''
  let token = ''
  let aid = ''
  try {
    const params = new URLSearchParams(query)
    userid = params.get('KugooID') || params.get('KugouID') || ''
    token = params.get('t') || ''
    aid = params.get('a_id') || ''
  } catch {
    const params = new Map<string, string>(
      query.split('&').map((pair): [string, string] => {
        const index = pair.indexOf('=')
        return [
          decodeParam(index >= 0 ? pair.slice(0, index) : pair),
          decodeParam(index >= 0 ? pair.slice(index + 1) : ''),
        ]
      })
    )
    userid = params.get('KugooID') || params.get('KugouID') || ''
    token = params.get('t') || ''
    aid = params.get('a_id') || ''
  }
  if (!aid) {
    const match = query.match(/(?:^|[?&])a_id=([^&#]+)/)
    if (match) aid = decodeParam(match[1])
  }
  return {
    userid: userid.trim().replace(/^"+|"+$/g, ''),
    token: token.trim().replace(/^"+|"+$/g, ''),
    aid: aid.trim().replace(/^"+|"+$/g, ''),
  }
}

const readCookies = async (): Promise<Cookies> => {
  const cookies: Cookies = {}
  for (const url of COOKIE_URLS) {
    try {
      const list = await CookieManager.get(url, true)
      for (const [name, cookie] of Object.entries(list)) {
        if (!cookies[name]) cookies[name] = cookie
      }
      if (cookies.KuGoo) break
    } catch (error) {
      log.warn(`ACCOUNT cookie_read_failed platform=kg url=${url}`, error)
    }
  }
  return cookies
}

const KgCookieWebLoginModal = forwardRef<KgCookieWebLoginModalType, object>((_, ref) => {
  const frameRef = useRef<WebLoginFrameType>(null)
  const doneRef = useRef(false)
  const extractingRef = useRef(false)

  useImperativeHandle(ref, () => ({
    show() {
      doneRef.current = false
      frameRef.current?.setVisible(true)
    },
  }))

  const handleClose = useCallback(() => {
    frameRef.current?.setVisible(false)
  }, [])

  const handlePhoneLogin = useCallback(() => {
    handleClose()
    global.app_event.emit('showKgWebLogin')
  }, [handleClose])

  const extractCookies = useCallback(
    async (manual = false) => {
      if (doneRef.current || extractingRef.current) return
      extractingRef.current = true
      try {
        const cookies = await readCookies()
        const kuGoo = cookies.KuGoo?.value
        if (!kuGoo) {
          if (manual) toast('未检测到酷狗登录状态，请先在页面完成登录', 'long')
          return
        }
        const { userid, token, aid } = parseKuGoo(kuGoo)
        if (!/^\d+$/.test(userid) || Number(userid) <= 0 || !token) {
          if (manual) toast('未检测到酷狗登录状态，请先在页面完成登录', 'long')
          return
        }
        const mid = cookies.kg_mid?.value || cookies.mid?.value || ''
        const dfid = cookies.kg_dfid?.value || cookies.dfid?.value || ''
        const cookieStr =
          `KugooID=${userid}; userid=${userid}; t=${token}; token=${token}; a_id=${aid || '1014'}` +
          `${mid ? `; mid=${mid}` : ''}${dfid ? `; dfid=${dfid}` : ''}`
        doneRef.current = true
        global.app_event.emit('kg-cookie-set', cookieStr)
        await CookieManager.clearAll(true).catch(() => {})
        await CookieManager.flush().catch(() => {})
        toast('酷狗账号登录成功')
        handleClose()
      } catch (error) {
        log.warn('ACCOUNT cookie_parse_failed platform=kg', error)
        if (manual) toast('Cookie获取失败，请重试')
      } finally {
        extractingRef.current = false
      }
    },
    [handleClose]
  )

  return (
    <WebLoginFrame
      ref={frameRef}
      title="酷狗音乐网页登录"
      onClose={handleClose}
      rightAction={{
        label: '手机号登录',
        color: '#1677ff',
        onPress: handlePhoneLogin,
      }}
      footer={
        <WebLoginFooter
          tip="登录后会自动获取Cookie，如未成功请点击下方按钮重试"
          actionLabel="获取Cookie"
          actionColor="#1677ff"
          onAction={() => {
            void extractCookies(true)
          }}
        />
      }
    >
      <WebView
        source={{ uri: LOGIN_URL }}
        style={styles.webView}
        onNavigationStateChange={() => {
          void extractCookies()
        }}
        onLoadEnd={() => {
          void extractCookies()
        }}
        userAgent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      />
    </WebLoginFrame>
  )
})

export default KgCookieWebLoginModal

const styles = StyleSheet.create({
  webView: {
    flex: 1,
  },
})
