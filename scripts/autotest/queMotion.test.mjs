import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const timeline = require('../../.tmp/autotest/src/core/player/lyricTimeline.js')
const { code } = require('@babel/core').transformFileSync('src/screens/PlayDetail/components/QueWordLine.tsx', {
  configFile: false, babelrc: false,
  plugins: [['@babel/plugin-transform-typescript', { isTSX: true }], ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
})
const mod = {}
new Function('require', 'exports', code)(id => id === 'react' ? { memo: fn => fn } : {}, mod)
test('QueMusic default bounce converts to the native oscillator coefficients', () => {
  const current = timeline.lyricSpring(0)
  assert.equal(current.dampingRatio, 0.85)
  assert.equal(current.delay, 4 ** 1.2 * 24)
  assert.equal(current.duration, 588)
  assert.equal(timeline.lyricSpring(-4).delay, 0)
  assert.equal(timeline.lyricSpring(-4).duration, 460)
  assert.equal(timeline.lyricSpring(8).delay, 460)
  assert.equal(timeline.lyricSpring(8).duration, 844)
  assert.equal(timeline.lyricSpring(20).duration, 1228)
  const config = timeline.queSpringConfig(460, 100)
  assert.equal(config.mass, 1)
  assert.equal(config.stiffness, (8000 / 460) ** 2)
  assert.ok(Math.abs(config.damping - 2 * 0.85 * 8000 / 460) < 0.000001)
  assert.equal(config.restDisplacementThreshold, 0.01)
})
test('word lift stays continuous at a line boundary and resets over 640ms', () => {
  const lift = mod.computeLiftOffset
  const before = lift(1999.999, 1000, 1240, 2000)
  const at = lift(2000, 1000, 1240, 2000)
  assert.ok(Math.abs(before - at) < 0.00001)
  assert.ok(at < -2)
  assert.ok(Math.abs(lift(2320, 1000, 1240, 2000) - at / 2) < 0.00001)
  assert.equal(lift(2640, 1000, 1240, 2000), 0)
  assert.equal(lift(999, 1000, 1240, 2000), 0)
})
