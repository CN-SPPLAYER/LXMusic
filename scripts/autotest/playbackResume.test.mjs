import { createRequire } from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'

const require = createRequire(import.meta.url)
const load = (path, modules) => {
  const { code } = require('@babel/core').transformFileSync(path, {
    configFile: false, babelrc: false,
    plugins: ['@babel/plugin-transform-typescript', '@babel/plugin-transform-modules-commonjs'],
  })
  const exports = {}
  new Function('exports', 'require', code)(exports, id => modules[id] ?? {})
  return exports
}

test('detail clock applies desktop lead exactly once across pause, seek and resume', t => {
  let now = 5000
  t.mock.method(Date, 'now', () => now)
  const clock = load('src/core/player/lyricClock.ts', {
    './lyricClockCore': require('../../.tmp/autotest/src/core/player/lyricClockCore.js'),
    './lyricTimeline': require('../../.tmp/autotest/src/core/player/lyricTimeline.js'),
    'react-native-reanimated': { makeMutable: value => ({ value }), runOnUI: fn => fn },
  })
  const position = clock.getCurrentPositionMsShared()
  clock.resetLyricClock(1000, true, 1)
  assert.equal(position.value, 1150)
  now += 100
  clock.pauseLyricClock()
  now += 5000
  clock.tickLyricClock()
  assert.equal(position.value, 1250)
  clock.resetLyricClock(4000, false, 1)
  assert.equal(position.value, 4150)
  clock.syncLyricClock(4000, true, 1)
  now += 100
  clock.tickLyricClock()
  assert.equal(position.value, 4250)
  clock.stopLyricClock(0)
  assert.equal(position.value, 0)
})

test('unresolved track and interrupted end events cannot skip after resume; real end advances once', async t => {
  const listeners = {}
  const on = (name, fn) => { listeners[name] = fn }
  let revision = 0
  let playing = true
  let next = 0
  let id
  const noop = () => {}
  const player = { getPlaybackRevision: () => revision, getPlayIntent: () => playing, playNext: () => next++ }
  const old = [global.lx, global.app_event, global.state_event]
  t.after(() => { [global.lx, global.app_event, global.state_event] = old })
  global.lx = { playerStatus: {}, playerTrackId: 'song' }
  global.app_event = { on, pause: noop, playerPause: noop, playerEmptied: noop, playerEnded: () => listeners.playerEnded() }
  global.state_event = { on }
  let ready
  const modules = {
    '@/core/player/player': player,
    '@/core/recommendStream': { extendRecommendStreamIfNeeded: async () => true },
    './playList': { getCurrentTrackId: async () => id },
    './utils': { isEmpty: (track = global.lx.playerTrackId) => !track || track.endsWith('//default') },
    '@/utils/nativeModules/musicWidget': { onWidgetPlayPause: noop, onWidgetPrev: noop, onWidgetNext: noop },
    'react-native-track-player': { __esModule: true, Event: { PlaybackTrackChanged: 'change' }, default: {
      registerPlaybackService: factory => { ready = factory()() }, addEventListener: on, pause: async () => {},
    } },
  }
  await load('src/core/init/player/player.ts', modules).default({})
  load('src/plugins/player/service.ts', modules).default()
  await ready
  const change = () => listeners.change({ track: 0 })
  await change()
  assert.equal(global.lx.playerTrackId, 'song')
  id = 'song__//default'
  const interrupted = change()
  revision += 2
  await interrupted
  playing = false
  await change()
  playing = true
  listeners.playerEnded()
  revision += 2
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(next, 0)
  await change()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(next, 1)
})
