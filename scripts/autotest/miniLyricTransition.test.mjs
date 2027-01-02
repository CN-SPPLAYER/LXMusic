import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve('src')
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8')

test('mini lyric switches by sliding the old line up and the next line in from below', () => {
  const src = read('screens/PlayDetail/components/MiniLyric.tsx')
  assert.match(src, /useLayoutEffect\(\(\) => \{[\s\S]{0,400}handoff\.value = 0/)
  assert.match(src, /handoff\.value = withTiming\(1, pendingTimingRef\.current/)
  assert.match(src, /slideDistance\.value = rowLineHeight \* outgoingRows/)
  assert.match(src, /translateY: -direction\.value \* slideMotion\.value \* slideDistance\.value \* progress/)
  assert.match(src, /direction\.value \* slideMotion\.value \* slideDistance\.value \* \(1 - progress\)/)
  assert.match(src, /opacity: 1 - progress/)
  assert.match(src, /opacity: progress/)
  const effect = src.slice(src.indexOf('useEffect(() => {'), src.indexOf('useLayoutEffect(() => {'))
  assert.doesNotMatch(effect, /handoff\.value = 0/)
  assert.match(src, /stage: \{[\s\S]{0,80}overflow: 'hidden'/)
})

test('translation lines follow the main lyric word progress on both detail pages', () => {
  const word = read('screens/PlayDetail/components/LyricWord.tsx')
  assert.match(word, /wordProgressRatio\(progressWords, position\.value - lineTime\)/)
  assert.match(word, /const followWords = !isWordsForThisText && words\?\.length \? words : null/)
  const list = read('screens/PlayDetail/components/QueLyricList.tsx')
  assert.match(list, /buildSyncedWords\(text, word\)/)
  assert.match(list, /words=\{words\}/)
  const mini = read('screens/PlayDetail/components/MiniLyric.tsx')
  assert.match(mini, /text=\{trans\}[\s\S]{0,120}words=\{words\}/)
})
