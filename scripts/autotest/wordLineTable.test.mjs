import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(import.meta.url)
const babel = require('@babel/core')
const root = path.resolve(import.meta.dirname, '..', '..')
const source = path.join(root, 'src', 'plugins', 'wordLineTable.ts')

const code = babel.transformFileSync(source, {
  configFile: false,
  babelrc: false,
  plugins: [
    require.resolve('@babel/plugin-transform-typescript'),
    require.resolve('@babel/plugin-transform-modules-commonjs'),
  ],
}).code
const mod = { exports: {} }
new Function('module', 'exports', code)(mod, mod.exports)
const { buildWordLineTable, wordProgressRatio } = mod.exports

test('a nearby empty row cannot consume timing; preserve displayed spacing and punctuation', () => {
  const words = [{ text: 'one', startTime: 50, time: 200 }, { text: 'two', startTime: 450, time: 300 }]
  const rows = [{ time: 900, text: '' }, { time: 1000, text: 'one, two!' }]
  assert.deepEqual(buildWordLineTable(rows, [{ time: 1000, words }]), [null, [
    { ...words[0], text: 'one, ' }, { ...words[1], text: 'two!' },
  ]])
  assert.deepEqual(buildWordLineTable(rows, []), [null, null])
})

const lines = [
  { time: 1000, text: '第一条歌词', extendedLyrics: [] },
  { time: 3000, text: '第二条歌词', extendedLyrics: [] },
]

test('无真实逐字时不得本地合成假逐字', () => {
  const table = buildWordLineTable(lines, [])
  assert.deepEqual(table, [null, null])
})

test('真实逐字与整行文本一致时原样保留时间', () => {
  const table = buildWordLineTable(lines, [
    {
      time: 1000,
      words: [
        { text: '第一', startTime: 0, time: 400 },
        { text: '条', startTime: 400, time: 300 },
        { text: '歌词', startTime: 700, time: 500 },
      ],
    },
  ])
  assert.deepEqual(table[0], [
    { text: '第一', startTime: 0, time: 400 },
    { text: '条', startTime: 400, time: 300 },
    { text: '歌词', startTime: 700, time: 500 },
  ])
  assert.equal(table[1], null)
})

test('逐字与整行文本不一致时不得按字数重采样伪造', () => {
  const table = buildWordLineTable(lines, [
    {
      time: 1000,
      words: [
        { text: '完全无关', startTime: 0, time: 800 },
        { text: '一二三', startTime: 800, time: 800 },
      ],
    },
  ])
  assert.equal(table[0], null)
})

test('逐字与整行文本同长度但内容不同也必须拒绝', () => {
  const table = buildWordLineTable([{ time: 1000, text: '第一条歌词', extendedLyrics: [] }], [
    {
      time: 1000,
      words: [
        { text: '完全无关', startTime: 0, time: 800 },
        { text: '一', startTime: 800, time: 800 },
      ],
    },
  ])
  assert.equal(table[0], null)
})

test('逐字首尾空格与整行不同时修整并保留', () => {
  const table = buildWordLineTable([{ time: 1000, text: ' hello ', extendedLyrics: [] }], [
    {
      time: 1000,
      words: [
        { text: 'hello', startTime: 0, time: 600 },
        { text: ' ', startTime: 600, time: 200 },
      ],
    },
  ])
  assert.equal(table[0].map((word) => word.text).join(''), ' hello ')
})

test('one matching line must not discard other uniquely aligned word rows with a larger offset', () => {
  const rows = [1000, 3000, 5000].map((time,i) => ({ time, text: 'ABC'[i] }))
  const parsed = rows.map(({time,text},i) => ({time: time + i * 500, words: [{text,startTime: 0,time: 300}]}))
  assert.deepEqual(buildWordLineTable(rows, parsed), parsed.map(line => line.words))
})

test('翻译进度跟随主歌词逐字进度，主歌词读完翻译即读完', () => {
  const words = [
    { text: '第一', startTime: 0, time: 400 },
    { text: '条', startTime: 400, time: 300 },
    { text: '歌词', startTime: 700, time: 500 },
  ]
  assert.equal(wordProgressRatio([], 100), 0)
  assert.equal(wordProgressRatio(words, -100), 0)
  assert.equal(wordProgressRatio(words, 200), 0.2)
  assert.equal(wordProgressRatio(words, 400), 0.4)
  assert.equal(wordProgressRatio(words, 550), 0.5)
  assert.equal(wordProgressRatio(words, 700), 0.6)
  assert.equal(wordProgressRatio(words, 950), 0.8)
  assert.equal(wordProgressRatio(words, 1200), 1)
  assert.equal(wordProgressRatio(words, 9000), 1)
})
