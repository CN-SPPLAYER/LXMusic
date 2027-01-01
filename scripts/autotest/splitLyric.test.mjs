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
    'react-native-reanimated': { View: 'animated', useDerivedValue: fn => ({ get value() { return fn() } }), useAnimatedStyle: fn => fn },
    '@/components/common/Text': 'text',
  }
  new Function('require', 'exports', code)(id => mocks[id] ?? require(id), mod)
  return mod.default
}

test('played and unplayed glyphs use disjoint intervals with one common origin across seeks', () => {
  const clip = { value: 0 }
  const row = load('SplitLyricText')({ width: 105, clip, text: 'ABC', size: 18, style: { lineHeight: 24 }, played: '#ff0000', unplayed: '#ffffff' })
  const [left, right] = row.props.children
  const inner = right.props.children
  assert.equal(left.props.children.props.style, inner.props.children.props.style)
  assert.equal(left.props.children.props.style[1].textShadowRadius, 0)
  assert.equal(left.props.children.props.color, '#ff0000')
  assert.equal(inner.props.children.props.color, '#ffffff')
  for (const x of [0, 12.5, 62.75, 105, 0, 43]) {
    clip.value = x
    const edge = left.props.style[1]().width
    const start = right.props.style[1]().left
    assert.equal(edge, Math.round(x * 3) / 3)
    assert.equal(edge, start)
    assert.equal(start + inner.props.style[1]().transform[0].translateX, 0)
  }
})
