import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const babel = require('@babel/core')
const clock = { value: 0 }
const timeline = require('../../.tmp/autotest/src/core/player/lyricTimeline.js')
const font = { getTextWidth: text => text.length * 20, getMetrics: () => ({ ascent: -16, descent: 4 }), setEmbolden() {} }
const modules = {
  react: { memo: fn => fn, useMemo: fn => fn() },
  'react-native-reanimated': { useDerivedValue: fn => ({ get value() { return fn() } }) },
  '@shopify/react-native-skia': { Canvas: 'canvas', Text: 'text', LinearGradient: 'gradient', Skia: { Font: () => font } },
  '@/core/queLyricFont': { useQueTypeface: () => ({ typeface: {} }) },
  '@/core/player/lyricClock': { getCurrentPositionMsShared: () => clock },
  '@/core/player/lyricTimeline': timeline,
  '@/utils/color': require('../../.tmp/autotest/src/utils/color.js'),
}
const code = babel.transformFileSync('src/screens/PlayDetail/components/QueWordLine.tsx', {
  configFile: false, babelrc: false,
  plugins: [['@babel/plugin-transform-typescript', { isTSX: true }], ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
}).code
const exports = {}
new Function('require', 'exports', code)(id => modules[id] ?? require(id), exports)
const props = {
  words: [{ text: 'ABCD', startTime: 100, time: 800 }], lineTime: 1000, nextLineTime: 2200,
  width: 40, fontSize: 20, lineHeight: 30, fontWeight: '400', textAlign: 'left',
  playedColor: '#ff0000', unplayedColor: '#808080', fallback: null,
}

test('wrapped words preserve both halves of a timed token', () => {
  const canvas = exports.default(props)
  assert.ok(canvas, 'word wider than viewport lost its timed layout')
  const rows = canvas.props.children.map(child => child.type(child.props))
  assert.deepEqual(rows.map(row => row.props.text), ['AB', 'CD'])
  const frame = now => {
    clock.value = now
    return rows.map(row => row.props.children.props.end.value.x - row.props.x)
  }
  assert.deepEqual(frame(1099), [0, 0])
  assert.deepEqual(frame(1300), [28, 0])
  assert.deepEqual(frame(1700), [56, 28])
  assert.deepEqual(frame(2200), [0, 0])
  assert.deepEqual(frame(1300), [28, 0])
})

test('preloaded full page and preview paint identical glyph colors without a white image layer', () => {
  clock.value = 0
  for (const singleLine of [false, true]) {
    const child = exports.default({ ...props, width: 200, singleLine }).props.children[0]
    const glyph = child.type(child.props)
    assert.equal(glyph.type, 'text')
    clock.value = 1500
    const paint = glyph.props.children.props
    assert.deepEqual(paint.colors, ['#ff0000', 'rgba(128, 128, 128, 0.4)'])
    assert.equal(paint.end.value.x, 48)
    assert.equal(paint.start.value.x, 32)
    clock.value = 2200
    assert.equal(paint.end.value.x, 0)
  }
})

test('current line starts at its timestamp and aligns to measured offsets', () => {
  assert.equal(timeline.activeLyricIndex([1000, 2200], 999), -1)
  assert.equal(timeline.activeLyricIndex([1000, 2200], 1000), 0)
  assert.equal(timeline.activeLyricIndex([], 5000), -1)
  assert.equal(timeline.lyricScrollOffset([160, 230, 350], 2), 190)
  assert.equal(timeline.lyricScrollOffset([160, 260, 380], 2), 220)
  assert.equal(timeline.lyricScrollOffset([160], -1), 0)
})

test('QueMusic row delay grows from above to below the current line', () => {
  assert.deepEqual(timeline.lyricSpring(-4, 0), { delay: 0, duration: 460, dampingRatio: 0.8 })
  assert.deepEqual(timeline.lyricSpring(0, 2), { delay: 4 ** 1.2 * 24, duration: 588, dampingRatio: 0.7 })
  assert.equal(timeline.lyricSpring(8, 4).duration, 844)
})

test('only the current list row owns a timed renderer, including after a backwards seek', () => {
  const stubs = {
    ...modules,
    react: { ...modules.react, useCallback: fn => fn, useRef: current => ({ current }), useEffect() {}, useState: value => [value?.height === 0 ? { width: 360, height: 600 } : value] },
    'react-native': { StyleSheet: { create: s => s }, View: 'view', FlatList: 'list' },
    'react-native-reanimated': { View: 'animated', useSharedValue: value => ({ value }), useAnimatedStyle: fn => fn() },
    '@/core/lyricFont': { useLyricFontFamily: () => 'Chinese' },
    '@/store/setting/hook': { useSettingValue: () => false },
    '@/store/theme/hook': { useTheme: () => ({}) },
    '@/utils/hooks/useLyricColors': () => ({ active: '#ff0000', wordUnplayed: '#808080' }),
    './QueWordLine': exports.default,
    './LyricWord': 'fallback', '@/components/common/Text': 'plain',
  }
  const listModule = {}
  const source = babel.transformFileSync('src/screens/PlayDetail/components/QueLyricList.tsx', {
    configFile: false, babelrc: false,
    plugins: [['@babel/plugin-transform-typescript', { isTSX: true }], ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
  }).code
  new Function('require', 'exports', source)(id => stubs[id] ?? (id === 'react/jsx-runtime' ? require(id) : {}), listModule)
  const lyricLines = Array.from({length: 6}, (_, i) => ({ time: 1000 + i * 1200, text: 'ABCD', extendedLyrics: [] }))
  for (const activeLine of [1, 4, 0, -1]) {
    const page = listModule.default({ ...props, lyricLines, activeLine, wordLines: lyricLines.map(() => props.words), shouldShowWordLyric: true })
    const list = page.props.children
    const timed = []
    lyricLines.forEach((item, index) => {
      const el = list.props.renderItem({ item, index })
      const row = el.type(el.props)
      const content = row.props.children.props.children.props.children[0]
      if (content.type === exports.default) timed.push(index)
      else assert.equal(content.props.children.props.color, '#808080')
    })
    assert.deepEqual(timed, activeLine < 0 ? [] : [activeLine])
  }
})
