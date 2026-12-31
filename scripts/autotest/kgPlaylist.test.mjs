import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(process.cwd())
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')

test('酷狗扫码 cookie 默认走概念版签名，手机号登录显式标记 1005', () => {
  const src = read('src/utils/musicSdk/kg/utils/api.ts')
  assert.match(
    src,
    /if \(aid === KG_CONFIG\.appid\) \{[\s\S]{0,120}appid: KG_CONFIG\.appid[\s\S]{0,260}appid: KG_CONFIG\.liteAppid/
  )
  assert.match(src, /parts\.push\('appid=1005'\)/)
})

test('酷狗歌单按 type 区分创建与收藏，分页拉取并保留我喜欢', () => {
  const src = read('src/utils/musicSdk/kg/utils/api.ts')
  assert.match(src, /const isCollected = Number\(item\.type\) !== 0/)
  assert.match(src, /const isFavorites =[\s\S]{0,120}includes\('我喜欢'\)/)
  assert.match(src, /while \(allInfo\.length < total && page <= 100\)/)
  assert.match(src, /const pagesize = 50/)
  assert.match(src, /'x-router': 'cloudlist\.service\.kugou\.com'/)
  assert.match(src, /'kg-thash': '5d816a0'/)
})

test('酷狗我喜欢歌单标记会写入 store 并在我的页优先展示', () => {
  const common = read('src/core/init/common.ts')
  assert.match(common, /isFavorites: playlist\.isFavorites \|\| false/)
  assert.match(common, /const favoritesPlaylist = allPlaylists\.find/)
  const page = read('src/screens/Home/Vertical/platformUserData.ts')
  assert.match(page, /kgPlaylists\.find\(\(p\) => p\.isFavorites\)/)
  const state = read('src/store/user/state.ts')
  assert.match(state, /isFavorites\?: boolean/)
})

test('歌词未读行使用未读颜色，当前行才使用已读颜色', () => {
  const src = read('src/screens/PlayDetail/components/QueLyricList.tsx')
  assert.match(src, /const textColor = isCurrent \? activeTextColor : inactiveTextColor/)
  assert.match(src, /lyricColors\.inactive/)
  assert.match(src, /lyricColors \? lyricColors\.inactive : theme\['c-450'\]/)
  assert.doesNotMatch(src, /toCssRgb\(parseColor\(lyricColors\.inactive\)\)/)
  assert.match(src, /const playedColor = lyricColors\?\.active \?\? activeTextColor/)
})
