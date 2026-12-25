import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { EFFORT } from '../lib/entries'

/** Green at 1, yellow in the middle, red at 10. */
export function effortColor(v: number): string {
  const t = (v - 1) / 9
  return t < 0.5 ? `color-mix(in oklab, #ffc93c ${Math.round(t * 200)}%, #3ecf7a)` : `color-mix(in oklab, #ff4b33 ${Math.round((t - 0.5) * 200)}%, #ffc93c)`
}

const TEN = Array.from({ length: 10 }, (_, i) => 10 - i)

/** Optional 1 to 10 rating. The knob follows the finger, the number rolls, and everything shares one colour. */
export function EffortSlider({ value, onChange }: { value: number | undefined; onChange: (v: number | undefined) => void }) {
  const track = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<number | null>(null) // exact position while dragging
  const shown = value ?? 5
  const pos = drag ?? shown
  const color = value ? effortColor(pos) : 'var(--color-tile)'

  const at = (e: PointerEvent) => {
    const r = track.current!.getBoundingClientRect()
    return 1 + Math.min(1, Math.max(0, (e.clientX - r.left - 18) / (r.width - 36))) * 9
  }
  const move = (e: PointerEvent) => {
    const v = at(e)
    setDrag(v)
    if (Math.round(v) !== value) onChange(Math.round(v))
  }
  const key = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    onChange(Math.min(10, Math.max(1, shown + step)))
  }
  const left = `calc(18px + (100% - 36px) * ${(pos - 1) / 9})`

  return (
    <div data-nodrag>
      <div className="flex min-h-11 items-center justify-between">
        <h3 className="h2">How hard was it?</h3>
        {value ? <button type="button" onClick={() => onChange(undefined)} className="min-h-11 px-1 text-[15px] font-semibold text-tile">Clear</button> : <span className="text-[15px] text-tile">Optional</span>}
      </div>
      <div className={`flex items-center gap-4 transition-opacity duration-300 ${value ? '' : 'opacity-40'}`} aria-hidden>
        {/* one column of numbers that rolls past a window */}
        <div className="reel num" style={{ color }}>
          <div style={{ transform: `translateY(${-(10 - shown) * 10}%)` }}>{TEN.map((n) => <span key={n}>{n}</span>)}</div>
        </div>
        <div className="reel-text">
          <div style={{ transform: `translateY(${-(10 - shown) * 10}%)` }}>{TEN.map((n) => <span key={n}>{value ? EFFORT[n] : 'Slide to rate'}</span>)}</div>
        </div>
      </div>
      <div
        ref={track} className="effort" role="slider" tabIndex={0} aria-label="Effort" aria-valuemin={1} aria-valuemax={10} aria-valuenow={shown}
        aria-valuetext={value ? `${value}, ${EFFORT[value]}` : 'Not rated'} onKeyDown={key}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e) }}
        onPointerMove={(e) => { if (drag != null) move(e) }}
        onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}
      >
        <div className="effort-track" />
        <div className={`effort-fill ${drag == null ? 'settle' : ''}`} style={{ ['--at' as string]: left, opacity: value ? 1 : 0 }} />
        <div className={`effort-knob ${drag == null ? 'settle' : 'held'}`} style={{ left, background: value ? color : 'var(--color-white)' }} />
      </div>
      <div className="flex justify-between text-sm text-tile" aria-hidden><span>Effortless</span><span>Max effort</span></div>
    </div>
  )
}

export const EffortTag = ({ v }: { v: number }) => (
  <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><i className="size-2.5 rounded-full" style={{ background: effortColor(v) }} />Effort {v}, {EFFORT[v].toLowerCase()}</span>
)
