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

test('Que 歌词弹簧、等待点与缩放参数对齐 QueMusic', () => {
  const src = read('src/screens/PlayDetail/components/QueLyricList.tsx')
  assert.match(src, /const ALIGN_POS = 0\.32/)
  assert.match(src, /const WAIT_GAP_MIN_MS = 2500/)
  assert.match(src, /const SPRING_BOUNCE_BASE = 0\.2/)
  assert.match(src, /const SPRING_BOUNCE_STEP = 0\.05/)
  assert.match(src, /Math\.pow\(d \+ 4, DELAY_POWER\) \* DELAY_UNIT/)
  assert.match(src, /SPRING_DURATION_BASE \+ \(d \+ 4\) \* DURATION_STEP/)
  assert.match(src, /1\.02/)
  assert.match(src, /duration: 640/)
  assert.match(src, /useFrameCallback/)
  assert.match(src, /omega\.value = 8 \/ durationSec/)
  assert.match(src, /zeta\.value = 1 - 0\.5 \* Math\.min\(1, Math\.max\(0, bounce\)\)/)
  assert.match(src, /Math\.exp\(-z \* w \* dt\)/)
  assert.match(src, /0\.26 \+ opacityAnime\.value \* 0\.74/)
  assert.match(src, /0\.3 \+ opacityAnime\.value \* 0\.12/)
  assert.match(src, /const flowActive = isCurrent \|\| index === currentLine - 1/)
  assert.match(src, /const showFlow = hasWord && flowActive/)
  assert.match(src, /transformOrigin: 'left bottom'/)
  assert.match(src, /linesVersion/)
})

test('逐字行由官方 SkiaWordLine 的测量字形与裁切宽度驱动', () => {
  const fill = read('src/screens/PlayDetail/components/SkiaWordLine.tsx')
  assert.match(fill, /Skia\.ParagraphBuilder\.Make/)
  assert.match(fill, /getRectsForRange\(i, i \+ 1\)/)
  assert.match(fill, /const clip = useDerivedValue\(\(\) =>/)
  assert.match(fill, /useAnimatedStyle\(\(\) => \(\{ width: clip\.value \}\)\)/)
  assert.match(fill, /fullW > 0 \? \{ width: fullW \} : null/)
  assert.match(fill, /const t1 = isLast \? lineEndTime : times\[index \+ 1\]/)
  assert.match(fill, /positionMs\.value \+ aheadMs/)
  const word = read('src/screens/PlayDetail/components/QueWordLine.tsx')
  assert.match(word, /useQueTypeface/)
  assert.match(word, /<SkiaWordLine/)
  assert.match(word, /onTextLayout=\{handleTextLayout\}/)
  assert.match(word, /overlayOpacity=\{opacityAnime\}/)
  assert.match(word, /baseOpacity=\{baseOpacity\}/)
  assert.doesNotMatch(word, /<Canvas/)
  assert.doesNotMatch(word, /ImageShader/)
  assert.doesNotMatch(word, /RuntimeEffect/)
  const list = read('src/screens/PlayDetail/components/QueLyricList.tsx')
  assert.match(list, /wordMatchesText/)
  assert.match(list, /<QueWordLine/)
  assert.match(list, /textColor=\{textColor\}/)
  assert.match(list, /const currentLine =\s*activeLine >= 0 && activeLine < lyricLines\.length \? activeLine : 0/)
  assert.doesNotMatch(list, /setLiveLine/)
  assert.doesNotMatch(list, /BlurBackdropView/)
  assert.doesNotMatch(list, /ImageShader/)
  const page = read('src/screens/PlayDetail/index.tsx')
  assert.match(page, /useLyricClockTicker\(\)/)
})

test('全页歌词与迷你歌词共用连续时钟计算行索引', () => {
  const hook = read('src/screens/PlayDetail/components/useActiveLyricLine.ts')
  assert.match(hook, /getCurrentPositionMsShared\(\)/)
  assert.match(hook, /findLyricLineIndex\(lineTimes, position\.value, aheadMs\)/)
  assert.match(hook, /runOnJS\(applyLine\)\(line, epoch\)/)
  for (const file of [
    'src/screens/PlayDetail/Vertical/Lyric.tsx',
    'src/screens/PlayDetail/Horizontal/Lyric.tsx',
    'src/screens/PlayDetail/components/MiniLyric.tsx',
  ]) {
    const src = read(file)
    assert.match(src, /useActiveLyricLine\(lyricLines/)
    assert.doesNotMatch(src, /useLrcPlay/)
  }
  const timeline = read('src/core/player/lyricTimeline.ts')
  assert.match(timeline, /LYRIC_LINE_AHEAD_MS = 150/)
  assert.match(timeline, /return index < 0 \? 0 : index/)
  const clock = read('src/core/player/lyricClock.ts')
  assert.match(clock, /runOnUI\(applyPlaybackSync\)/)
  assert.match(clock, /const projectedTarget = targetMs \+ elapsed \* rate/)
  assert.match(clock, /runOnUI\(freezeLyricClock\)/)
  const progress = read('src/core/init/player/playProgress.ts')
  assert.match(progress, /if \(seekPending\) return/)
  assert.match(progress, /resetLyricClock\(time \* 1000, playerState\.isPlay, rate\)/)
  assert.match(progress, /if \(version !== seekVersion \|\| !seekPending\) return/)
  assert.match(progress, /pauseLyricClock\(\)/)
})

test('封面页与歌词页共用同一逐字裁切实现，不再异步测字导致跳变', () => {
  const karaoke = read('src/screens/PlayDetail/components/KaraokeLine.tsx')
  assert.match(karaoke, /<SkiaWordLine/)
  assert.match(karaoke, /charStartMs=\{chars\}/)
  assert.match(karaoke, /lineEndTime=\{lineEnd\}/)
  assert.doesNotMatch(karaoke, /onLayout/)
  assert.doesNotMatch(karaoke, /edges/)
  const word = read('src/screens/PlayDetail/components/LyricWord.tsx')
  assert.match(word, /lineEnd=\{skia\.lineEnd\}/)
  assert.doesNotMatch(word, /lineEndCap/)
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

test('播放详情页不常驻跑马灯 rAF 与大面积溶解粒子', () => {
  const word = read('src/screens/PlayDetail/components/LyricWord.tsx')
  assert.doesNotMatch(word, /requestAnimationFrame\(tick\)/)
  assert.doesNotMatch(word, /playerState\.progress\.nowPlayTime/)
  assert.match(word, /const scrollX = useDerivedValue\(\(\) =>/)
  assert.match(word, /lyricPosition\.value - lineTime/)
  const dissolve = read('src/screens/PlayDetail/components/LyricDissolve.tsx')
  assert.doesNotMatch(dissolve, /DissolveParticle/)
  assert.doesNotMatch(dissolve, /PARTICLE_COUNT/)
  assert.match(dissolve, /runOnJS\(setDissolving\)\(true\)/)
  assert.match(dissolve, /runOnJS\(setCleared\)\(true\)/)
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
