import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs'

const require = createRequire(import.meta.url)
const babel = require('@babel/core')

const load = (file, extras = {}) => {
  const mod = {}
  const { code } = babel.transformFileSync('src/screens/PlayDetail/components/' + file + '.tsx', {
    configFile: false,
    babelrc: false,
    plugins: [
      ['@babel/plugin-transform-typescript', { isTSX: true }],
      ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }],
      '@babel/plugin-transform-modules-commonjs',
    ],
  })
  new Function('require', 'exports', code)(id => extras[id] ?? (id === 'react/jsx-runtime' ? require(id) : {}), mod)
  return mod
}

const dots = load('InterludeDots', {
  react: { memo: fn => fn, useMemo: fn => fn() },
  'react-native-reanimated': {
    interpolateColor: (progress, _, colors) => colors[0],
    useAnimatedStyle: fn => fn,
    useDerivedValue: fn => ({ get value() { return fn() } }),
  },
  '@/utils/pixelRatio': { setSpText: n => n },
  '@/core/player/lyricClock': { getCurrentPositionMsShared: () => ({ value: 0 }) },
})

test('interlude frame stays collapsed outside the gap and opens then closes inside it', () => {
  const frame = dots.interludeFrame
  assert.equal(frame(999, 1000, 7000), 0)
  assert.equal(frame(1000, 1000, 7000), 0)
  assert.equal(frame(1100, 1000, 7000), 0)
  assert.equal(frame(1560, 1000, 7000), 1)
  for (let time = 1560; time < 6680; time += 37) assert.equal(frame(time, 1000, 7000), 1)
  assert.equal(frame(6680, 1000, 7000), 1)
  assert.equal(frame(6840, 1000, 7000), 0.5)
  assert.equal(frame(7000, 1000, 7000), 0)
  assert.equal(frame(1500, 1000, Infinity), 0)
})

test('interlude dots animate their own height and center inside the lyric gap', () => {
  const dotsSrc = fs.readFileSync('src/screens/PlayDetail/components/InterludeDots.tsx', 'utf8')
  assert.match(dotsSrc, /height: placeholderHeight \* frame\.value/)
  assert.match(dotsSrc, /overflow: 'hidden'/)
  assert.match(dotsSrc, /translateY: offsetY/)
  const vertical = fs.readFileSync('src/screens/PlayDetail/Vertical/Lyric.tsx', 'utf8')
  assert.match(vertical, /offsetY=\{isSmallWindow \? 6 : 10\}/)
  const horizontal = fs.readFileSync('src/screens/PlayDetail/Horizontal/Lyric.tsx', 'utf8')
  assert.match(horizontal, /offsetY=\{s\(10\)\}/)
})

test('play detail lyric text uses the built-in lyric font family', () => {
  const text = fs.readFileSync('src/components/common/Text.tsx', 'utf8')
  assert.doesNotMatch(text, /'sans-serif'/)
  const split = fs.readFileSync('src/screens/PlayDetail/components/SplitLyricText.tsx', 'utf8')
  assert.doesNotMatch(split, /'sans-serif'/)
  assert.match(split, /useLyricFontFamily\(\)/)
  const detail = fs.readFileSync('src/screens/PlayDetail/index.tsx', 'utf8')
  assert.match(detail, /<SystemFontContext\.Provider value=\{lyricFontFamily\}>/)
  const skia = fs.readFileSync('src/screens/PlayDetail/components/SkiaWordLine.tsx', 'utf8')
  assert.match(skia, /useQueTypeface\(/)
  assert.match(skia, /fontFamilies: \[SKIA_LYRIC_FAMILY\]/)
})
