import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const root = path.resolve(process.cwd(), 'src')
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8')

test('scan.ts 必须调用 planScan / canScanOwnDownloadDir（不能再手写扫描根判定）', () => {
  const src = read('screens/Home/Views/LocalMusic/scan.ts')
  assert.match(src, /planScan\(/)
  assert.match(src, /canScanOwnDownloadDir\(/)
  assert.doesNotMatch(src, /!!onlyScanFolders \|\|/)
  assert.doesNotMatch(src, /treeBlockFolders = onlyScanFolders && !whitelistEmpty/)
})

test('LocalMusicPage 必须走 decideHomePageAction（不能在事件回调里裸调 setVisible(false)）', () => {
  const src = read('screens/Home/Vertical/Main.tsx')
  assert.match(src, /decideHomePageAction\(/)
  const pageBlock = src.slice(src.indexOf('const LocalMusicPage'), src.indexOf('const SettingPage'))
  assert.match(pageBlock, /runAction\('themeUpdated'\)/)
  assert.match(pageBlock, /runAction\('languageChanged'\)/)
})

test('首页抽屉点当前页必须补广播（自愈兜底）', () => {
  const src = read('screens/Home/Vertical/DrawerNav.tsx')
  assert.match(src, /navActiveIdUpdated\(targetId as InitState\['navActiveId'\]\)/)
})

test('overwriteUserApis 必须同步插件缓存，并校正音源设置', () => {
  const src = read('core/userApi.ts')
  assert.match(src, /replaceUserApiListCache\(data\.list\)/)
  assert.match(src, /reconcileApiSourceSettings\(data\.list\)/)
  assert.match(src, /planApiSourceReconcile\(/)
  assert.match(src, /saveTasks[\s\S]{0,200}storageDataPrefix\.userApi, data\.list/)
})

test('删除插件：data 层未命中要重读存储，UI 层不再用 finally 切音源', () => {
  const dataSrc = read('utils/data.ts')
  assert.match(dataSrc, /removedKeys = removeMatched\(\)/)
  assert.match(dataSrc, /await getUserApiList\(\)\n\s+removedKeys = removeMatched\(\)/)
  assert.match(dataSrc, /replaceUserApiListCache/)
  assert.match(dataSrc, /stripLegacyScript/)

  const sourceSrc = read('screens/Home/Views/Setting/settings/Basic/Source.tsx')
  assert.match(sourceSrc, /removeUserApi\(\[id\]\)\.then\(/)
  assert.doesNotMatch(sourceSrc, /removeUserApi\(\[id\]\)\.finally\(/)
})

test('扫描结果为 0 首时不得覆盖已有曲库', () => {
  const src = read('screens/Home/Views/LocalMusic/store.ts')
  assert.match(src, /empty_result_ignored/)
  assert.match(src, /prevSongCount > 0/)
})

test('下载路径变更要触发一次新目录扫描', () => {
  const src = read('screens/Home/Views/LocalMusic/store.ts')
  assert.match(src, /configUpdated[\s\S]{0,200}download\.path/)
  assert.match(src, /download_path_changed/)
})

test('播放详情页 push 必须带出现看门狗与降级重试（不再单靠 waitForRender 死等）', () => {
  const src = read('navigation/navigation.ts')
  const check = (re, what) => assert.ok(re.test(src), `播放详情页导航缺少：${what}`)
  // 出现监听 + 超时兜底
  check(/registerComponentDidAppearListener/, '出现监听')
  check(/PLAY_DETAIL_APPEAR_TIMEOUT/, '出现超时兜底')
  // 重试时关闭 waitForRender，绕开 alpha=0 渲染门闩
  check(/runPlayDetailPushAttempt\([\s\S]{0,80}false\)/, '关闭 waitForRender 的重试')
  // 锁必须在流程收尾释放，任何分支都不能永久锁死
  check(/finally\s*\{[\s\S]{0,120}releasePlayDetailPushLock\(\)/, '流程收尾释放锁')
  // popTo 失败不能静默吞掉，必须清记录后重新 push
  check(/popTo_stale/, 'popTo 失效日志')
  check(
    /popTo_stale[\s\S]{0,600}pushPlayDetailScreen\(componentId, skipAnimation\)/,
    'popTo 失效后重新 push'
  )
})

test('详情页幽灵记录必须有自愈路径（componentIds 不能只剩死记录）', () => {
  const navSrc = read('navigation/navigation.ts')
  const actionSrc = read('store/common/action.ts')
  const utilSrc = read('navigation/utils.ts')
  assert.ok(navSrc.includes('purgeStalePlayDetailComponents'), '缺少首页复显时的残留记录清理')
  assert.ok(actionSrc.includes('markComponentAppeared'), '缺少出现时的栈顶纠正')
  assert.ok(utilSrc.includes('isMissingComponentError'), '缺少原生拒绝时的死记录识别')
  assert.ok(utilSrc.includes('isHomeComponent'), '首页记录不能被当成死记录删掉')
})

test('屏幕包装组件类型必须稳定（不能在 inject 内新建组件类型导致整树重挂载）', () => {
  const src = read('navigation/registerScreens.tsx')
  assert.ok(
    src.includes('const EnhancedComponent = (props: Record<string, any>) =>'),
    '屏幕包装组件必须定义在 WrappedComponent 作用域内'
  )
  assert.ok(
    !/return function inject\(props: Record<string, any>\)\s*\{[\s\S]{0,160}const EnhancedComponent/.test(
      src
    ),
    '不能在 inject 函数体内新建组件类型'
  )
})

test('云端音源必须从 Gitee 音源目录拉取，槽位 id 必须以 user_api 开头', () => {
  const src = read('config/cloudUserApi.ts')
  assert.match(src, /owner: 'xiangjiao780'/)
  assert.match(src, /repo: 'ame'/)
  assert.match(src, /path: '音源'/)
  assert.match(src, /gitee\.com\/api\/v5\/repos\//)
  assert.match(src, /CLOUD_USER_API_ID = 'user_api_/)
  assert.match(src, /CLOUD_USER_API_CHECK_INTERVAL/)
})

test('云端同步只更新/卸载 origin 为 cloud 的插件，用户音源不受影响', () => {
  const src = read('core/cloudUserApi.ts')
  assert.match(src, /api\.origin === 'cloud'/)
  assert.match(src, /upsertCloudUserApi\(id, script, file\.sha\)/)
  assert.match(src, /removeCloudUserApis/)
  assert.doesNotMatch(src, /removeUserApi\(list\.filter/)
})

test('云端音源启动检查必须按 Gitee sha 跳过下载，未变化不重载', () => {
  const src = read('core/cloudUserApi.ts')
  assert.match(src, /existing\.cloudFileSha === file\.sha/)
  assert.match(src, /if \(shouldLoad\) await loadCloudRuntimes\(keepIds\.filter\(\(id\) => !disabledIds\.has\(id\)\)\)/)
  assert.match(src, /if \(changed && isUserApiRuntimeReady\(id\)\) destroyUserApi\(id\)/)
})

test('云端目录为空时必须卸载云端音源（而不是保留旧脚本）', () => {
  const src = read('core/cloudUserApi.ts')
  assert.match(src, /if \(!files\.length\) \{[\s\S]{0,400}removeCloudUserApis\(\)/)
  assert.match(src, /removed_cloud_api/)
})

test('初始化不得再随包写入内置音源脚本，必须迁移并启动云端同步', () => {
  const src = read('core/init/userApi/index.ts')
  assert.doesNotMatch(src, /upsertBuiltinUserApi/)
  assert.doesNotMatch(src, /BUILTIN_USER_API_SCRIPT/)
  assert.match(src, /migrateLegacyBuiltinUserApi\(/)
  assert.match(src, /initCloudUserApiSync\(\)/)
})

test('云端音源写入必须是幂等的（内容未变不落盘）', () => {
  const src = read('utils/data.ts')
  assert.match(src, /export const upsertCloudUserApi/)
  assert.match(src, /existingScript !== script/)
  assert.match(src, /return \{ info: existing!, changed: false, isNew: false \}/)
})

test('网易逐字歌词只能来自服务端 yrc，禁止本地合成', () => {
  const src = read('utils/musicSdk/wy/wordLyric.js')
  assert.match(
    src,
    /const buildWordLyric = \(lyric, lxlyric\) => \{\s*if \(!lyric \|\| !lxlyric\) return emptyResult\(\)/
  )
  assert.match(src, /parseYrcWordLyric/)
  assert.doesNotMatch(src, /tokenize/)
  assert.doesNotMatch(src, /synthWords/)
  assert.doesNotMatch(src, /estimateLineDuration/)
})

test('播放器不得用临时铺出的行时间生成逐字歌词', () => {
  const src = read('core/player/player.ts')
  assert.doesNotMatch(src, /getWordLyric/)
  assert.doesNotMatch(src, /untimedConverted && source === 'wy'/)
})

test('网易逐字歌词只接收官方 yrc，禁止跨平台补全', () => {
  assert.equal(fs.existsSync(path.join(root, 'utils/musicSdk/wy/foreignWordLyric.js')), false)
  const wyLyric = read('utils/musicSdk/wy/lyric.js')
  assert.doesNotMatch(wyLyric, /foreignWordLyric/)
  assert.doesNotMatch(wyLyric, /fetchForeignWordLyric/)
  assert.doesNotMatch(wyLyric, /findMusic/)
  assert.match(wyLyric, /body\.yrc\?\.lyric/)
  assert.match(wyLyric, /getWordLyricResult\(info\.lyric, info\.lxlyric\)/)
  const wordLyric = read('utils/musicSdk/wy/wordLyric.js')
  assert.doesNotMatch(wordLyric, /fitWordsToText|remapWordsToText|lineTextKey/)
  const wySdk = read('utils/musicSdk/wy/index.js')
  assert.match(wySdk, /getLyric\(songInfo\.songmid\)/)
})

test('歌词缓存版本必须升级，清掉历史假逐字数据', () => {
  const src = read('utils/data.ts')
  assert.match(src, /LYRIC_CACHE_VERSION = 10/)
})

test('单行逐字渲染走 SkiaWordLine 与 LineWord，不依赖多行测量', () => {
  const src = read('screens/PlayDetail/components/LyricWord.tsx')
  assert.match(src, /if \(numberOfLines === 1 && !scrollWhenOverflow\) \{[\s\S]{0,1200}<SkiaWordLine/)
  assert.match(src, /charStartMs && isActive/)
  assert.match(src, /<LineWord/)
  assert.match(src, /progressWords=\{followWords\}/)
})
test('逐字行时间标签必须走统一实现，禁止各平台各自补零', () => {
  const wy = read('utils/musicSdk/wy/lyric.js')
  const mg = read('utils/musicSdk/mg/lyric.js')
  const kg = read('utils/musicSdk/kg/lyric.js')
  const tx = read('utils/musicSdk/tx/utils/qrcParse.js')
  for (const [name, src] of [
    ['wy', wy],
    ['mg', mg],
    ['kg', kg],
    ['tx', tx],
  ]) {
    assert.match(src, /formatWordLyricTime/, `${name} 必须复用 lyricTimeFormat`)
    assert.ok(
      !/timeMs % 1000\)\)\.padStart|% 1000\}` /.test(src),
      `${name} 不能再自己拼毫秒（不补零会把 5ms 写成 .5 被读成 500ms）`
    )
  }
})

test('播放页逐字行必须走 QueLyricList / QueWordLine，译文按整行显示', () => {
  const vertical = read('screens/PlayDetail/Vertical/Lyric.tsx')
  assert.match(vertical, /<QueLyricList/)
  const horizontal = read('screens/PlayDetail/Horizontal/Lyric.tsx')
  assert.match(horizontal, /<QueLyricList/)
  const list = read('screens/PlayDetail/components/QueLyricList.tsx')
  assert.match(list, /<QueWordLine/)
  assert.match(list, /line\.extendedLyrics/)
  assert.doesNotMatch(list, /words=\{wordLines\[lineNum\]\}/)
})

test('第2页歌曲信息与歌词按需挂载，播放详情页只挂当前方向', () => {
  const vertical = read('screens/PlayDetail/Vertical/Lyric.tsx')
  assert.match(vertical, /const LyricHeader = memo/)
  assert.match(vertical, /musicInfo\.name/)
  assert.match(vertical, /musicInfo\.singer/)
  assert.match(vertical, /<LyricHeader \/>/)
  const two = read('screens/PlayDetail/Vertical/StyleTwo.tsx')
  assert.match(two, /const initedRef = useRef\(false\)/)
  assert.match(two, /if \(!initedRef\.current\) return null/)
  const one = read('screens/PlayDetail/Vertical/StyleOne.tsx')
  assert.match(one, /<Lyric active=\{activeIndex === 1\} \/>/)
  const detail = read('screens/PlayDetail/index.tsx')
  assert.doesNotMatch(detail, /mountedDirs/)
  assert.match(detail, /isHorizontalMode \? \(/)
})
test('第2页逐字走 QueMusic 软边填充抬升，第1页与封面走 SkiaWordLine 裁切', () => {
  const src = read('screens/PlayDetail/components/QueWordLine.tsx')
  assert.match(src, /useQueTypeface/)
  assert.match(src, /<LinearGradient/)
  assert.match(src, /<Canvas/)
  assert.match(src, /computeLiftOffset/)
  const fill = read('screens/PlayDetail/components/SkiaWordLine.tsx')
  assert.match(fill, /Skia\.ParagraphBuilder\.Make/)
  assert.match(fill, /getRectsForRange\(i, i \+ 1\)/)
  assert.match(fill, /const clip = useDerivedValue\(\(\) =>/)
  assert.match(fill, /<SplitLyricText/)
  assert.match(fill, /clip=\{clip\}/)
  assert.match(fill, /const t1 = isLast \? lineEndTime : times\[i \+ 1\]/)
  const karaoke = read('screens/PlayDetail/components/KaraokeLine.tsx')
  assert.match(karaoke, /<SkiaWordLine/)
  const lineSrc = read('screens/PlayDetail/components/LyricWord.tsx')
  assert.match(lineSrc, /<SkiaWordLine/)
  const driver = read('screens/PlayDetail/components/LyricAnimDriver.ts')
  assert.match(driver, /setNativeProps/)
})
test('桌面逐字必须左右双裁切，禁止叠加模式覆盖未读白字', () => {
  const javaRoot = path.resolve(
    process.cwd(),
    'android/app/src/main/java/com/lxwalnut/music/mobile/lyric'
  )
  for (const name of ['LyricTextView.java', 'KaraokeTextView.java']) {
    const src = fs.readFileSync(path.join(javaRoot, name), 'utf8')
    assert.doesNotMatch(src, /PorterDuffXfermode|SRC_XFERMODE/, `${name} 不能再用叠加覆盖`)
    assert.match(src, /clipRect\(startX \+ playedWidth|clipRect\(x \+ playedWidth/, `${name} 必须有已读裁切`)
  }
})

test('桌面多行歌词只有当前行逐字，后续原文与译文不得扫光', () => {
  const karaoke = fs.readFileSync(
    path.resolve(
      process.cwd(),
      'android/app/src/main/java/com/lxwalnut/music/mobile/lyric/KaraokeTextView.java'
    ),
    'utf8'
  )
  assert.doesNotMatch(
    karaoke,
    /translationRatio/,
    '后续行按当前行进度等比扫光会让正常歌词也像在逐字，这是「没有翻译时原文被逐字」的根因'
  )
  assert.match(karaoke, /lineProgress = 0f/)
})

test('音源支持批量更新、自动更新与更新链接设置', () => {
  const source = read('screens/Home/Views/Setting/settings/Basic/Source.tsx')
  assert.match(source, /UserApiUpdateAllButton/)
  assert.match(source, /UserApiSourceUrlModal/)
  assert.match(source, /updateUserApisFromUrls/)
  assert.match(source, /setUserApiAutoUpdate/)
  const card = read('screens/Home/Views/Setting/settings/Basic/PluginCard.tsx')
  assert.match(card, /user_api_auto_update/)
  assert.match(card, /user_api_source_url_title/)
  assert.match(card, /icon="arrow-path"/)
  const core = read('core/userApi.ts')
  assert.match(core, /export const updateUserApisFromUrls/)
  assert.match(core, /export const updateUserApiSourceUrl/)
  const data = read('utils/data.ts')
  assert.match(data, /export const replaceUserApiScript/)
  assert.match(data, /export const updateUserApiMeta/)
  const init = read('core/init/userApi/index.ts')
  assert.match(init, /autoUpdate && api\.sourceUrl/)
  assert.match(init, /user_api_btn_auto_update/)
  const sheet = read('components/PluginInstallSheet.tsx')
  assert.match(sheet, /handleImportScript\(script, target\)/)
})

test('播放页提供专辑入口', () => {
  const vertical = read('screens/PlayDetail/Vertical/components/Header.tsx')
  assert.match(vertical, /onPress=\{handleAlbumPress\}/)
  const horizontal = read('screens/PlayDetail/Horizontal/components/Header.tsx')
  assert.match(horizontal, /onPress=\{handleAlbumPress\}/)
  const songInfo = read('screens/PlayDetail/Vertical/components/SongInfo.tsx')
  assert.match(songInfo, /onPress=\{handleAlbumPress\}/)
  assert.match(songInfo, /albumButton/)
})

test('首页推荐竖卡逆向移植三套样式与平台随机映射', () => {
  const page = read('screens/Home/Vertical/HomePage.tsx')
  assert.match(page, /<FeatureCardView/)
  assert.match(page, /platform=\{feed\.source\}/)
  assert.match(page, /covers=\{covers\}/)
  const card = read('screens/Home/Vertical/FeatureCard.tsx')
  assert.match(card, /const VARIANTS = \['editorial', 'aurora', 'vinyl'\]/)
  assert.match(card, /PLATFORM_VARIANT/)
  assert.match(card, /tx: shuffled\[0\]/)
  assert.match(card, /wy: shuffled\[1\]/)
  assert.match(card, /kg: shuffled\[2\]/)
  assert.match(card, /const EditorialCard = /)
  assert.match(card, /const AuroraCard = /)
  assert.match(card, /const VinylCard = /)
})

test('逐字歌词默认颜色为粉红并保留动态取色对比度', () => {
  const defaults = read('config/defaultSetting.ts')
  assert.match(defaults, /'player\.wordLyricPlayedColor': '#ef6976'/)
  assert.match(defaults, /'player\.wordLyricUnplayColor': '#d0d0d0'/)
  const colors = read('utils/hooks/useLyricColors.ts')
  assert.match(colors, /isLightText \? 0\.46 : 0\.44/)
  assert.match(colors, /isLightText \? 0\.34 : 0\.3/)
})

test('歌词时钟在播放详情页根部持续驱动', () => {
  const page = read('screens/PlayDetail/index.tsx')
  assert.match(page, /useLyricClockTicker\(\)/)
  const clock = read('core/player/lyricClock.ts')
  assert.match(clock, /export function useLyricClockTicker/)
  const list = read('screens/PlayDetail/components/QueLyricList.tsx')
  assert.doesNotMatch(list, /tickLyricClock\(\)/)
})

test('上游近期通用修复已同步到本地：事件发送保护、开关单色、构建信息、备份拆分、音源去重、存储校验', () => {
  const javaRoot = path.resolve(
    process.cwd(),
    'android/app/src/main/java/com/lxwalnut/music/mobile'
  )
  for (const rel of ['lyric/LyricEvent.java', 'userApi/UtilsEvent.java', 'utils/UtilsEvent.java']) {
    const src = fs.readFileSync(path.join(javaRoot, rel), 'utf8')
    assert.match(src, /hasActiveReactInstance\(\)/, `${rel} 发送事件前必须检查 React 实例`)
    assert.match(src, /catch \(Exception e\)/, `${rel} 事件发送必须捕获异常`)
  }
  const switchSrc = read('components/common/Switch.tsx')
  assert.doesNotMatch(switchSrc, /trackStyle/)
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'))
  assert.match(pkg.scripts['prebundle-android'] ?? '', /generate-build-info/)
  assert.match(pkg.scripts['prebuild-test'] ?? '', /generate-build-info/)
  const gradle = fs.readFileSync(
    path.resolve(process.cwd(), 'android/app/build.gradle'),
    'utf8'
  )
  assert.match(gradle, /generateBuildInfo/)
  assert.match(gradle, /scripts\/generate-build-info\.js/)
  const types = read('types/config_files.d.ts')
  assert.match(types, /userApis: boolean/)
  const part = read('screens/Home/Views/Setting/settings/Backup/Part.tsx')
  assert.match(part, /userApis: true/)
  assert.match(part, /saved\?\.userApis \?\? saved\?\.settings/)
  const actions = read('screens/Home/Views/Setting/settings/Backup/actions.ts')
  assert.match(actions, /storedSelection\?\.userApis \?\? !!data\.userApis/)
  assert.doesNotMatch(actions, /!!data\.settings \|\| !!data\.userApis/)
  const sync = read('core/sync/syncHelpers.ts')
  assert.match(sync, /if \(actualSelection\.userApis\)/)
  assert.match(sync, /if \(selection\.userApis && data\.userApis\) await overwriteUserApis/)
  assert.match(sync, /DEVICE_SOURCE_KEYS/)
  const deeplink = read('core/init/deeplink/fileAction.ts')
  assert.match(deeplink, /userApis: true/)
  const data = read('utils/data.ts')
  assert.match(data, /Promise<LX\.UserApi\.UserApiInfo \| null>/)
  assert.match(data, /=== script\) return null/)
  const userApi = read('core/userApi.ts')
  assert.match(userApi, /if \(!info\) return false/)
  const editAction = read('screens/Home/Views/Setting/settings/Basic/UserApiEditModal/action.ts')
  assert.match(editAction, /user_api_import_duplicate_tip/)
  assert.match(editAction, /user_api_import_batch_skipped_tip/)
  const storage = read('plugins/storage.ts')
  assert.match(storage, /part === marker \+ key \+ index/)
})
