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

test('Que 逐字行使用单画布与单时钟状态并保留 QueMusic 逐字动效', () => {
  const word = read('src/screens/PlayDetail/components/QueWordLine.tsx')
  assert.match(word, /useQueTypeface/)
  assert.match(word, /<Canvas style=\{\{ width, height: layout\.height \}\}>/)
  assert.match(word, /const uniforms = useDerivedValue\(\(\) =>/)
  assert.match(word, /uniforms=\{uniforms as unknown as Uniforms\}/)
  assert.match(word, /unsungAlpha: isCurrent \? 0\.4 : 0\.26/)
  assert.doesNotMatch(word, /numberOfLines=\{1\}/)
  const nominees = word.match(/<Canvas/g) ?? []
  assert.equal(nominees.length, 1)
  assert.doesNotMatch(word, /withTiming/)
  assert.doesNotMatch(word, /useAnimatedReaction/)
  assert.doesNotMatch(word, /useAnimatedStyle/)
  assert.doesNotMatch(word, /useSharedValue/)
  const image = read('src/core/queWordImage.ts')
  assert.match(image, /setEmbolden\(true\)/)
  assert.match(image, /MAX_CACHE_ENTRIES/)
  const list = read('src/screens/PlayDetail/components/QueLyricList.tsx')
  assert.match(list, /wordMatchesText/)
  assert.match(list, /<QueWordLine/)
  assert.match(list, /textColor=\{textColor\}/)
  assert.match(list, /nextLineTime=\{nextLineTime\}/)
  assert.match(list, /nextWords=\{nextWord\}/)
  assert.match(list, /position\.value \+ 150/)
  assert.doesNotMatch(list, /BlurBackdropView/)
  assert.doesNotMatch(list, /ImageShader/)
  const page = read('src/screens/PlayDetail/index.tsx')
  assert.match(page, /useLyricClockTicker\(\)/)
})

test('逐字推进由连续歌词时钟经单一线级状态驱动，不依赖逐词动画', () => {
  const word = read('src/screens/PlayDetail/components/QueWordLine.tsx')
  assert.match(word, /const elapsed = now - startMs/)
  assert.match(word, /const fillPx = Math\.min\(fullWidth, Math\.max\(0, \(elapsed \/ wordDuration\) \* wordWidth\)\)/)
  assert.match(word, /progressOpacity \* \(1\.0 - m\)/)
  assert.match(word, /getQueWordImage\(word\.text, glyphSize, glyphHeight, typeface, fontKey, bold, dpr\)/)
  const list = read('src/screens/PlayDetail/components/QueLyricList.tsx')
  assert.match(list, /nextWord=\{wordLines\[index \+ 1\] \?\? null\}/)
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
