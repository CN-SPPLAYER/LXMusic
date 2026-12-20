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
})

test('Que 逐字行复用 RN 字体裁切与逐字时间轴', () => {
  const word = read('src/screens/PlayDetail/components/QueWordLine.tsx')
  assert.match(word, /<KaraokeLine/)
  assert.match(word, /highlightOpacity=\{opacityAnime\}/)
  assert.match(word, /progressOpacity \* \(1\.0 - m\)/)
  assert.match(word, /unsungAlpha: isCurrent \? 0\.4 : 0\.26/)
  assert.match(word, /toCssRgba\(parseColor\(unplayedColor\), isCurrent \? 0\.4 : 0\.26\)/)
  assert.doesNotMatch(word, /opacityStyle/)
  assert.match(word, /lineEnd/)
  assert.match(word, /flowActive && position\.value \+ WORD_AHEAD_MS > startMs/)
  assert.match(word, /isCurrent && position\.value \+ WORD_AHEAD_MS > startMs/)
  assert.match(word, /PixelRatio\.getFontScale\(\)/)
  const image = read('src/core/queWordImage.ts')
  assert.match(image, /setEmbolden\(true\)/)
  const list = read('src/screens/PlayDetail/components/QueLyricList.tsx')
  assert.match(list, /wordMatchesText/)
  assert.match(list, /<QueWordLine/)
  assert.doesNotMatch(list, /BlurBackdropView/)
  assert.doesNotMatch(list, /ImageShader/)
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
