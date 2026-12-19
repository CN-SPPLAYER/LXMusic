import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(process.cwd(), 'src')
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8')
const exists = (p) => fs.existsSync(path.join(root, p))

test('网易云扫码登录移植 QueMusic 逻辑：匿名注册 + 持久设备 + weapi 轮询', () => {
  const src = read('utils/musicSdk/wy/qrLogin.ts')
  assert.match(src, /register\/anonimous/)
  assert.match(src, /login\/qrcode\/unikey/)
  assert.match(src, /login\/qrcode\/client\/login/)
  assert.match(src, /@wy_qr_identity_v1/)
  assert.match(src, /MUSIC_A/)
  assert.match(src, /deviceId/)
  assert.match(src, /pairs\.push\(\['os', 'pc'\]\)/)
  assert.match(src, /NMTID/)
  assert.match(src, /csrf_token/)
  assert.match(src, /set-cookie/)
  assert.match(src, /music_u/i)
})

test('酷狗扫码登录移植 QueMusic 逻辑：概念版 appid 3116 + Web 签名 + 持久设备', () => {
  const src = read('utils/musicSdk/kg/qrLogin.ts')
  assert.match(src, /login-user\.kugou\.com\/v2\/qrcode/)
  assert.match(src, /get_userinfo_qrcode/)
  assert.match(src, /appid=3116/)
  assert.match(src, /qrcode_txt/)
  assert.match(src, /NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt/)
  assert.match(src, /@kg_qr_device_v1/)
  assert.match(src, /data\.user_id/)
  assert.match(src, /vip_token/)
  assert.match(src, /parts\.push\('appid=3116'\)/)
})

test('酷狗概念版 token 走 lite 签名配置', () => {
  const src = read('utils/musicSdk/kg/utils/api.ts')
  assert.match(src, /function resolveSignConfig/)
  assert.match(src, /aid === KG_CONFIG\.appid/)
  assert.match(src, /salt: LITE_SIGN_SALT/)
  assert.match(src, /signAndroidParams\(queryParams, dataStr, log, signConfig\.salt\)/)
  assert.match(src, /LEGACY_WEB_LOGIN_MESSAGE = '酷狗网页登录已过期，请重新扫码登录'/)
  assert.match(src, /function isLegacyWebLogin/)
  assert.match(src, /isLegacyWebLogin\(cookieObj\)\) return \{ success: false, message: LEGACY_WEB_LOGIN_MESSAGE \}/)
  assert.match(src, /cloudlist\.service\/v4\/add_song/)
  assert.match(src, /cloudlist\.service\/v6\/add_song/)
  assert.match(src, /Cookie: cookie,/)
  assert.match(src, /const KG_WEB_UA/)
  assert.match(src, /Number\(response\.data\?\.status\) === 1 &&/)
  assert.match(src, /Array\.isArray\(result\.data\.info\)/)
  const listAction = read('components/OnlineList/listAction.ts')
  assert.match(
    listAction,
    /playlistsResult\.message \|\| global\.i18n\.t\('playlist_list_fetch_failed'\)/
  )
})

test('扫码登录弹窗轮询参数与 QueMusic 对齐', () => {
  const wy = read('components/WyQrLoginModal.tsx')
  assert.match(wy, /const POLL_INTERVAL = 4000/)
  assert.match(wy, /QR_TTL = 3 \* 60 \* 1000/)
  assert.match(wy, /failCountRef\.current >= 3/)
  assert.match(wy, /showWyPhoneLogin/)
  const kg = read('components/KgQrLoginModal.tsx')
  assert.match(kg, /const POLL_INTERVAL = 3000/)
  assert.match(kg, /showKgWebLogin/)
})

test('首页登录入口改为扫码并移除内置网页登录', () => {
  const myPage = read('screens/Home/Vertical/MyPage.tsx')
  assert.match(myPage, /showWyQrLogin/)
  assert.match(myPage, /showKgQrLogin/)
  assert.doesNotMatch(myPage, /showWebLogin|showKgCookieLogin|WyCookie/)
  const home = read('screens/Home/index.tsx')
  assert.match(home, /WyQrLoginManager/)
  assert.match(home, /KgQrLoginManager/)
  assert.match(home, /WyPhoneLoginManager/)
  assert.match(home, /WyCookieSyncManager/)
  assert.doesNotMatch(
    home,
    /(?:^|[^A-Za-z])WebLoginManager\b|KgCookieWebLoginManager|WyLoginChoiceManager/
  )
  assert.equal(exists('components/WebLoginModal.tsx'), false)
  assert.equal(exists('components/KgCookieWebLoginModal.tsx'), false)
  assert.equal(exists('components/WyLoginChoiceModal.tsx'), false)
  assert.equal(exists('screens/Home/Views/Setting/settings/Basic/WyCookie.tsx'), false)
})
