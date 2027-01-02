import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const babel = require('@babel/core')
const clock = { value: 0 }
const timeline = require('../../.tmp/autotest/src/core/player/lyricTimeline.js')
let syntheticBold = false
const fontFlags = []
const font = {
  getTextWidth: text => text.length * 20,
  getMetrics: () => ({ ascent: -16, descent: 4 }),
  setEmbolden(value) {
    assert.equal(value, 1)
    fontFlags.push('bold')
  },
  setSubpixel(value) {
    assert.equal(value, 1)
    fontFlags.push('subpixel')
  },
}
const modules = {
  react: { memo: fn => fn, useMemo: fn => fn() },
  'react-native-reanimated': { useAnimatedStyle: fn => fn(), useDerivedValue: fn => ({ get value() { return fn() } }) },
  '@shopify/react-native-skia': { Canvas: 'canvas', Text: 'text', LinearGradient: 'gradient', Skia: { Font: () => font } },
  '@/core/queLyricFont': { useQueTypeface: bold => ({ typeface: {}, syntheticBold: bold && syntheticBold }) },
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
    assert.deepEqual(paint.colors.value, [[1, 0, 0, 1], [128 / 255, 128 / 255, 128 / 255, 1]])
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
  assert.deepEqual(timeline.lyricSpring(-4, 0), { delay: 0, duration: 460, dampingRatio: 0.9 })
  assert.deepEqual(timeline.lyricSpring(0, 2), { delay: 4 ** 1.2 * 24, duration: 588, dampingRatio: 0.85 })
  assert.equal(timeline.lyricSpring(8, 4).duration, 844)
})

