import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(process.cwd())
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')

test('云端音源支持多个 js 文件同时下载、安装与并行加载运行', () => {
  const cloud = read('src/core/cloudUserApi.ts')
  assert.match(cloud, /const pickCloudFiles =/)
  assert.match(cloud, /cloudIdForIndex/)
  assert.match(cloud, /await Promise\.all\(downloads\)/)
  assert.match(cloud, /await loadCloudRuntimes\(keepIds\.filter\(\(id\) => !disabledIds\.has\(id\)\)\)/)
  assert.match(cloud, /Promise\.allSettled\(/)
  assert.match(cloud, /const stale = await removeCloudUserApis\(keepIds\)/)
  assert.doesNotMatch(cloud, /pickCloudFile\(/)

  const init = read('src/core/init/userApi/index.ts')
  assert.match(init, /const disabledIds = new Set\(setting\['common\.disabledUserApis'\] \?\? \[\]\)/)
  assert.match(init, /api\.origin === 'cloud' && !disabledIds\.has\(api\.id\)/)
  assert.match(init, /supportsMultiUserApi && cloudIds\.has\(api\.id\)/)
})

test('多音源并发竞速取播放地址并在主源失败时自动切换其它插件', () => {
  const utils = read('src/core/music/utils.ts')
  assert.match(utils, /const racePluginUrls =/)
  assert.match(utils, /const requestSinglePluginUrl =/)
  assert.match(utils, /concurrent_fallback_success/)
  assert.match(utils, /mode=concurrent/)
  assert.match(utils, /cancel\(\)/)
  assert.match(utils, /if \(allowToggleSource !== false\) \{/)
})

test('间奏等待三个点跟随歌词对齐方式摆放', () => {
  const list = read('src/screens/PlayDetail/components/QueLyricList.tsx')
  assert.match(list, /<InterludeDots/)
  assert.match(list, /align=\{textAlign\}/)
  assert.doesNotMatch(list, /QueWaitDots/)
})

test('云端插件关闭回退、同步白名单与底层取消链路完整', () => {
  const userApi = read('src/core/userApi.ts')
  assert.match(userApi, /planRaceUserApiIds\(/)
  assert.match(userApi, /getRaceQualityList\(/)

  const race = read('src/core/userApiRace.ts')
  assert.match(race, /export const planRaceUserApiIds =/)

  const utils = read('src/core/music/utils.ts')
  assert.match(utils, /raceCandidates\.length > 0/)

  const setting = read('src/config/setting.ts')
  assert.match(setting, /'common\.disabledUserApis',/)

  const sync = read('src/core/sync/syncHelpers.ts')
  assert.match(sync, /'common\.disabledUserApis',/)

  const init = read('src/core/init/userApi/index.ts')
  assert.match(init, /sendAction\(target\.apiId, 'cancelRequest', \{ requestKey \}\)/)
  assert.match(init, /api_source_disabled/)

  const cloud = read('src/core/cloudUserApi.ts')
  assert.match(cloud, /keepIds\.filter\(\(id\) => !disabledIds\.has\(id\)\)/)

  const source = read('src/screens/Home/Views/Setting/settings/Basic/Source.tsx')
  assert.match(source, /const fallbackId =/)
  assert.match(source, /nextBySource/)
})
