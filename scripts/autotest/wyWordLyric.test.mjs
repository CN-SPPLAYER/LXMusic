import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createRequire as createRequireFor } from 'node:module'

const require = createRequire(import.meta.url)
const babel = require('@babel/core')

const root = path.resolve(import.meta.dirname, '..', '..')
const lyricSource = path.join(root, 'src', 'utils', 'musicSdk', 'wy', 'wordLyric.js')

const loadWordLyric = () => {
  const code = babel.transformFileSync(lyricSource, {
    configFile: false,
    babelrc: false,
    plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')],
  }).code
  const compiled = path.join(root, '.tmp', 'autotest-wy', 'wordLyric.cjs')
  require('fs').mkdirSync(path.dirname(compiled), { recursive: true })
  require('fs').writeFileSync(compiled, code)
  const module = { exports: {} }
  const fakeRequire = (id) => (id === '@/utils/debugLog' ? { getLogFilter: () => false } : createRequireFor(import.meta.url)(id))
  new Function('require', 'module', 'exports', code)(fakeRequire, module, module.exports)
  return module.exports
}

const wordLyric = loadWordLyric()
const joinText = (line) => line.words.map((word) => word.text).join('')

const yrc = (...lines) => lines.join('\n')

test('网易 yrc：行标签是毫秒整数，逐字行必须能取到', () => {
  const lrc = '[00:04.970]I stay out too late'
  const result = wordLyric.buildWordLyricWithStats(
    lrc,
    yrc('[5430,6030](5430,240,0)I (5670,240,0)stay (5910,180,0)out (6090,180,0)too (6270,180,0)late')
  )
  assert.equal(result.matched.length, 1)
  assert.equal(joinText(result.matched[0]).replace(/\s+/g, ''), 'Istayouttoolate')
  assert.equal(result.matched[0].time, 4970)
})

test('网易 lrc 与 yrc 行时间不一致时按行文本配对', () => {
  const lrc = ['[00:21.063]最後のキスは', '[00:32.008]ニガくてせつない香り'].join('\n')
  const result = wordLyric.buildWordLyricWithStats(
    lrc,
    yrc(
      '[20810,3000](20810,300,0)最(21110,300,0)後(21410,300,0)の(21710,300,0)キ(22010,300,0)ス(22310,300,0)は',
      '[31750,3000](31750,300,0)ニ(32050,300,0)ガ(32350,300,0)く(32650,300,0)て(32950,300,0)せ(33250,300,0)つ(33550,300,0)な(33850,300,0)い'
    )
  )
  assert.equal(result.matched.length, 2)
  assert.deepEqual(
    result.matched.map((line) => line.time),
    [21063, 32008]
  )
  assert.deepEqual(result.dropped, [])
})

test('网易 yrc 与 lrc 差一个字时补零时长，不丢整行', () => {
  const lrc = '[00:31.000]多希望有一个像你的人'
  const result = wordLyric.buildWordLyricWithStats(
    lrc,
    yrc('[30720,2900](30720,200,0)多(30920,200,0)希望(31120,200,0)有(31320,200,0)个(31520,200,0)像(31720,200,0)你(31920,200,0)的(32120,200,0)人')
  )
  assert.equal(result.matched.length, 1)
  assert.equal(joinText(result.matched[0]), '多希望有一个像你的人')
  assert.ok(
    result.matched[0].words.some((word) => word.time === 0),
    '补出来的字必须是零时长词'
  )
})

test('网易 lrc 一行被 yrc 拆成两行时按同起点的片段拼回', () => {
  const lrc = '[00:20.059]在雨中漫步 蓝色街灯渐露'
  const result = wordLyric.buildWordLyricWithStats(
    lrc,
    yrc(
      '[21109,3000](21109,300,0)在(21409,300,0)雨(21709,300,0)中(22009,300,0)漫(22309,300,0)步',
      '[24957,3000](24957,300,0)蓝(25257,300,0)色(25557,300,0)街(25857,300,0)灯(26157,300,0)渐(26457,300,0)露'
    )
  )
  assert.equal(result.matched.length, 1)
  assert.equal(joinText(result.matched[0]), '在雨中漫步 蓝色街灯渐露')
})

test('已有 `<start,dur>` 格式的逐字歌词原样保留', () => {
  const lrc = '[00:31.000]多希望'
  const result = wordLyric.buildWordLyricWithStats(lrc, '[00:31.000]<0,200>多<200,200>希<400,200>望')
  assert.equal(result.matched.length, 1)
  assert.equal(joinText(result.matched[0]), '多希望')
  assert.equal(result.lxlyric, '[00:31.000]<0,200>多<200,200>希<400,200>望')
})
