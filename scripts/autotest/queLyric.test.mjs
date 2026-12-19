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
    'player.queWaveDisplay',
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
  assert.match(src, /withDelay\([\s\S]{0,80}withSpring\(/)
  assert.match(src, /0\.26 \+ opacityAnime\.value \* 0\.74/)
  assert.match(src, /0\.3 \+ opacityAnime\.value \* 0\.12/)
})

test('Que 逐字行复用 RN 字体裁切与逐字时间轴', () => {
  const word = read('src/screens/PlayDetail/components/QueWordLine.tsx')
  assert.match(word, /<KaraokeLine/)
  assert.match(word, /highlightOpacity=\{opacityAnime\}/)
  assert.match(word, /0\.26 \+ opacityAnime\.value \* 0\.74/)
  assert.match(word, /lineEnd/)
  const list = read('src/screens/PlayDetail/components/QueLyricList.tsx')
  assert.match(list, /wordMatchesText/)
  assert.match(list, /<QueWordLine/)
  assert.doesNotMatch(list, /BlurBackdropView/)
  assert.doesNotMatch(list, /ImageShader/)
})

test('Que 背景、音波与暂停淡入淡出接线完整', () => {
  const page = read('src/components/PageContent.tsx')
  assert.match(page, /<QueMeshBackground pic=\{pic\} \/>/)
  const bg = read('src/screens/PlayDetail/components/QueMeshBackground.tsx')
  assert.match(bg, /LinearGradient/)
  assert.match(bg, /blurRadius=\{50\}/)
  assert.match(bg, /theme\['c-primary'\]/)
  assert.doesNotMatch(bg, /useFrameCallback|RuntimeEffect/)
  const wave = read('src/screens/PlayDetail/components/QueWave.tsx')
  assert.match(wave, /const BANDS = 96/)
  assert.match(wave, /const WAVE_HEIGHT = 80/)
  assert.match(wave, /const WAVE_BOTTOM = 78/)
  assert.match(wave, /BlurMask/)
  assert.match(wave, /const WAVE_INTERVAL_MS = 100/)
  const java = read('android/app/src/main/java/com/lxwalnut/music/mobile/wave/QueWaveModule.java')
  assert.match(java, /FFT_SIZE = 1024/)
  assert.match(java, /MIN_FREQ = 30\.0/)
  assert.match(java, /DB_FLOOR = -62\.0/)
  assert.match(java, /DB_RANGE = 56\.0/)
  assert.match(java, /ATTACK = 0\.6/)
  assert.match(java, /RELEASE = 0\.3/)
  const mainApp = read('android/app/src/main/java/com/lxwalnut/music/mobile/MainApplication.java')
  assert.match(mainApp, /packages\.add\(new QueWavePackage\(\)\)/)
  const player = read('src/core/player/player.ts')
  assert.match(player, /fadeOutForPause/)
  assert.match(player, /preparePlayFade/)
  assert.match(player, /startPlayFade/)
  const fade = read('src/core/player/playFade.ts')
  assert.match(fade, /FADE_OUT_MS = 220/)
  assert.match(fade, /FADE_IN_MS = 220/)
  const popup = read('src/screens/PlayDetail/components/SettingPopup/index.tsx')
  assert.match(popup, /<SettingQueLyricEffects \/>/)
})
