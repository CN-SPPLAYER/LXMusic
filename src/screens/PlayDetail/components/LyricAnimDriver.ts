import { type RefObject } from 'react'
import { type View } from 'react-native'
import { getCurrentPositionMsShared } from '@/core/player/lyricClock'

interface AnimEntry {
  ref: RefObject<View | null>
  tailRef: RefObject<View | null> | null
  tailInnerRef: RefObject<View | null> | null
  lineTime: number
  total: number
  textWidth: number
  textLeft: number
  lastWidth: number
}

class LyricAnimDriverImpl {
  private entries = new Map<string, AnimEntry>()
  private rafId = 0
  private running = false

  register(
    id: string,
    ref: RefObject<View | null>,
    lineTime: number,
    total: number,
    tailRef: RefObject<View | null> | null = null,
    tailInnerRef: RefObject<View | null> | null = null
  ) {
    this.entries.set(id, {
      ref,
      tailRef,
      tailInnerRef,
      lineTime,
      total,
      textWidth: 0,
      textLeft: 0,
      lastWidth: -1,
    })
    this.ensureRunning()
  }

  unregister(id: string) {
    this.entries.delete(id)
    if (this.entries.size === 0) this.stop()
  }

  updateParams(id: string, lineTime: number, total: number) {
    const e = this.entries.get(id)
    if (e) {
      e.lineTime = lineTime
      e.total = total
    }
  }

  updateLayout(id: string, textWidth: number, textLeft: number) {
    const e = this.entries.get(id)
    if (e) {
      e.textWidth = textWidth
      e.textLeft = textLeft
      e.lastWidth = -1
      this.applyEntry(e, getCurrentPositionMsShared().value)
    }
  }

  private ensureRunning() {
    if (this.running) return
    this.running = true
    this.rafId = requestAnimationFrame(this.tick)
  }

  private stop() {
    this.running = false
    cancelAnimationFrame(this.rafId)
  }

  private applyEntry(e: AnimEntry, currentMs: number) {
    const { ref, tailRef, tailInnerRef, lineTime, total, textWidth, textLeft } = e
    if (lineTime < 0 || textWidth <= 0 || !ref.current) return

    let p = total > 0 ? (currentMs - lineTime) / total : 1
    p = Math.max(0, Math.min(1, p))

    const w = p * textWidth
    if (Math.abs(w - e.lastWidth) < 0.25) return
    e.lastWidth = w
    ref.current.setNativeProps({ style: { left: textLeft, width: w } })
    if (tailRef?.current) tailRef.current.setNativeProps({ style: { left: textLeft + w } })
    if (tailInnerRef?.current) {
      tailInnerRef.current.setNativeProps({
        style: { transform: [{ translateX: -(textLeft + w) }] },
      })
    }
  }

  private tick = () => {
    if (this.entries.size === 0) {
      this.running = false
      return
    }

    const currentMs = getCurrentPositionMsShared().value
    this.entries.forEach((e) => this.applyEntry(e, currentMs))

    this.rafId = requestAnimationFrame(this.tick)
  }
}

export const lyricAnimDriver = new LyricAnimDriverImpl()
