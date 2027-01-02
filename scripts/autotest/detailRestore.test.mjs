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

test('detail font follows the lyric font family, other pages follow the theme font', () => {
  let detail = null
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
    detail = null
    assert.equal(component({}).props.style.fontFamily, 'custom')
    detail = 'Chinese'
    assert.equal(component({}).props.style.fontFamily, 'Chinese')
    detail = 'lx_lyric_font'
    assert.equal(component({}).props.style.fontFamily, 'lx_lyric_font')
  }
})

test('restored glyph mask follows real timestamps, rewind and completion', () => {
  const clock = { value: 0 }
  const skia = { Skia: { Color: c => c, TypefaceFontProvider: { Make: () => ({ registerFont() {} }) }, ParagraphBuilder: { Make: () => ({
    pushStyle(style) { assert.equal(style.halfLeading, 1); assert.deepEqual(style.fontFamilies, ['lx_lyric_face']) }, addText() {},
    build: () => ({ layout() {}, getHeight: () => 30, getRectsForRange: i => [{ x: i * 20, width: 20 }] }),
  }) } } }
  let reaction
  const baseMocks = {
    react: { memo: fn => fn, useMemo: fn => fn() },
    './SplitLyricText': 'split',
    '@/components/common/Text': 'text',
    'react-native': { View: 'view', PixelRatio: { get: () => 2 } },
    'react-native-reanimated': {
      useDerivedValue: fn => ({ get value() { return fn() } }),
      useSharedValue: value => ({ value }),
      useAnimatedReaction: (prepare, react) => { reaction = { prepare, react } },
      withTiming: (toValue, config) => ({ toValue, config }),
    },
    '@/core/player/lyricClock': { getCurrentPositionMsShared: () => clock },
    '@/utils/pixelRatio': { setSpText: n => n },
    '@/core/queLyricFont': { useQueTypeface: () => ({ typeface: {}, syntheticBold: false }) },
    '@shopify/react-native-skia': skia,
  }
  const { default: Line } = load('screens/PlayDetail/components/SkiaWordLine.tsx', baseMocks)
  const props = { text: 'AB', size: 20, lineHeight: 30, rnWidth: 40, isActive: true, charStartMs: [1000, 1400], lineEndTime: 2000, playedColor: '#ff0000', unplayedColor: '#ffffff' }
  const row = Line(props)
  const split = row.props.children
  assert.equal(split.type, 'split')
  assert.equal(split.props.width, 40)
  assert.equal(split.props.played, '#ff0000')
  assert.equal(split.props.unplayed, '#ffffff')
  const clip = split.props.clip
  assert.deepEqual([999, 1200, 1400, 1700, 2000, 1100].map(t => {
    clock.value = t
    return clip.value
  }), [0, 10, 20, 30, 40, 5])
  const opacity = split.props.playedOpacity
  assert.equal(opacity.value, 1)
  reaction.react(reaction.prepare(), null)
  assert.equal(opacity.value, 1)
  const leaving = Line({ ...props, playedActive: false })
  reaction.react(reaction.prepare(), 1)
  assert.deepEqual(leaving.props.children.props.playedOpacity.value, { toValue: 0, config: { duration: 90 } })
  const interlude = Line({ ...props, interludeStart: 1500 })
  clock.value = 1600
  reaction.react(reaction.prepare(), 1)
  assert.deepEqual(interlude.props.children.props.playedOpacity.value, { toValue: 0, config: { duration: 90 } })
  clock.value = 1100
  const next = Line({ ...props, charStartMs: [2200, 2600], lineEndTime: 2900 })
  assert.equal(next.props.children.props.clip.value, 0)
  clock.value = 2000
  const scaled = Line({ ...props, rnWidth: 20 })
  assert.equal(scaled.props.children.props.clip.value, 20)
  const noSkia = load('screens/PlayDetail/components/SkiaWordLine.tsx', {
    ...baseMocks,
    '@shopify/react-native-skia': { Skia: { Color: c => c, ParagraphBuilder: { Make: () => { throw new Error('no skia') } } } },
  }).default({ ...props, text: 'CD', rnWidth: 40, charStartMs: [1000, 1400], lineEndTime: 2000 })
  assert.equal(noSkia.props.children.props.width, 40)
  assert.equal(noSkia.props.children.props.clip.value, 40)
})
