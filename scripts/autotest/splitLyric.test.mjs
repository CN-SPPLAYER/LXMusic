import { createRequire } from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
const babel = require('@babel/core')
const load = file => {
  const { code } = babel.transformFileSync('src/screens/PlayDetail/components/' + file + '.tsx', {
    configFile: false, babelrc: false,
    plugins: [['@babel/plugin-transform-typescript', { isTSX: true }], ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
  })
  const mod = {}
  const mocks = {
    react: { memo: fn => fn },
    'react-native': { View: 'view', PixelRatio: { get: () => 3 } },
    'react-native-reanimated': { View: 'animated', Text: 'animated-text', useDerivedValue: fn => ({ get value() { return fn() } }), useAnimatedStyle: fn => fn, useSharedValue: value => ({ value }) },
    '@/components/common/Text': 'text',
    '@/core/lyricFont': { useLyricFontFamily: () => 'Chinese' },
    '@/utils/pixelRatio': { setSpText: n => n },
  }
  new Function('require', 'exports', code)(id => mocks[id] ?? require(id), mod)
  return mod.default
}

test('played and unplayed glyphs use disjoint intervals with one common origin across seeks', () => {
  const clip = { value: 0 }
  const playedOpacity = { value: 1 }
  const row = load('SplitLyricText')({ width: 105, clip, playedOpacity, text: 'ABC', size: 18, style: { lineHeight: 24 }, played: '#ff0000', unplayed: '#ffffff' })
  const [left, right] = row.props.children
  const leftInner = left.props.children
  const leftText = leftInner.props.children
  const rightInner = right.props.children
  const rightText = rightInner.props.children
  assert.equal(leftText.type, 'animated-text')
  assert.equal(rightText.type, 'animated-text')
  assert.equal(leftText.props.style[0], rightText.props.style[0])
  assert.equal(leftText.props.style[1].textShadowRadius, 0)
  assert.equal(leftText.props.style[1].fontFamily, 'Chinese')
  assert.equal(leftText.props.style[1].fontSize, 18)
  assert.equal(leftText.props.style[2].color, '#ff0000')
  assert.equal(rightText.props.style[2].color, '#ffffff')
  assert.deepEqual(left.props.style[2](), { opacity: 1 })
  for (const x of [0, 12.5, 62.75, 105, 0, 43]) {
    clip.value = x
    const edge = Math.round(x * 3) / 3
    const leftShift = left.props.style[1]().transform[0].translateX
    const leftChildShift = leftInner.props.style[1]().transform[0].translateX
    const rightShift = right.props.style[1]().transform[0].translateX
    const rightChildShift = rightInner.props.style[1]().transform[0].translateX
    assert.equal(leftShift, edge - 105)
    assert.equal(rightShift, edge)
    assert.equal(leftShift + leftChildShift, 0)
    assert.equal(rightShift + rightChildShift, 0)
  }
  playedOpacity.value = 0.5
  clip.value = 43
  assert.deepEqual(left.props.style[2](), { opacity: 0.5 })
  assert.equal(right.props.style[1]().transform[0].translateX, 0)
})
