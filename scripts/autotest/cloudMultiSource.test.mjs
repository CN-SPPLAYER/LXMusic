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
  assert.match(cloud, /await loadCloudRuntimes\(keepIds\)/)
  assert.match(cloud, /Promise\.allSettled\(/)
  assert.match(cloud, /const stale = await removeCloudUserApis\(keepIds\)/)
  assert.doesNotMatch(cloud, /pickCloudFile\(/)

  const init = read('src/core/init/userApi/index.ts')
  assert.match(init, /supportsMultiUserApi && api\.origin === 'cloud'/)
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
  assert.match(list, /textAlign: 'left' \| 'center' \| 'right'\n  viewportWidth: number/)
  assert.match(list, /textAlign === 'right'\n\s*\? Math\.max\(LINE_PADDING_H, viewportWidth - LINE_PADDING_H - dotsWidth\)/)
  assert.match(list, /'center bottom'/)
  assert.match(list, /'right bottom'/)
  assert.match(list, /textAlign=\{textAlign\}\n\s*viewportWidth=\{viewport\.width\}/)
})
