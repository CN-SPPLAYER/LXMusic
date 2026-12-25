import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  normalizeUserApiUrl,
  validateUserApiScriptResponse,
  runUserApiUpdates,
} = require('../../.tmp/autotest/src/utils/userApiImport.js')

test('音源更新链接只接受 http(s)', () => {
  assert.equal(normalizeUserApiUrl(' https://example.com/a.js '), 'https://example.com/a.js')
  assert.equal(normalizeUserApiUrl('http://example.com/a.js'), 'http://example.com/a.js')
  assert.throws(() => normalizeUserApiUrl('ftp://example.com/a.js'))
  assert.throws(() => normalizeUserApiUrl('example.com/a.js'))
  assert.throws(() => normalizeUserApiUrl(''))
})

test('音源脚本响应校验状态码、内容与大小', () => {
  assert.equal(validateUserApiScriptResponse({ statusCode: 200, body: '/* x */' }), '/* x */')
  assert.throws(() => validateUserApiScriptResponse({ statusCode: 404, body: '/* x */' }))
  assert.throws(() => validateUserApiScriptResponse({ statusCode: 200, body: '' }))
  assert.throws(() => validateUserApiScriptResponse({ statusCode: 200, body: 123 }))
  assert.throws(() =>
    validateUserApiScriptResponse({ statusCode: 200, body: 'x'.repeat(9_000_001) })
  )
})

test('批量更新按无链接/更新/未变/失败分别统计且不抛出', async () => {
  const apis = [
    { id: 'a', name: '无链接' },
    { id: 'b', name: '有更新', sourceUrl: 'https://example.com/b.js' },
    { id: 'c', name: '无变化', sourceUrl: 'https://example.com/c.js' },
    { id: 'd', name: '失败', sourceUrl: 'https://example.com/d.js' },
  ]
  const result = await runUserApiUpdates({
    apis,
    fetchScript: (url) => ({
      promise:
        url.endsWith('/d.js')
          ? Promise.reject(new Error('network'))
          : Promise.resolve({ statusCode: 200, body: `script:${url}` }),
    }),
    replaceScript: async (id, script) => ({
      changed: id === 'b',
      apiInfo: { id, name: id, script },
    }),
  })
  assert.deepEqual(result.summary, { updated: 1, unchanged: 1, failed: 1, skipped: 1 })
  assert.equal(result.results.find((item) => item.id === 'a').status, 'skipped')
  assert.equal(result.results.find((item) => item.id === 'b').status, 'updated')
  assert.equal(result.results.find((item) => item.id === 'c').status, 'unchanged')
  assert.equal(result.results.find((item) => item.id === 'd').status, 'failed')
  assert.match(result.results.find((item) => item.id === 'd').message, /network/)
})
