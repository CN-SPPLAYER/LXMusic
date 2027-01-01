import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const deferred = () => {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}

test('background commits matching artwork and palette only after prefetch; late old results cannot overwrite', async t => {
  t.mock.method(global, 'fetch', async () => ({ ok: false }))
  let state = null
  let effect
  const requests = new Map()
  const preloads = new Map()
  const source = require('@babel/core').transformFileSync('src/core/queCover.ts', {
    configFile: false, babelrc: false,
    plugins: ['@babel/plugin-transform-typescript', '@babel/plugin-transform-modules-commonjs'],
  }).code
  const modules = {
    react: { useState: () => [state, value => { state = value }], useEffect: fn => { effect = fn } },
    'react-native': { Image: { prefetch: pic => {
      const task = deferred()
      preloads.set(pic, task)
      return task.promise
    } } },
    'react-native-fs': { readFile: async () => '' },
    '@shopify/react-native-skia': { Skia: { Data: { fromURI: async () => null } } },
    '@/components/common/Image': { defaultHeaders: {} },
    '@/utils/hooks/coverAnalysis': { analyzeCover: pic => {
      const task = deferred()
      requests.set(pic, task)
      return task.promise
    } },
  }
  const exports = {}
  new Function('require', 'exports', source)(id => modules[id], exports)
  const flush = () => new Promise(resolve => setImmediate(resolve))
  const a = 'https://example.invalid/a'
  const b = 'https://example.invalid/b'
  const c = 'https://example.invalid/c'
  exports.useQueCoverSnapshot(a)
  const cancelA = effect()
  requests.get(a).resolve({ palette: ['#111111', '#222222', '#333333'] })
  await flush()
  assert.equal(state, null)
  preloads.get(a).resolve(true)
  await flush()
  assert.equal(state.pic, a)
  cancelA()
  exports.useQueCoverSnapshot(b)
  const cancelB = effect()
  assert.equal(state.pic, a)
  cancelB()
  exports.useQueCoverSnapshot(c)
  effect()
  requests.get(c).resolve({ palette: ['#ff0000', '#00ff00', '#0000ff'] })
  preloads.get(c).resolve(true)
  await flush()
  assert.equal(state.pic, c)
  assert.deepEqual(state.colors, ['#ff0000', '#00ff00', '#0000ff'])
  requests.get(b).resolve({ palette: ['#ffffff'] })
  preloads.get(b).resolve(true)
  await flush()
  assert.equal(state.pic, c)
})
