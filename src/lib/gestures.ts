import { useEffect, useRef, type RefObject } from 'react'

const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Where an element is right now, even halfway through an animation. */
function grab(el: HTMLElement, axis: 'x' | 'y'): number {
  const m = new DOMMatrix(getComputedStyle(el).transform)
  el.getAnimations().forEach((a) => a.cancel())
  return axis === 'x' ? m.m41 : m.m42
}

/** Slides an element from where it is to a new offset. Calling it again takes over from the current position. */
export function slide(el: HTMLElement, axis: 'x' | 'y', to: number, ms: number, onDone?: () => void, from = grab(el, axis)) {
  const css = (v: number) => `translate${axis.toUpperCase()}(${v}px)`
  el.style.transform = to === 0 ? '' : css(to)
  const a = el.animate([{ transform: css(from) }, { transform: css(to) }], { duration: calm() ? 1 : ms, easing: EASE })
  if (onDone) a.onfinish = onDone
}

/** Things that need sideways movement themselves (sliders, charts, the day strip) opt out with data-nodrag. */
const busyTarget = (e: TouchEvent) => !!(e.target as Element).closest?.('[data-nodrag], input, select, textarea')

type Dir = 1 | -1
export type Pager = {
  can: (d: Dir) => boolean
  /** show the neighbour beside the current page, or null to take it away */
  peek: (d: Dir | null) => void
  /** the neighbour is now fully in view: make it the current page */
  settle: (d: Dir) => void
}

/** Swipe between pages. Both pages follow the finger, and the movement can be caught halfway. */
export function usePager(ref: RefObject<HTMLElement | null>, pager: Pager, on: boolean) {
  const cb = useRef(pager)
  cb.current = pager
  useEffect(() => {
    const el = ref.current
    if (!el || !on) return
    let x0 = 0, y0 = 0, base = 0, pos = 0, lastX = 0, lastT = 0, v = 0
    let mode: 'idle' | 'maybe' | 'drag' = 'idle'
    let shown: Dir | null = null
    const start = (e: TouchEvent) => {
      const t = e.touches[0]
      // the left edge belongs to iOS's own back swipe
      if (e.touches.length > 1 || t.clientX < 28 || busyTarget(e)) { mode = 'idle'; return }
      x0 = lastX = t.clientX; y0 = t.clientY; lastT = e.timeStamp; v = 0; mode = 'maybe'
    }
    const move = (e: TouchEvent) => {
      if (mode === 'idle') return
      const t = e.touches[0]
      if (mode === 'maybe') {
        const dx = Math.abs(t.clientX - x0), dy = Math.abs(t.clientY - y0)
        if (dy > 10 && dy > dx * 0.7) { mode = 'idle'; return }
        if (dx < 12) return
        mode = 'drag'
        x0 = t.clientX
        base = grab(el, 'x')
        if (!base) shown = null
      }
      if (e.cancelable) e.preventDefault()
      v = (t.clientX - lastX) / Math.max(1, e.timeStamp - lastT)
      lastX = t.clientX; lastT = e.timeStamp
      pos = base + t.clientX - x0
      const dir: Dir = pos < 0 ? 1 : -1
      const ok = cb.current.can(dir)
      if (ok && shown !== dir) { shown = dir; cb.current.peek(dir) }
      el.style.transform = `translateX(${ok ? pos : pos * 0.25}px)`
    }
    const end = () => {
      if (mode !== 'drag') return
      mode = 'idle'
      const dir: Dir = pos < 0 ? 1 : -1
      const fling = Math.abs(v) > 0.35
      const go = cb.current.can(dir) && (fling ? Math.sign(v) === Math.sign(pos) : Math.abs(pos) > el.clientWidth * 0.4)
      if (go) slide(el, 'x', -dir * el.clientWidth, 280, () => { shown = null; cb.current.settle(dir); el.style.transform = '' })
      else slide(el, 'x', 0, 320, () => { shown = null; cb.current.peek(null) })
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
    }
  }, [ref, on])
}

/** Pull a sheet down to dismiss it, from its header or whenever its content is scrolled to the top. */
export function useSheetDrag(panel: RefObject<HTMLElement | null>, body: RefObject<HTMLElement | null>, shade: RefObject<HTMLElement | null>, close: () => void) {
  const cb = useRef(close)
  cb.current = close
  useEffect(() => {
    const el = panel.current
    if (!el) return
    let y0 = 0, base = 0, dy = 0, lastY = 0, lastT = 0, v = 0, drag = false, header = false, off = false
    const start = (e: TouchEvent) => {
      off = !!(e.target as Element).closest?.('[data-nodrag]')
      y0 = lastY = e.touches[0].clientY; lastT = e.timeStamp; dy = 0; v = 0; drag = false
      header = !body.current?.contains(e.target as Node)
    }
    const move = (e: TouchEvent) => {
      if (off) return
      const y = e.touches[0].clientY
      dy = y - y0
      if (!drag) {
        if (!e.cancelable || dy < 6 || !(header || (body.current?.scrollTop ?? 0) <= 0)) return
        drag = true
        y0 = y; dy = 0
        base = grab(el, 'y')
      }
      if (e.cancelable) e.preventDefault()
      v = (y - lastY) / Math.max(1, e.timeStamp - lastT)
      lastY = y; lastT = e.timeStamp
      const pos = Math.max(0, base + dy)
      el.style.transform = `translateY(${pos}px)`
      if (shade.current) shade.current.style.opacity = String(1 - pos / el.offsetHeight)
    }
    const end = () => {
      if (!drag) return
      drag = false
      if (dy > el.offsetHeight * 0.3 || (v > 0.5 && dy > 0)) return cb.current()
      slide(el, 'y', 0, 320)
      if (shade.current) shade.current.style.opacity = '1'
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
    }
  }, [panel, body, shade])
}
