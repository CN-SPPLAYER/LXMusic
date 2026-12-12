const fs = require('fs')
const path = require('path')

const projectRoot = process.argv[2] || path.resolve(__dirname, '..')
const pluginRoot = path.join(projectRoot, 'node_modules', '@react-native', 'gradle-plugin')
const sourceFile = path.join(
  pluginRoot,
  'src',
  'main',
  'kotlin',
  'com',
  'facebook',
  'react',
  'tasks',
  'BundleHermesCTask.kt'
)

if (!fs.existsSync(sourceFile)) process.exit(0)

const source = fs.readFileSync(sourceFile, 'utf8')
if (!source.includes('--reset-cache')) process.exit(0)

const patched = source.replace(/^[ \t]*add\("--reset-cache"\)\r?\n/m, '')
if (patched === source) process.exit(0)

fs.writeFileSync(sourceFile, patched)
fs.rmSync(path.join(pluginRoot, 'build'), { recursive: true, force: true })
console.log('[patch] react-native gradle bundle cache: reset-cache removed')
