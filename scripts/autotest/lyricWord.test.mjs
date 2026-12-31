import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { parseWordLyric, convertAbsoluteWordLyric, normalizeLineFractions } = require('../../.tmp/autotest/src/plugins/lyricWord.js')

const joinWords = (words) => words.map((w) => w.text).join('')

test('fractional timestamps use the same units for inline and absolute words', () => {
  assert.equal(normalizeLineFractions('[00:01.5][00:02.05][00:03.005]A'), '[00:01.500][00:02.050][00:03.005]A')
  assert.equal(parseWordLyric('[00:01.5]<0,300>A')[0].time, 1500)
  assert.equal(parseWordLyric('[00:02.05]<0,300>B')[0].time, 2050)
})

test('wy yrc：逐字文本必须与整行文本逐字符相等（含首尾空格）', () => {
  const lxlyric = [
    '[00:00.000]<0,300>第<300,300>一<600,300>行',
    '[00:03.000]<0,500>Hello<500,400> world<900,1000> again',
    '[00:08.000]<0,300> 前<300,300>导',
    '[00:09.000]<0,300>尾<300,300>随 ',
  ].join('\n')

  // 渲染层拿到的整行文本来自 lrc-file-parser，它会 trim 每行
  const mainTexts = new Map([
    [0, '第一行'],
    [3000, 'Hello world again'],
    [8000, '前导'],
    [9000, '尾随'],
  ])

  const parsed = parseWordLyric(lxlyric)
  assert.equal(parsed.length, 4)
  for (const entry of parsed) {
    const expected = mainTexts.get(entry.time)
    assert.equal(
      joinWords(entry.words),
      expected,
      `time=${entry.time} 的逐字文本必须等于整行文本，否则渲染层只能退回整行扫光`
    )
  }
})

test('wy yrc：逐字相对时间与时长原样保留', () => {
  const parsed = parseWordLyric('[00:03.500]<0,500>Hello<500,400> world<900,1000> again')
  assert.equal(parsed.length, 1)
  assert.equal(parsed[0].time, 3500)
  assert.deepEqual(
    parsed[0].words.map((w) => [w.text, w.startTime, w.time]),
    [
      ['Hello', 0, 500],
      [' world', 500, 400],
      [' again', 900, 1000],
    ]
  )
})

test('QQ qrc：`[start,dur](a,b,c)词` 归一化成相对逐字', () => {
  const parsed = parseWordLyric('[12000,900](12000,300,0)歌(12300,300,0)词')
  assert.equal(parsed.length, 1)
  assert.equal(parsed[0].time, 12000)
  assert.deepEqual(
    parsed[0].words.map((w) => [w.text, w.startTime, w.time]),
    [
      ['歌', 0, 300],
      ['词', 300, 300],
    ]
  )
})

test('QRC/KRC 已归一化 `<offset,dur,0>` 与 `[start,dur]<offset,dur>` 也能解析', () => {
  const parsed = parseWordLyric(
    ['[12000,900]<0,300,0>歌<300,300,0>词', '[20000,500]<0,250>一<250,250>二'].join('\n')
  )
  assert.equal(parsed.length, 2)
  assert.equal(parsed[0].time, 12000)
  assert.equal(parsed[1].time, 20000)
  assert.deepEqual(
    parsed[1].words.map((w) => [w.text, w.startTime, w.time]),
    [
      ['一', 0, 250],
      ['二', 250, 250],
    ]
  )
})

test('A2 风格 `[mm:ss.xxx]<mm:ss.xxx>词` 也能解析', () => {
  const parsed = parseWordLyric('[00:01.000]<00:01.000>Hello <00:01.500>world')
  assert.equal(parsed.length, 1)
  assert.equal(parsed[0].time, 1000)
  assert.equal(joinWords(parsed[0].words), 'Hello world')
  assert.equal(parsed[0].words[1].startTime, 500)
})

test('A2 风格一两位小数时间必须补零到毫秒', () => {
  const parsed = parseWordLyric('[00:01.5]<00:01.5>Hello <00:02.05>world')
  assert.equal(parsed.length, 1)
  assert.equal(parsed[0].time, 1500)
  assert.deepEqual(
    parsed[0].words.map((w) => [w.text, w.startTime, w.time]),
    [
      ['Hello ', 0, 550],
      ['world', 550, 550],
    ]
  )
})

test('本地绝对时间逐字转换：行内末词时长不得跨到下一行', () => {
  const converted = convertAbsoluteWordLyric(
    ['[00:01.00]<00:01.00>第一<00:01.50>行', '[00:10.00]<00:10.00>下一<00:10.40>行'].join('\n')
  )
  assert.ok(converted)
  const parsed = parseWordLyric(converted.lxlyric)
  assert.equal(parsed.length, 2)
  assert.equal(parsed[0].time, 1000)
  assert.deepEqual(
    parsed[0].words.map((w) => [w.text, w.startTime, w.time]),
    [
      ['第一', 0, 500],
      ['行', 500, 500],
    ]
  )
  assert.equal(parsed[1].time, 10000)
  assert.equal(parsed[1].words[0].startTime, 0)
  assert.equal(parsed[1].words[1].startTime, 400)
})

test('force-word 标记行与 offset 行不得产生逐字条目', () => {
  const parsed = parseWordLyric(
    ['[lx:force-word]', '[offset:0]', '[00:02.000]<0,200>一<200,200>行'].join('\n')
  )
  assert.equal(parsed.length, 1)
  assert.equal(parsed[0].time, 2000)
})

test('纯空白的首尾词被丢弃，不应留下零长度词', () => {
  const parsed = parseWordLyric('[00:01.000]<0,100> <100,200>词<300,100> ')
  assert.equal(parsed.length, 1)
  assert.equal(joinWords(parsed[0].words), '词')
  assert.equal(parsed[0].words.length, 1)
})
