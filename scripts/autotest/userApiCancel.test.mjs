import vm from 'node:vm'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'

const preloadPath = path.resolve('android/app/src/main/assets/script/user-api-preload.js')
const source = fs.readFileSync(preloadPath, 'utf8')

const createRuntime = () => {
  const calls = []
  const context = vm.createContext({
    console: { log() {}, warn() {}, error() {} },
  })
  context.__lx_native_call__ = (key, action, data) => {
    calls.push({ key, action, data: data == null ? null : JSON.parse(data) })
  }
  for (const name of [
    'set_timeout',
    'utils_str2b64',
    'utils_b642buf',
    'utils_str2md5',
    'utils_aes_encrypt',
    'utils_rsa_encrypt',
  ]) {
    context['__lx_native_call__' + name] = () => ''
  }
  vm.runInContext(source, context)
  const key = 'test-key'
  vm.runInContext(
    `globalThis.lx_setup(${JSON.stringify(key)}, 'user_api_test', 'test', '', '1', '', '', '')`,
    context
  )
  const native = (action, data) => {
    if (data === undefined) return context.__lx_native__(key, action)
    return context.__lx_native__(key, action, JSON.stringify(data))
  }
  return { context, calls, key, native }
}

const flush = async (times = 6) => {
  for (let i = 0; i < times; i++) await new Promise((resolve) => setImmediate(resolve))
}

test('preload aborts plugin http requests when native cancels the outer request', async () => {
  const { context, calls, native } = createRuntime()
  vm.runInContext(
    `globalThis.__aborts = []
    lx.on(lx.EVENT_NAMES.request, ({ source, action, info }) => {
      return new Promise((resolve, reject) => {
        const abort = lx.request('https://api.example.test/url', { method: 'get' }, (err, resp, body) => {
          if (err) reject(err)
          else resolve('https://cdn.example.test/song.mp3')
        })
        globalThis.__aborts.push(abort)
      })
    })`,
    context
  )

  native('request', {
    requestKey: 'outer-1',
    data: { source: 'kw', action: 'musicUrl', info: { type: '128k', musicInfo: {} } },
  })
  const first = calls.find((item) => item.action === 'request')
  assert.ok(first)
  assert.equal(first.data.url, 'https://api.example.test/url')

  native('response', {
    requestKey: first.data.requestKey,
    error: null,
    response: { statusCode: 200, statusMessage: 'OK', headers: {}, body: {} },
  })
  await flush()
  const success = calls.find(
    (item) => item.action === 'response' && item.data.requestKey === 'outer-1'
  )
  assert.ok(success)
  assert.equal(success.data.status, true)
  assert.equal(success.data.result.data.url, 'https://cdn.example.test/song.mp3')

  calls.length = 0
  native('request', {
    requestKey: 'outer-2',
    data: { source: 'kw', action: 'musicUrl', info: { type: '128k', musicInfo: {} } },
  })
  const second = calls.find((item) => item.action === 'request')
  assert.ok(second)
  native('cancelRequest', { requestKey: 'outer-2' })
  const cancelled = calls.find((item) => item.action === 'cancelRequest')
  assert.ok(cancelled)
  assert.equal(cancelled.data, second.data.requestKey)
  native('response', {
    requestKey: second.data.requestKey,
    error: 'aborted',
    response: null,
  })
  await flush()
  assert.equal(
    calls.some((item) => item.action === 'response' && item.data.requestKey === 'outer-2'),
    false
  )
})

test('preload attaches async continuation requests to the active request scope', async () => {
  const { context, calls, native } = createRuntime()
  vm.runInContext(
    `lx.on(lx.EVENT_NAMES.request, ({ source, action, info }) => {
      return Promise.resolve().then(() => {
        return new Promise((resolve, reject) => {
          lx.request('https://api.example.test/late', { method: 'get' }, (err, resp, body) => {
            if (err) reject(err)
            else resolve('https://cdn.example.test/late.mp3')
          })
        })
      })
    })`,
    context
  )
  native('request', {
    requestKey: 'outer-3',
    data: { source: 'kw', action: 'musicUrl', info: { type: '128k', musicInfo: {} } },
  })
  await flush()
  const inner = calls.find((item) => item.action === 'request')
  assert.ok(inner)
  assert.equal(inner.data.url, 'https://api.example.test/late')
  native('cancelRequest', { requestKey: 'outer-3' })
  const cancelled = calls.find((item) => item.action === 'cancelRequest')
  assert.ok(cancelled)
  assert.equal(cancelled.data, inner.data.requestKey)
  native('response', {
    requestKey: inner.data.requestKey,
    error: null,
    response: { statusCode: 200, statusMessage: 'OK', headers: {}, body: {} },
  })
  await flush()
  assert.equal(
    calls.some((item) => item.action === 'response' && item.data.requestKey === 'outer-3'),
    false
  )
})
