import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(import.meta.url)
const babel = require('@babel/core')

const root = path.resolve(import.meta.dirname, '..', '..')
const outDir = path.join(root, '.tmp', 'autotest-wy')

const compile = (relativePath, stubs = {}) => {
  const file = path.join(root, relativePath)
  let source = require('fs').readFileSync(file, 'utf8')
  for (const [from, to] of Object.entries(stubs)) source = source.split(from).join(to)
  const code = babel.transformFileSync(file, {
    configFile: false,
    babelrc: false,
    plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')],
  }).code
  return { code, source }
}

const loadModule = (code, fakeRequire = {}) => {
  const module = { exports: {} }
  const req = (id) => {
    if (id in fakeRequire) return fakeRequire[id]
    return require(id)
  }
  new Function('require', 'module', 'exports', code)(req, module, module.exports)
  return module.exports
}

const wordLyricCode = compile('src/utils/musicSdk/wy/wordLyric.js').code
const wordLyric = loadModule(wordLyricCode, { '@/utils/debugLog': { getLogFilter: () => false } })

const foreignSource = require('fs')
  .readFileSync(path.join(root, 'src/utils/musicSdk/wy/foreignWordLyric.js'), 'utf8')
  .replace("import { getLogFilter } from '@/utils/debugLog'", 'const getLogFilter = () => false')
  .replace(
    /import \{[\s\S]*?\} from '\.\/wordLyric'/,
    'const { alignWordBounds, fitWordsToText, formatWordLine, isSameLineTextKey, lineTextKey, parseDisplayLines, parseExistingWordLyric, parseYrcWordLyric } = require("./wordLyric")'
  )
const foreignCode = babel.transformSync(foreignSource, {
  filename: 'foreignWordLyric.js',
  configFile: false,
  babelrc: false,
  plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')],
}).code
const foreign = loadModule(foreignCode, { './wordLyric': wordLyric })

const buildMap = (lxlyric) => {
  const map = new Map()
  const parsed = wordLyric.parseExistingWordLyric(lxlyric)
  const source = parsed.size ? parsed : wordLyric.parseYrcWordLyric(lxlyric)
  for (const words of source.values()) {
    const aligned = wordLyric.alignWordBounds(words)
    map.set(aligned.map((word) => word.text).join(''), aligned)
  }
  return map
}

test('跨平台逐字：文本一字不差时直接命中', () => {
  const map = buildMap('[00:14.000]<0,300>把<300,300>回忆<600,900>拼好<1500,400>给你')
  assert.ok(foreign.pickWords(map, '把回忆拼好给你'))
})

test('跨平台逐字：差一个字仍能配上，不再整行丢掉', () => {
  const map = buildMap('[00:18.000]<0,300>我<300,300>知道<600,400>你<1000,900>不会')
  assert.ok(foreign.pickWords(map, '我知道你不会来'))
})

test('跨平台逐字：不相干的行不会被误配', () => {
  const map = buildMap('[00:14.000]<0,300>把<300,300>回忆<600,900>拼好<1500,400>给你')
  assert.equal(foreign.pickWords(map, '完全不相干的一句'), null)
})

test('跨平台逐字：来源给 `[startMs,durMs](a,b,c)` 也能读出逐字', () => {
  const map = buildMap('[14000,2000](14000,300,0)把(14300,300,0)回忆(14600,900,0)拼好')
  assert.ok(foreign.pickWords(map, '把回忆拼好'))
})
