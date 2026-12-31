import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(process.cwd())
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')

test('Que 歌词动画设置项默认值与类型齐全', () => {
  const defaults = read('src/config/defaultSetting.ts')
  const types = read('src/types/app_setting.d.ts')
  for (const key of [
    'player.queLyricFlowStyle',
    'player.queLyricMaskBlur',
    'player.queSpringValue',
    'player.isEnablePlayFade',
  ]) {
    assert.match(defaults, new RegExp(`'${key.replace('.', '\\.')}':`))
    assert.match(types, new RegExp(`'${key.replace('.', '\\.')}':`))
  }
  assert.match(defaults, /'player\.queLyricFlowStyle': 1/)
  assert.match(defaults, /'player\.queSpringValue': 2/)
  assert.match(defaults, /'player\.isEnablePlayFade': true/)
})

test('逐字行由官方 SkiaWordLine 的测量字形与裁切宽度驱动', () => {
  const fill = read('src/screens/PlayDetail/components/SkiaWordLine.tsx')
  assert.match(fill, /Skia\.ParagraphBuilder\.Make/)
  assert.match(fill, /getRectsForRange\(i, i \+ 1\)/)
  assert.match(fill, /const clip = useDerivedValue\(\(\) =>/)
  assert.match(fill, /useAnimatedStyle\(\(\) => \(\{ width: clip\.value \}\)\)/)
  assert.match(fill, /const t1 = isLast \? lineEndTime : times\[i \+ 1\]/)
  assert.match(fill, /positionMs\.value \+ 120/)
  const word = read('src/screens/PlayDetail/components/LyricWord.tsx')
  assert.match(word, /<SkiaWordLine/)
  const page = read('src/screens/PlayDetail/index.tsx')
  assert.match(page, /useLyricClockTicker\(\)/)
})

test('歌词页与封面页使用原仓库 FlatList 与 useLrcPlay 驱动歌词轮换', () => {
  for (const file of [
    'src/screens/PlayDetail/Vertical/Lyric.tsx',
    'src/screens/PlayDetail/Horizontal/Lyric.tsx',
    'src/screens/PlayDetail/components/MiniLyric.tsx',
  ]) {
    const src = read(file)
    assert.match(src, /useLrcPlay/)
    assert.doesNotMatch(src, /useActiveLyricLine/)
  }
  for (const file of [
    'src/screens/PlayDetail/Vertical/Lyric.tsx',
    'src/screens/PlayDetail/Horizontal/Lyric.tsx',
  ]) {
    const src = read(file)
    assert.match(src, /FlatList/)
    assert.match(src, /onScrollEndDrag/)
    assert.match(src, /5000/)
    assert.match(src, /scrollToIndex/)
  }
  const horizontal = read('src/screens/PlayDetail/Horizontal/Lyric.tsx')
  assert.match(horizontal, /scrollToIndex\(\{ index, animated: true, viewPosition: 0\.42 \}\)/)
  const vertical = read('src/screens/PlayDetail/Vertical/Lyric.tsx')
  assert.match(vertical, /handleScrollToActive\(lineRef\.current\.line, true\)/)
})

test('封面页歌词固定五行含翻译且保留旧行淡出动画', () => {
  const mini = read('src/screens/PlayDetail/components/MiniLyric.tsx')
  assert.match(mini, /const MAX_PREVIEW_ROWS = 5/)
  assert.match(mini, /line\.extendedLyrics\.find\(\(lrc\) => lrc\.trim\(\) !== ''\)/)
  assert.match(mini, /outgoingIndex != null && outgoingLyric \?/)
  assert.match(mini, /opacity: interpolate\(handoff\.value, \[0, 0\.4, 1\], \[1, 0, 0\]/)
  assert.match(mini, /renderLine\(outgoingIndex, \{ karaoke: false, dim: true \}\)/)
})

test('本地歌词时钟保持连续推进与寻址校准', () => {
  const clock = read('src/core/player/lyricClock.ts')
  assert.match(clock, /runOnUI\(applyPlaybackSync\)/)
  assert.match(clock, /const projectedTarget = targetMs \+ elapsed \* rate/)
  assert.match(clock, /runOnUI\(freezeLyricClock\)/)
  assert.match(clock, /export function useLyricClockTicker/)
  const progress = read('src/core/init/player/playProgress.ts')
  assert.match(progress, /if \(seekPending\) return/)
  assert.match(progress, /resetLyricClock\(time \* 1000, playerState\.isPlay, rate\)/)
  assert.match(progress, /if \(version !== seekVersion \|\| !seekPending\) return/)
  assert.match(progress, /pauseLyricClock\(\)/)
})

test('逐字默认颜色为粉红且旧版被清空的颜色会自动恢复', () => {
  const defaults = read('src/config/defaultSetting.ts')
  assert.match(defaults, /'player\.wordLyricPlayedColor': '#ef6976'/)
  assert.match(defaults, /'player\.wordLyricUnplayColor': '#d0d0d0'/)
  const setting = read('src/config/setting.ts')
  assert.match(setting, /setting\['player\.wordLyricPlayedColor'\] === ''/)
  assert.match(setting, /setting\['player\.wordLyricPlayedColor'\] = '#ef6976'/)
  const colors = read('src/utils/hooks/useLyricColors.ts')
  assert.match(colors, /active: customPlayed \|\| ink/)
})

test('播放详情页封面页浮层迷你歌词接线完整', () => {
  const two = read('src/screens/PlayDetail/Vertical/StyleTwo.tsx')
  assert.match(two, /pageIndex === playerPageIndex \? \(\s*<MiniLyric/)
  const one = read('src/screens/PlayDetail/Vertical/StyleOne.tsx')
  assert.match(one, /pageIndex === 0 \? \(\s*<MiniLyric/)
})

test('Que 背景与暂停淡入淡出接线完整', () => {
  const page = read('src/components/PageContent.tsx')
  assert.match(page, /<QueMeshBackground pic=\{pic\} \/>/)
  assert.match(page, /MusicFreeBackground/)
  const bg = read('src/screens/PlayDetail/components/QueMeshBackground.tsx')
  assert.match(bg, /Skia\.RuntimeEffect\.Make/)
  assert.match(bg, /QUE_FLUID_SKSL/)
  assert.match(bg, /QUE_CLASSIC_SKSL/)
  assert.match(bg, /useQueCoverColors/)
  assert.match(bg, /useQueCoverImage/)
  assert.match(bg, /useFrameCallback/)
  assert.match(bg, /pendingDt\.value < 50/)
  const player = read('src/core/player/player.ts')
  assert.match(player, /fadeOutForPause/)
  assert.match(player, /preparePlayFade/)
  assert.match(player, /startPlayFade/)
  assert.doesNotMatch(player, /cancelPlayFade\(false\)/)
  const fade = read('src/core/player/playFade.ts')
  assert.match(fade, /FADE_OUT_MS = 220/)
  assert.match(fade, /FADE_IN_MS = 220/)
  const popup = read('src/screens/PlayDetail/components/SettingPopup/index.tsx')
  assert.match(popup, /<SettingQueLyricEffects \/>/)
})
