const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const TARGET = path.join(
  ROOT,
  'node_modules',
  'react-native-video',
  'android',
  'src',
  'main',
  'java',
  'com',
  'brentvatne',
  'exoplayer',
  'ReactExoplayerView.java'
)

if (!fs.existsSync(TARGET)) {
  console.log('[rnv-audio-speed-patch] react-native-video not installed, skipped.')
  process.exit(0)
}

let source = fs.readFileSync(TARGET, 'utf8')

if (source.includes('.setEnableAudioTrackPlaybackParams(true)')) {
  console.log('[rnv-audio-speed-patch] already applied, skipped.')
  process.exit(0)
}

const from = `.setEnableDecoderFallback(true)
                        .forceEnableMediaCodecAsynchronousQueueing();`

const to = `.setEnableDecoderFallback(true)
                        .setEnableAudioTrackPlaybackParams(true)
                        .forceEnableMediaCodecAsynchronousQueueing();`

if (!source.includes(from)) {
  console.log('[rnv-audio-speed-patch] target block not found, skipped.')
  process.exit(0)
}

fs.writeFileSync(TARGET, source.replace(from, to), 'utf8')
console.log('[rnv-audio-speed-patch] framework audio speed adjustment enabled.')
