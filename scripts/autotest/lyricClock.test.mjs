import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  IDLE_LYRIC_CLOCK,
  lyricClockPositionAt,
  resetLyricClockSnapshot,
  syncLyricClockSnapshot,
} = require('../../.tmp/autotest/src/core/player/lyricClockCore.js')
const {
  LYRIC_LINE_AHEAD_MS,
  findLyricLineIndex,
} = require('../../.tmp/autotest/src/core/player/lyricTimeline.js')

test('采样抖动只调整推进速度，播放时钟位置和当前行不回退', () => {
  const rate = 1
  const lines = Array.from({ length: 40 }, (_, index) => 2000 + index * 3000)
  const jitter = [15, 180, 15, 40, 15, 180, 30, 15]
  let snapshot = resetLyricClockSnapshot(0, true, rate, 0)
  let nextSyncAt = 0
  let syncCount = 0
  let lastPosition = 0
  let lastLine = 0
  let maxLag = 0
  for (let now = 0; now <= 30000; now += 16) {
    if (now >= nextSyncAt) {
      const measured = now * rate + jitter[syncCount % jitter.length] * rate
      snapshot = syncLyricClockSnapshot(snapshot, measured, true, rate, now)
      syncCount += 1
      nextSyncAt += 200
    }
    const position = lyricClockPositionAt(snapshot, now)
    assert.ok(position >= lastPosition)
    lastPosition = position
    const line = findLyricLineIndex(lines, position, LYRIC_LINE_AHEAD_MS)
    assert.ok(line >= lastLine)
    lastLine = line
    maxLag = Math.max(maxLag, Math.abs(now - position))
  }
  assert.ok(syncCount > 100)
  assert.ok(maxLag < 150, `peak error ${maxLag} ms`)
  assert.equal(lastLine, 9)
})

test('word fill respects playback boundaries, seeks and recycled rows', () => {
  const { wordProgress } = require('../../.tmp/autotest/src/core/player/lyricTimeline.js')
  assert.equal(typeof wordProgress, 'function')
  assert.equal(wordProgress(false, 2500, 1000, 500, 3000), 0)
  assert.equal(wordProgress(true, 999, 1000, 500, 3000), 0)
  assert.equal(wordProgress(true, 1250, 1000, 500, 3000), 0.5)
  assert.equal(wordProgress(true, 1500, 1000, 500, 3000), 1)
  assert.equal(wordProgress(true, 3000, 1000, 500, 3000), 0)
  assert.equal(wordProgress(true, 1000, 1000, 500, 3000), 0)
})

test('正向落后与回退样本只调整时钟推进速度', () => {
  let snapshot = resetLyricClockSnapshot(1000, true, 1, 0)
  snapshot = syncLyricClockSnapshot(snapshot, 5000, true, 1, 100)
  assert.equal(lyricClockPositionAt(snapshot, 100), 1100)
  assert.equal(snapshot.speedScale, 1.4)
  let previous = 1100
  for (let now = 100; now <= 1000; now += 16) {
    const position = lyricClockPositionAt(snapshot, now)
    assert.ok(position >= previous)
    previous = position
  }

  snapshot = resetLyricClockSnapshot(5000, true, 1, 2000)
  const atReset = lyricClockPositionAt(snapshot, 2000)
  snapshot = syncLyricClockSnapshot(snapshot, 4000, true, 1, 2000)
  assert.equal(lyricClockPositionAt(snapshot, 2000), atReset)
  assert.ok(snapshot.speedScale < 1)
  assert.ok(snapshot.speedScale >= 0.6)
  previous = atReset
  for (let now = 2000; now <= 2600; now += 16) {
    const position = lyricClockPositionAt(snapshot, now)
    assert.ok(position >= previous)
    previous = position
  }
})

test('倍速切换连续生效，暂停冻结且显式跳转允许重新定位', () => {
  let snapshot = resetLyricClockSnapshot(0, true, 1, 1000)
  assert.equal(lyricClockPositionAt(snapshot, 1500), 500)
  snapshot = syncLyricClockSnapshot(snapshot, 500, true, 2, 1500)
  assert.equal(lyricClockPositionAt(snapshot, 1500), 500)
  assert.equal(lyricClockPositionAt(snapshot, 1750), 1000)
  snapshot = resetLyricClockSnapshot(1000, false, 2, 1750)
  assert.equal(lyricClockPositionAt(snapshot, 9000), 1000)
  assert.equal(lyricClockPositionAt(IDLE_LYRIC_CLOCK, 9000), 0)
  const resumed = syncLyricClockSnapshot(snapshot, 12000, true, 2, 2000)
  assert.equal(lyricClockPositionAt(resumed, 2000), 1000)
  assert.equal(resumed.playing, true)
  const jumped = resetLyricClockSnapshot(12000, true, 2, 2000)
  assert.equal(lyricClockPositionAt(jumped, 2000), 12000)
  assert.equal(jumped.speedScale, 1)
})

test('行索引二分在边界、重复时间与空歌词下保持稳定', () => {
  const times = [1000, 3000, 3000, 7000]
  assert.equal(findLyricLineIndex([], 5000), 0)
  assert.equal(findLyricLineIndex(times, 0), 0)
  assert.equal(findLyricLineIndex(times, 1000), 0)
  assert.equal(findLyricLineIndex(times, 2999), 0)
  assert.equal(findLyricLineIndex(times, 3000), 2)
  assert.equal(findLyricLineIndex(times, 6000), 2)
  assert.equal(findLyricLineIndex(times, 999999), 3)
  assert.equal(findLyricLineIndex(times, 850, 150), 0)
  assert.equal(findLyricLineIndex(times, 2850, 150), 2)
  let previous = 0
  for (let position = 0; position <= 10000; position += 37) {
    const index = findLyricLineIndex(times, position, LYRIC_LINE_AHEAD_MS)
    assert.ok(index >= previous)
    previous = index
  }
})


test('Kugou preloaded words activate on the media clock before the list rerenders', () => {
  const { parseWordLyric } = require('../../.tmp/autotest/src/plugins/lyricWord.js')
  const { timedWordProgress } = require('../../.tmp/autotest/src/core/player/lyricTimeline.js')
  const [line] = parseWordLyric('[00:12.500]<0,200,0>A<400,600,0>B')
  assert.equal(typeof timedWordProgress, 'function')
  const frame = now => line.words.map(word => timedWordProgress(now, line.time, 14000, word.startTime, word.time))
  assert.deepEqual(frame(12499), [0, 0])
  assert.deepEqual(frame(12600), [0.5, 0])
  assert.deepEqual(frame(12800), [1, 0])
  assert.deepEqual(frame(13200), [1, 0.5])
  assert.deepEqual(frame(14000), [0, 0])
  assert.deepEqual(frame(12600), [0.5, 0])
})
