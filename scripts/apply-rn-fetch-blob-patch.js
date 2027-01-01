const fs = require('fs')
const path = require('path')

const target = path.resolve(
  __dirname,
  '..',
  'node_modules',
  'rn-fetch-blob',
  'react-native.config.js'
)
const invalidConfig = `module.exports = {
  dependency: {
    hooks: {
      prelink: 'node ./node_modules/rn-fetch-blob/scripts/prelink.js',
    },
  },
};
`
const validConfig = `module.exports = {};
`

if (!fs.existsSync(target)) {
  console.log('[rn-fetch-blob-patch] rn-fetch-blob not installed, skipped.')
  process.exit(0)
}

const request = path.join(path.dirname(target), 'android/src/main/java/com/RNFetchBlob/RNFetchBlobReq.java')
const source = fs.readFileSync(request, 'utf8').replace(/\r\n/g, '\n')
const guard = 'if (!(responseBody instanceof RNFetchBlobFileResp)) {'
const failure = 'throw new IOException("RNFetchBlob response initialization failed", ex);'
if (!source.includes(guard) || !source.includes(failure)) {
  const patched = source
    .replace('try {\n                        Response originalResponse = chain.proceed(req);', `Response originalResponse = chain.proceed(req);
                    try {`)
    .replace(/catch\(SocketException e\) \{\s*timeout = true;[\s\S]*?return chain\.proceed\(chain\.request\(\)\);/, `catch (Exception ex) {
                        originalResponse.close();
                        if (ex instanceof IOException) throw (IOException) ex;
                        ${failure}
                    }`)
    .replace('ResponseBody responseBody = resp.body();', `ResponseBody responseBody = resp.body();
                ${guard}
                    callback.invoke("Download response was not initialized.", null, null);
                    break;
                }`)
  if (!patched.includes(guard) || !patched.includes(failure) ||
      !patched.includes('Response originalResponse = chain.proceed(req);\n                    try {')) {
    throw new Error('Unsupported RNFetchBlobReq.java response handling')
  }
  fs.writeFileSync(request, patched, 'utf8')
}

const config = fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n')
if (config === validConfig) {
  console.log('[rn-fetch-blob-patch] already applied, skipped.')
  process.exit(0)
}
if (config !== invalidConfig) {
  console.warn('[rn-fetch-blob-patch] config mismatch, unchanged.')
  process.exitCode = 1
} else {
  fs.writeFileSync(target, validConfig, 'utf8')
  console.log('[rn-fetch-blob-patch] removed dependency.hooks unsupported by RN 0.73.')
}
