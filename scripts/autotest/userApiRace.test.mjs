import { createRequire } from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'

const require = createRequire(import.meta.url)
const babel = require('@babel/core')
const load = (path, mocks) => {
  const { code } = babel.transformFileSync('src/' + path, {
    configFile: false,
    babelrc: false,
    plugins: [
      ['@babel/plugin-transform-typescript', { isTSX: false }],
      '@babel/plugin-transform-modules-commonjs',
    ],
  })
  const mod = {}
  new Function('require', 'exports', code)(id => mocks[id] ?? require(id), mod)
  return mod
}

const { raceUserApiMusicUrl, planRaceUserApiIds } = load('core/userApiRace.ts', {})

const candidate = (resolve, cancel) => ({
  adapter: {
    getMusicUrl: () => ({
      canceleFn: cancel,
      promise: resolve,
    }),
  },
  songInfo: { id: '1' },
  quality: '128k',
})

test('fastest valid music url wins and losing requests are cancelled', async () => {
  const cancelled = []
  let resolveFast
  let resolveSlow
  const fast = candidate(new Promise(r => { resolveFast = r }), () => cancelled.push('fast'))
  const slow = candidate(new Promise(r => { resolveSlow = r }), () => cancelled.push('slow'))
  const failed = candidate(Promise.reject(new Error('bad')), () => cancelled.push('failed'))
  const race = raceUserApiMusicUrl([slow, failed, fast])
  resolveFast({ url: 'https://fast.example/1.m4a', type: '128k', isQualityFallback: false })
  const result = await race
  assert.equal(result.url, 'https://fast.example/1.m4a')
  assert.deepEqual(cancelled, ['slow', 'failed', 'fast'])
  resolveSlow({ url: 'https://slow.example/1.m4a', type: '128k', isQualityFallback: false })
})

test('invalid urls are skipped and all failures reject', async () => {
  const empty = candidate(Promise.resolve({ url: '', type: '128k' }), () => {})
  const valid = candidate(Promise.resolve({ url: 'https://ok.example/2.m4a', type: '320k', isQualityFallback: false }), () => {})
  assert.equal((await raceUserApiMusicUrl([empty, valid])).url, 'https://ok.example/2.m4a')
  await assert.rejects(
    raceUserApiMusicUrl([
      candidate(Promise.reject(new Error('first')), () => {}),
      candidate(Promise.resolve({ url: '', type: '128k' }), () => {}),
    ]),
    /all music url sources failed|first|invalid plugin URL response/
  )
  await assert.rejects(raceUserApiMusicUrl([]), /no available music url source/)
})

test('global mode races all enabled cloud plugins', () => {
  const ids = planRaceUserApiIds('kw', {
    apiSource: 'user_api_cloud',
    apiSourceMode: 'global',
    apiSourceBySource: {},
    disabledUserApis: ['user_api_cloud_b'],
    cloudApiIds: ['user_api_cloud', 'user_api_cloud_b', 'user_api_cloud_c'],
  })
  assert.deepEqual(ids, ['user_api_cloud', 'user_api_cloud_c'])
})

test('custom plugin is used alone and never races with cloud plugins', () => {
  const ids = planRaceUserApiIds('kw', {
    apiSource: 'user_api_custom',
    apiSourceMode: 'global',
    apiSourceBySource: {},
    disabledUserApis: [],
    cloudApiIds: ['user_api_cloud', 'user_api_cloud_b'],
  })
  assert.deepEqual(ids, ['user_api_custom'])
})

test('platform mode keeps single plugin selection per source', () => {
  const base = {
    apiSource: 'user_api_cloud',
    apiSourceMode: 'platform',
    apiSourceBySource: { kw: 'user_api_cloud_b' },
    disabledUserApis: [],
    cloudApiIds: ['user_api_cloud', 'user_api_cloud_b', 'user_api_cloud_c'],
  }
  assert.deepEqual(planRaceUserApiIds('kw', base), ['user_api_cloud_b'])
  assert.deepEqual(planRaceUserApiIds('tx', base), ['user_api_cloud'])
  assert.deepEqual(
    planRaceUserApiIds('kw', { ...base, disabledUserApis: ['user_api_cloud_b'] }),
    []
  )
})

test('empty api source falls back to enabled cloud plugins', () => {
  const ids = planRaceUserApiIds('kw', {
    apiSource: '',
    apiSourceMode: 'global',
    apiSourceBySource: {},
    disabledUserApis: ['user_api_cloud'],
    cloudApiIds: ['user_api_cloud', 'user_api_cloud_b'],
  })
  assert.deepEqual(ids, ['user_api_cloud_b'])
})
