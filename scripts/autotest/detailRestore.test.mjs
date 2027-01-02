import { createRequire } from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
function load(path, mocks) {
  const { code } = require('@babel/core').transformFileSync('src/' + path, {
    configFile: false, babelrc: false,
    plugins: [['@babel/plugin-transform-typescript', { isTSX: true }], ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
  })
  const mod = {}
  new Function('require', 'exports', code)(id => mocks[id] ?? (id === 'react/jsx-runtime' ? require(id) : {}), mod)
  return mod
}

test('switching A B A ignores both earlier artwork requests even for the same track object', async t => {
  const state = { musicInfo: { pic: null } }
  const original = global.app_event
  let changes = 0
  global.app_event = { picUpdated: () => changes++ }
  t.after(() => { global.app_event = original })
  const pending = []
  const { applyCover } = load('core/player/cover.ts', {
    '@/store/player/state': state,
    '@/core/music': { getPicPath: () => new Promise(resolve => pending.push(resolve)) },
    './playInfo': { setMusicInfo: data => Object.assign(state.musicInfo, data) },
  })
  const a = { id: 'a' }
  const calls = [a, { id: 'b' }, a].map(musicInfo => {
    state.playMusicInfo = { musicInfo }
    return applyCover(state.playMusicInfo)
  })
  pending[2]('current-a')
  pending[1]('late-b')
  pending[0]('old-a')
  await Promise.all(calls)
  assert.equal(state.musicInfo.pic, 'current-a')
  assert.equal(changes, 1)
})

test('system font is scoped to detail, including animated text', () => {
  let detail = false
  const { default: Text, AnimatedColorText } = load('components/common/Text.tsx', {
    react: { createContext: () => ({}), useContext: () => detail, memo: fn => fn },
    'react-native': { StyleSheet: { compose: (a, b) => ({ ...a, ...b }) }, Text: 'text', Animated: { Text: 'animated' } },
    '@/store/theme/hook': { useTheme: () => ({ 'font-family': 'custom' }), useTextShadow: () => false },
    '@/utils/nativeModules/font': { CUSTOM_FONT_FAMILY: 'custom' },
    '@/utils/hooks/useAnimateNumber': { useAnimateNumber: n => [n] },
    '@/utils/hooks/useAnimateColor': { useAnimateColor: c => [c] },
    '@/utils/pixelRatio': { setSpText: n => n },
  })
  for (const component of [Text, AnimatedColorText]) {
    detail = false
    assert.equal(component({}).props.style.fontFamily, 'custom')
    detail = true
    assert.equal(component({}).props.style.fontFamily, 'sans-serif')
  }
})

test('restored glyph mask follows real timestamps, rewind and completion', () => {
  const clock = { value: 0 }
  const skia = { Skia: { Color: c => c, ParagraphBuilder: { Make: () => ({
    pushStyle(style) { assert.equal(style.halfLeading, 1); assert.equal(style.fontFamilies, undefined) }, addText() {},
    build: () => ({ layout() {}, getHeight: () => 30, getRectsForRange: i => [{ x: i * 20, width: 20 }] }),
  }) } } }
  const baseMocks = {
    react: { memo: fn => fn, useCallback: fn => fn, useState: v => [v], useLayoutEffect() {}, useMemo: fn => fn() },
    '@/components/common/Text': 'text',
    'react-native': { View: 'view', PixelRatio: { get: () => 2 } },
    'react-native-reanimated': { View: 'mask', useDerivedValue: fn => ({ get value() { return fn() } }), useAnimatedStyle: fn => fn },
    '@/core/player/lyricClock': { getCurrentPositionMsShared: () => clock },
    '@/utils/pixelRatio': { setSpText: n => n },
    '@shopify/react-native-skia': skia,
  }
  const { default: Line } = load('screens/PlayDetail/components/SkiaWordLine.tsx', baseMocks)
  const props = { text: 'AB', size: 20, lineHeight: 30, rnWidth: 40, isActive: true, charStartMs: [1000, 1400], lineEndTime: 2000, playedColor: '#ff0000', unplayedColor: '#ffffff' }
  const row = Line(props)
  const [base, overlay] = row.props.children
  assert.equal(base.type, 'text')
  assert.equal(base.props.color, '#ffffff')
  assert.equal(base.props.style[1].width, 40)
  assert.equal(overlay.type, 'mask')
  assert.equal(overlay.props.style[1]().width, 0)
  assert.equal(overlay.props.children.type, 'text')
  assert.equal(overlay.props.children.props.color, '#ff0000')
  assert.equal(overlay.props.children.props.style[1].width, 40)
  const mask = overlay.props.style[1]
  assert.deepEqual([999, 1200, 1400, 1700, 2000, 1100].map(t => {
    clock.value = t
    return mask().width
  }), [0, 10, 20, 30, 40, 5])
  const next = Line({ ...props, charStartMs: [2200, 2600], lineEndTime: 2900 })
  clock.value = 1100
  assert.equal(next.props.children[1].props.style[1]().width, 0)
  clock.value = 2000
  const scaled = Line({ ...props, rnWidth: 20 })
  assert.equal(scaled.props.children[1].props.style[1]().width, 20)
  const noSkia = load('screens/PlayDetail/components/SkiaWordLine.tsx', {
    ...baseMocks,
    '@shopify/react-native-skia': { Skia: { Color: c => c, ParagraphBuilder: { Make: () => { throw new Error('no skia') } } } },
  }).default({ ...props, text: 'CD', rnWidth: 40, charStartMs: [1000, 1400], lineEndTime: 2000 })
  assert.equal(noSkia.props.children[0].props.color, '#ffffff')
  assert.equal(noSkia.props.children[1].props.children.props.color, '#ff0000')
  assert.equal(noSkia.props.children[1].props.style[1]().width, 40)
})
