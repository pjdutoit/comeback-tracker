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

/** Swipe left/right between days. The page follows the finger and can be caught mid-flight. */
export function useDaySwipe(ref: RefObject<HTMLElement | null>, step: (n: 1 | -1) => void, can: (n: 1 | -1) => boolean) {
  const cb = useRef({ step, can })
  cb.current = { step, can }
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let x0 = 0, y0 = 0, base = 0, dx = 0, lastX = 0, lastT = 0, v = 0
    let mode: 'idle' | 'maybe' | 'drag' = 'idle'
    const start = (e: TouchEvent) => {
      const t = e.touches[0]
      // the left edge belongs to iOS's own back swipe
      if (e.touches.length > 1 || t.clientX < 28) { mode = 'idle'; return }
      x0 = lastX = t.clientX; y0 = t.clientY; lastT = e.timeStamp; v = 0; dx = 0; mode = 'maybe'
    }
    const move = (e: TouchEvent) => {
      if (mode === 'idle') return
      const t = e.touches[0]
      dx = t.clientX - x0
      if (mode === 'maybe') {
        const dy = Math.abs(t.clientY - y0)
        if (dy > 10 && dy > Math.abs(dx)) { mode = 'idle'; return }
        if (Math.abs(dx) < 10) return
        mode = 'drag'
        base = grab(el, 'x')
      }
      if (e.cancelable) e.preventDefault()
      v = (t.clientX - lastX) / Math.max(1, e.timeStamp - lastT)
      lastX = t.clientX; lastT = e.timeStamp
      const pos = base + dx
      el.style.transform = `translateX(${cb.current.can(pos < 0 ? 1 : -1) ? pos : pos * 0.25}px)`
    }
    const end = () => {
      if (mode !== 'drag') return
      mode = 'idle'
      const dir = dx < 0 ? 1 : -1
      const far = Math.abs(dx) > 90 || (Math.abs(v) > 0.4 && Math.sign(v) === Math.sign(dx))
      if (!far || !cb.current.can(dir)) return slide(el, 'x', 0, 320)
      const w = el.clientWidth
      slide(el, 'x', -dir * w, 160, () => {
        cb.current.step(dir)
        slide(el, 'x', 0, 280, undefined, dir * w * 0.5)
      })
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
  }, [ref])
}

/** Pull a sheet down to dismiss it, from its header or whenever its content is scrolled to the top. */
export function useSheetDrag(panel: RefObject<HTMLElement | null>, body: RefObject<HTMLElement | null>, shade: RefObject<HTMLElement | null>, close: () => void) {
  const cb = useRef(close)
  cb.current = close
  useEffect(() => {
    const el = panel.current
    if (!el) return
    let y0 = 0, base = 0, dy = 0, lastY = 0, lastT = 0, v = 0, drag = false, header = false
    const start = (e: TouchEvent) => {
      y0 = lastY = e.touches[0].clientY; lastT = e.timeStamp; dy = 0; v = 0; drag = false
      header = !body.current?.contains(e.target as Node)
    }
    const move = (e: TouchEvent) => {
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
