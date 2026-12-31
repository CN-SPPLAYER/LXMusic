const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const TARGET = path.join(
  ROOT,
  'node_modules',
  'react-native-pager-view',
  'android',
  'src',
  'main',
  'java',
  'com',
  'reactnativepagerview',
  'NestedScrollableHost.kt'
)

const FROM = `      if (scaledDx > touchSlop || scaledDy > touchSlop) {
        NativeGestureUtil.notifyNativeGestureStarted(this, e)
        nativeGestureStarted = true

        if (orientation == null) return
        if (isVpHorizontal == (scaledDy > scaledDx)) {
          // Gesture is perpendicular, allow all parents to intercept
          parent.requestDisallowInterceptTouchEvent(false)
        } else {
          // Gesture is parallel, query child if movement in that direction is possible
          if (canChildScroll(orientation, if (isVpHorizontal) dx else dy)) {
            // Child can scroll, disallow all parents to intercept
            parent.requestDisallowInterceptTouchEvent(true)
          } else {
            // Child cannot scroll, allow all parents to intercept
            parent.requestDisallowInterceptTouchEvent(false)
          }
        }
      }`

const TO = `      if (scaledDx > touchSlop || scaledDy > touchSlop) {
        if (isVpHorizontal == (scaledDy > scaledDx)) {
          return
        }

        NativeGestureUtil.notifyNativeGestureStarted(this, e)
        nativeGestureStarted = true

        if (orientation == null) return
        if (canChildScroll(orientation, if (isVpHorizontal) dx else dy)) {
          parent.requestDisallowInterceptTouchEvent(true)
        } else {
          parent.requestDisallowInterceptTouchEvent(false)
        }
      }`

if (!fs.existsSync(TARGET)) {
  console.warn('[pager-view-patch] react-native-pager-view not installed, skipped.')
  process.exit(0)
}

let code = fs.readFileSync(TARGET, 'utf8')

if (code.includes(TO)) {
  console.warn('[pager-view-patch] already applied, skipped.')
  process.exit(0)
}

const crlf = code.includes('\r\n')
const from = crlf ? FROM.replace(/\n/g, '\r\n') : FROM
const to = crlf ? TO.replace(/\n/g, '\r\n') : TO

if (!code.includes(from)) {
  console.warn('[pager-view-patch] expected snippet not found, skipped.')
  process.exit(0)
}

code = code.replace(from, to)
fs.writeFileSync(TARGET, code, 'utf8')
console.warn('[pager-view-patch] kept perpendicular gestures for JS responders.')