const loadDetail = (file, extras = {}) => {
  const mod = {}
  const { code } = babel.transformFileSync('src/screens/PlayDetail/components/' + file + '.tsx', {
    configFile: false, babelrc: false,
    plugins: [['@babel/plugin-transform-typescript', { isTSX: true }], ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
  })
  new Function('require', 'exports', code)(id => extras[id] ?? modules[id] ?? (id === 'react/jsx-runtime' ? require(id) : {}), mod)
  return mod
}
const dots = loadDetail('InterludeDots')
test('interlude requires a finite gap longer than 2500ms', () => {
  assert.equal(dots.isBreathingInterlude(0, 2501), true)
  assert.equal(dots.isBreathingInterlude(1000, 3500), false)
  assert.equal(dots.isBreathingInterlude(1000, Infinity), false)
  assert.equal(dots.isBreathingInterlude(-1, 7000), false)
})
test('creator names require a credit label and are deduplicated', () => {
  const { creditNames } = loadDetail('CreditAvatars')
  assert.deepEqual(creditNames('\u7f16\u66f2\uff1aA\u3001B / A'), ['A', 'B'])
  assert.deepEqual(creditNames('\u4f5c \u8bcd: Alice'), ['Alice'])
  assert.deepEqual(creditNames('Tonight: a song'), [])
})

test('only the current list row owns a timed renderer, including after a backwards seek', () => {
  let reaction
  let scrollEvents
  let reactToMotion
  const delays = []
  let height = 600
  const stubs = {
    ...modules,
    react: { ...modules.react, useCallback: fn => fn, useRef: current => ({ current }), useEffect: fn => fn(), useLayoutEffect() {}, useState: value => [value?.height === 0 ? { width: 360, height } : value] },
    'react-native': { StyleSheet: { create: s => s }, View: 'view', ScrollView: 'list' },
    'react-native-reanimated': { View: 'animated', Text: 'animated-text', interpolateColor: (_, __, colors) => colors[0], ScrollView: 'list', useAnimatedScrollHandler: handlers => { scrollEvents = handlers; return handlers }, runOnJS: fn => fn, useAnimatedRef: () => ({ current: {} }), useAnimatedReaction: (fn, action, deps) => { if (!deps) reaction = fn; else if (deps.length > 2) reactToMotion = action; else action(fn()) }, withSpring: target => target, withDelay: (delay, value) => { delays.push(delay); return value }, runOnUI: fn => fn, scrollTo() {}, cancelAnimation() {}, useSharedValue: value => ({ value }), useAnimatedStyle: fn => fn(), useDerivedValue: fn => ({ get value() { return fn() } }) },
    '@/core/lyricFont': { useLyricFontFamily: () => 'Chinese' },
    '@/store/setting/hook': { useSettingValue: () => false },
    '@/store/theme/hook': { useTheme: () => ({}) },
    '@/utils/hooks/useLyricColors': () => ({ active: '#ff0000', wordUnplayed: '#808080' }),
    './QueWordLine': exports.default,
    './InterludeDots': dots,
    './CreditAvatars': 'credits',
    './LyricWord': 'fallback', '@/components/common/Text': 'plain', './PlayLine': 'playline',
  }
  const listModule = {}
  const source = babel.transformFileSync('src/screens/PlayDetail/components/QueLyricList.tsx', {
    configFile: false, babelrc: false,
    plugins: [['@babel/plugin-transform-typescript', { isTSX: true }], ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
  }).code
  new Function('require', 'exports', source)(id => stubs[id] ?? (id === 'react/jsx-runtime' ? require(id) : {}), listModule)
  const lyricLines = Array.from({length: 6}, (_, i) => ({ time: 1000 + i * 1200, text: 'ABCD', extendedLyrics: [] }))
  for (const activeLine of [1, 4, 0, -1]) {
    height = activeLine === 4 ? 420 : 600
    const page = listModule.default({ ...props, lyricLines, activeLine, wordLines: lyricLines.map(() => props.words), shouldShowWordLyric: true })
    const list = page.props.children
    const target = Math.max(0, activeLine) * 55
    list.props.onContentSizeChange(360, height + 20)
    if (activeLine < 0) {
      assert.equal(reaction(), null)
      list.props.onContentSizeChange(360, height - 1)
      assert.equal(reaction(), null)
      list.props.onContentSizeChange(360, height + 500)
      assert.equal(reaction(), null)
    } else {
      assert.equal(reaction(), Math.min(target, 20))
      list.props.onContentSizeChange(360, height - 1)
      assert.equal(reaction(), 0)
      list.props.onContentSizeChange(360, height + 500)
      assert.ok(Math.abs(reaction() - target) < 0.001)
    }
    assert.equal(list.props.getItemLayout, undefined)
    const timed = []
    lyricLines.forEach((item, index) => {
      const el = list.props.children[1][index].props.children
      const row = el.type(el.props)
      const body = row.props.children.props.children.props.children
      const glyphLayer = body[0].props.children
      if (activeLine === 1 && index === 2) {
        reactToMotion({ index: 1, destination: 48, strength: 2 }, null)
        assert.deepEqual(delays, [5 ** 1.2 * 24])
        const gap = el.type({ ...el.props, nextLineTime: item.time + 5000 }).props.children.props.children.props.children[2]
        assert.equal(gap.props.startTimeMs, item.time + 900)
        assert.equal(gap.props.endTimeMs, item.time + 5000)
      }
      if (glyphLayer.type === exports.default) {
        assert.equal(glyphLayer.props.unplayedColor, '#808080')
        timed.push(index)
      } else {
        assert.equal(glyphLayer.type, 'plain')
        assert.equal(glyphLayer.props.color, '#808080')
      }
    })
    assert.deepEqual(timed, activeLine < 0 ? [] : [activeLine])
    scrollEvents.onBeginDrag()
    assert.equal(reaction(), null)
  }
})

test('custom unread color survives both ink modes for lyrics, translations and interludes', () => {
  const { code } = babel.transformFileSync('src/utils/hooks/useLyricColors.ts', {
    configFile: false, babelrc: false,
    plugins: ['@babel/plugin-transform-typescript', '@babel/plugin-transform-modules-commonjs'],
  })
  for (const ink of ['#ffffff', '#141414']) {
    const stubs = {
      ...modules,
      '@/screens/PlayDetail/usePlayerInk': () => ink,
      '@/store/theme/hook': { useTheme: () => ({}) },
      '@/store/setting/hook': { useSettingValue: key => key.endsWith('UnplayColor') ? '#d0d0d0' : '#ff1222' },
    }
    const hook = {}
    new Function('require', 'exports', code)(id => stubs[id], hook)
    const colors = hook.default()
    assert.equal(colors.wordUnplayed, '#d0d0d0')
    assert.equal(colors.inactiveTranslation, '#d0d0d0')
    assert.equal(colors.inactive, '#d0d0d0')
    assert.equal(colors.active, '#ff1222')
  }
})


test('leaving word rows retain the boundary progress without becoming fully played', () => {
  const line = exports.default({ ...props, width: 200, nextLineTime: 1500, keepPlayed: true })
  const glyph = line.props.children[0].type(line.props.children[0].props)
  clock.value = 1500
  const edge = glyph.props.children.props.end.value.x
  assert.ok(edge > 0 && edge < 96)
  clock.value = 1700
  assert.equal(glyph.props.children.props.end.value.x, edge)
  clock.value = 1300
  assert.ok(glyph.props.children.props.end.value.x < edge)
})

test('interlude occupies space only during its interval and never oscillates', () => {
  const sample = dots.interludeFrame
  assert.equal(sample(999, 1000, 7000), 0)
  assert.equal(sample(1000, 1000, 7000), 0)
  assert.equal(sample(1100, 1000, 7000), 0)
  let previous = 0
  for (let time = 1100; time <= 1560; time += 10) {
    const value = sample(time, 1000, 7000)
    assert.ok(value >= previous)
    previous = value
  }
  assert.equal(previous, 1)
  for (let time = 1560; time < 6680; time += 17) assert.equal(sample(time, 1000, 7000), 1)
  let last = 1
  for (let time = 6680; time <= 7000; time += 10) {
    const value = sample(time, 1000, 7000)
    assert.ok(value <= last)
    last = value
  }
  assert.equal(last, 0)
  assert.equal(sample(7000, 1000, 7000), 0)
  assert.equal(sample(1500, 1000, Infinity), 0)
})


test('matched creator avatars use both circular clipping and a circular image', () => {
  const music = { source: 'kg', artists: [] }
  const url = 'https://example.invalid/person.jpg'
  const mod = loadDetail('CreditAvatars', {
    react: { ...modules.react, useState: () => [{ music, urls: [url] }], useEffect() {} },
    'react-native': { View: 'view', Image: 'image', Text: 'text' },
    '@/store/player/hook': { usePlayMusicInfo: () => ({ musicInfo: music }) },
  })
  const entry = mod.default({ text: 'composer: Alice', size: 24, width: 200, align: 'left', children: width => width })
  const row = entry.type(entry.props)
  assert.equal(row.props.style.flexDirection, 'row')
  assert.equal(row.props.children[0].props.children, 172)
  const circle = row.props.children[1][0]
  assert.equal(circle.props.style.overflow, 'hidden')
  assert.equal(circle.props.style.borderRadius, 12)
  assert.equal(circle.props.children.props.style.borderRadius, 12)
  assert.deepEqual(circle.props.children.props.source, { uri: url })
})


test('read tint fades at a real interlude and restores on backward seek', () => {
  const fade = timeline.lyricReadOpacity
  assert.equal(fade(1000, 1000), 1)
  assert.equal(fade(1160, 1000), 0.5)
  assert.equal(fade(1320, 1000), 0)
  assert.equal(fade(900, 1000), 1)
  const canvas = exports.default({ ...props, width: 200, nextLineTime: 6000, keepPlayed: true })
  const glyph = canvas.props.children[0].type(canvas.props.children[0].props)
  clock.value = 1900
  assert.equal(glyph.props.children.props.colors.value[0][0], 1)
  clock.value = 2220
  assert.deepEqual(glyph.props.children.props.colors.value[0], glyph.props.children.props.colors.value[1])
  clock.value = 1300
  assert.equal(glyph.props.children.props.colors.value[0][0], 1)
})

test('each word reaches its lift endpoint by the end of its own timing', () => {
  const canvas = exports.default({ ...props, width: 200, nextLineTime: 6000 })
  const glyph = canvas.props.children[0].type(canvas.props.children[0].props)
  clock.value = 1900
  const endpoint = glyph.props.y.value
  clock.value = 2200
  assert.equal(glyph.props.y.value, endpoint)
  clock.value = 4000
  assert.equal(glyph.props.y.value, endpoint)
})

test('Skia receives numeric flags for ordinary and synthetic bold lyrics', () => {
  fontFlags.length = 0
  assert.ok(exports.default(props))
  assert.deepEqual(fontFlags, ['subpixel'])
  fontFlags.length = 0
  syntheticBold = true
  try {
    assert.ok(exports.default({ ...props, fontWeight: '700' }))
    assert.deepEqual(fontFlags, ['subpixel', 'bold'])
  } finally {
    syntheticBold = false
  }
})

test('long lyric lists mount only a buffered window around the current line', () => {
  assert.deepEqual(timeline.lyricRenderWindow(0, -1, 600, 40), [0, 0])
  assert.deepEqual(timeline.lyricRenderWindow(1000, 500, 600, 40), [488, 517])
  assert.deepEqual(timeline.lyricRenderWindow(1000, 999, 600, 40), [987, 1000])
})

test('preview holds completed tint through an interlude and across the outgoing boundary', () => {
  const canvas = exports.default({ ...props, width: 200, nextLineTime: 6000, holdReadColor: true, keepPlayed: true })
  const glyph = canvas.props.children[0].type(canvas.props.children[0].props)
  for (const now of [1900, 4000, 6000, 6150]) {
    clock.value = now
    assert.deepEqual(glyph.props.children.props.colors.value[0], [1, 0, 0, 1])
    assert.equal(glyph.props.children.props.end.value.x, 96)
  }
})
