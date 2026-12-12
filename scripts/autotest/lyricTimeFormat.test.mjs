import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { formatWordLyricTime } = require(
  '../../.tmp/autotest/src/utils/musicSdk/lyricTimeFormat.js'
)

test('逐字行时间标签：毫秒必须补足三位', () => {
  assert.equal(formatWordLyricTime(0), '[00:00.000]')
  assert.equal(formatWordLyricTime(5), '[00:00.005]')
  assert.equal(formatWordLyricTime(50), '[00:00.050]')
  assert.equal(formatWordLyricTime(500), '[00:00.500]')
})

test('逐字行时间标签：分秒进位正确', () => {
  assert.equal(formatWordLyricTime(1000), '[00:01.000]')
  assert.equal(formatWordLyricTime(59_999), '[00:59.999]')
  assert.equal(formatWordLyricTime(60_000), '[01:00.000]')
  assert.equal(formatWordLyricTime(3_599_999), '[59:59.999]')
  assert.equal(formatWordLyricTime(3_600_000), '[60:00.000]')
})

test('逐字行时间标签：非法值与负数不得产生坏标签', () => {
  assert.equal(formatWordLyricTime(Number.NaN), '')
  assert.equal(formatWordLyricTime(-1), '[00:00.000]')
})

/*
  这是 wy 逐字失效的直接原因：旧实现用 `timeMs % 1000` 直接插值，
  5ms 得到 '5' 写成 [00:05.5]，按小数语义是 500ms，与主歌词行时间差 495ms，
  lrc-file-parser 的时间键匹配不上，整首逐字全部丢失。
*/
test('逐字行时间标签：与主歌词解析出的毫秒语义一致', () => {
  const parseLikeLrcFileParser = (label) => {
    const [minutePart, rest] = label.split(':')
    const [second, fraction = '0'] = rest.split('.')
    return Number(minutePart) * 60_000 + Number(second) * 1000 + Number(fraction)
  }
  for (const ms of [0, 5, 50, 500, 1234, 59_999, 60_000]) {
    const tag = formatWordLyricTime(ms).slice(1, -1)
    assert.equal(parseLikeLrcFileParser(tag), ms, `${tag} 解析回来必须等于 ${ms}ms`)
  }
})
