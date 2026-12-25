import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { calm, slide, useSheetDrag } from '../lib/gestures'
import type { Insight } from '../lib/insights'
import { PHOTOS, type PhotoName } from '../lib/photos'

// ---------- layout ----------

export function Hero({ photo, eyebrow, title, children }: { photo?: PhotoName; eyebrow?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <header className={`hero ${photo ? 'hero-photo' : ''}`}>
      {photo && <Photo key={photo} name={photo} />}
      {eyebrow && <div className="mb-1.5 text-[15px] font-medium">{eyebrow}</div>}
      <h1 className="title">{title}</h1>
      {children && <p className="mt-2 text-foam">{children}</p>}
    </header>
  )
}

/** Shows a blurred 16 px version straight away, then fades the real photo in. */
function Photo({ name }: { name: PhotoName }) {
  const p = PHOTOS[name]
  const [ready, setReady] = useState(false)
  return (
    <div className="hero-img" style={{ backgroundImage: `url(${p.blur})` }}>
      <img src={p.src} alt="" className={ready ? 'ready' : ''} onLoad={() => setReady(true)} ref={(el) => { if (el?.complete && el.naturalWidth) setReady(true) }} />
    </div>
  )
}

export function Section({ title, aside, children }: { title?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-8 first:mt-0">
      {title && (
        <div className="mb-2 flex items-baseline justify-between gap-4">
          <h2 className="h2">{title}</h2>
          {aside && <div className="shrink-0 text-sm text-tile">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

export function Note({ of: i }: { of: Insight }) {
  if (!i) return null
  return <Section title={i.title}><p className="-mt-1 text-[15px] text-tile">{i.text}</p></Section>
}

export const Quiet = ({ children }: { children: ReactNode }) => <p className="text-[15px] text-tile">{children}</p>

export function BigNumber({ value, children, size = 34 }: { value: string; children?: ReactNode; size?: number }) {
  return (
    <div className="mb-3 text-lg font-medium text-foam">
      <span className="num text-white" style={{ fontSize: size }}>{value}</span>{children && <> {children}</>}
    </div>
  )
}

// ---------- the lane rope: every "how far along am I" in the app ----------

/** White floats fill up; the last stretch is red, like the final 5 m of a real lane rope. */
export function Rope({ value, max, n = 25, end = Math.round(n / 5), thin, label }: {
  value: number; max: number; n?: number; end?: number; thin?: boolean; label: string
}) {
  const p = max > 0 ? value / max : 0
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(p))
    return () => cancelAnimationFrame(r)
  }, [p])
  // never look full before it is, and never look empty once something counts
  const on = shown >= 1 ? n : shown <= 0 ? 0 : Math.min(n - 1, Math.max(1, Math.round(shown * n)))
  return (
    <div className={`rope ${thin ? 'thin' : ''}`} role="img" aria-label={label}>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{ ['--i' as string]: i }} className={`${i < on ? 'on' : ''} ${i >= n - end ? 'end' : ''}`} />
      ))}
    </div>
  )
}

export const Divider = () => <div className="divider" aria-hidden>{Array.from({ length: 34 }, (_, i) => <i key={i} />)}</div>

// ---------- controls ----------

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  const i = options.findIndex((o) => o.id === value)
  return (
    <div role="group" aria-label={label} className="relative grid rounded-2xl bg-basin p-1 text-[15px]" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      <span aria-hidden className="absolute inset-y-1 left-1 rounded-xl bg-white transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
        style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${i * 100}%)` }} />
      {options.map((o) => (
        <button key={o.id} onClick={() => onChange(o.id)} aria-pressed={o.id === value}
          className={`relative min-h-11 transition-colors duration-200 ${o.id === value ? 'font-bold text-deep' : 'font-medium text-tile'}`}>{o.label}</button>
      ))}
    </div>
  )
}

/** A list row. With `children` it opens to show the detail. */
export function Row({ title, sub, right, children }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const main = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {sub && <span className={`text-sm text-tile ${children && !open ? 'line-clamp-1' : 'block'}`}>{sub}</span>}
      </span>
      {right && <span className="shrink-0 text-right">{right}</span>}
    </>
  )
  if (!children) return <div className="flex min-h-12 items-center gap-4 py-2">{main}</div>
  return (
    <div>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={id} className="flex min-h-12 w-full items-center gap-4 py-2 text-left">
        {main}
        <svg viewBox="0 0 12 12" aria-hidden className={`size-3 shrink-0 text-tile transition-transform duration-300 ${open ? 'rotate-180' : ''}`}><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <div id={id} className={`more ${open ? 'open' : ''}`}><div><div className="pb-3 text-sm text-foam">{children}</div></div></div>
    </div>
  )
}

export function Button({ children, onClick, tone = 'plain', disabled }: { children: ReactNode; onClick?: () => void; tone?: 'plain' | 'main' | 'danger'; disabled?: boolean }) {
  const look = { plain: 'bg-float text-white', main: 'bg-white text-deep', danger: 'bg-red text-deep' }[tone]
  return <button onClick={onClick} disabled={disabled} className={`min-h-12 w-full rounded-2xl px-3 font-bold active:opacity-80 disabled:opacity-50 ${look}`}>{children}</button>
}

// ---------- charts ----------

/** Points over time. Drag or tap to read any point; the latest is read out by default. */
export function Plot({ points, read, line, band, invert, base, high, area, height = 130 }: {
  points: { x: number; y: number }[]
  read: (i: number) => ReactNode
  line?: { x: number; y: number }[]
  band?: { range: [number, number]; label: string }
  invert?: boolean
  base?: { y: number; label: string }
  high?: (i: number) => boolean
  /** join the points and fill down to zero, for totals like weekly distance */
  area?: boolean
  height?: number
}) {
  const [sel, setSel] = useState<number | null>(null)
  if (!points.length) return null
  const cur = Math.min(sel ?? points.length - 1, points.length - 1)
  const W = 342, P = 14
  if (area) line = points
  const ys = [...(area ? [0] : []), ...points.map((p) => p.y), ...(line ?? []).map((p) => p.y), ...(band?.range ?? []), ...(base ? [base.y] : [])]
  const lo = Math.min(...ys), span = Math.max(...ys) - lo || 1
  const x0 = points[0].x, dx = points[points.length - 1].x - x0 || 1
  const sx = (x: number) => (points.length === 1 ? W / 2 : P + ((x - x0) / dx) * (W - 2 * P))
  const sy = (y: number) => { const t = (y - lo) / span; return P + (invert ? t : 1 - t) * (height - 2 * P) }
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * W
    setSel(points.reduce((b, p, i) => (Math.abs(sx(p.x) - x) < Math.abs(sx(points[b].x) - x) ? i : b), 0))
  }
  return (
    <div data-nodrag>
      <div className="mb-1 text-[15px] text-foam" aria-live="polite">{read(cur)}</div>
      <svg viewBox={`0 0 ${W} ${height}`} className="block w-full touch-pan-y" onPointerDown={pick} onPointerMove={(e) => e.buttons && pick(e)} role="img" aria-label="Chart. Tap a point to read it above.">
        {band && (
          <>
            <rect x="0" width={W} y={Math.min(sy(band.range[0]), sy(band.range[1]))} height={Math.abs(sy(band.range[0]) - sy(band.range[1]))} rx="8" fill="#0f4054" />
            <text x="10" y={Math.max(sy(band.range[0]), sy(band.range[1])) - 8} fontSize="13" fill="#a9cbd3">{band.label}</text>
          </>
        )}
        {base && (
          <>
            <path d={`M0 ${sy(base.y)}H${W}`} stroke="#3b7389" strokeDasharray="2 5" />
            <text x={W / 2} y={sy(base.y) + (sy(base.y) > height - 12 ? -7 : 13)} textAnchor="middle" fontSize="13" fill="#a9cbd3">{base.label}</text>
          </>
        )}
        {area && points.length > 1 && <path d={`M${sx(points[0].x)} ${sy(0)}${points.map((p) => `L${sx(p.x)} ${sy(p.y)}`).join('')}L${sx(points[points.length - 1].x)} ${sy(0)}Z`} fill="#164a5e" />}
        <path d={`M${sx(points[cur].x)} 0V${height}`} stroke="#3b7389" />
        {line && line.length > 1 && <path d={line.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x)} ${sy(p.y)}`).join('')} fill="none" stroke="#f4f8f6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
        {points.map((p, i) => (
          <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={i === cur ? 8 : 5.5} fill={!high || high(i) ? '#ffc93c' : '#f4f8f6'} stroke="#06222e" strokeWidth="2" />
        ))}
      </svg>
    </div>
  )
}

/** Plan (dim) against done (white), one column per week or day. Tap a column to read it. */
export function Columns({ items, read, start, height = 110 }: {
  items: { key: string | number; plan: number | null; done: number; tick?: string; over?: boolean }[]
  read: (i: number) => ReactNode
  start: number
  height?: number
}) {
  const [sel, setSel] = useState<number | null>(null)
  const cur = Math.min(sel ?? start, items.length - 1)
  const max = Math.max(1, ...items.map((i) => Math.max(i.plan ?? 0, i.done)))
  return (
    <div>
      <div className="mb-2 text-[15px] text-foam" aria-live="polite">{read(cur)}</div>
      <div className="flex gap-[3px]">
        {items.map((w, i) => (
          <button key={w.key} onClick={() => setSel(i)} aria-pressed={i === cur} aria-label={`Show ${w.tick || w.key}`} className="min-w-0 flex-1">
            <span className="relative block" style={{ height }}>
              {w.plan != null && <span className="absolute inset-x-0 bottom-0 rounded-md bg-float" style={{ height: `${(w.plan / max) * 100}%` }} />}
              <span className={`absolute inset-x-0 bottom-0 rounded-md ${w.over ? 'bg-red' : 'bg-white'}`} style={{ height: `${(w.done / max) * 100}%` }} />
              {/* the plan stays visible as a line when it has been passed */}
              {w.plan != null && w.done >= w.plan && <span className="absolute inset-x-0 h-0.5 bg-deep" style={{ bottom: `${(w.plan / max) * 100}%` }} />}
            </span>
            <span className={`mt-1.5 block text-[13px] ${i === cur ? 'font-bold text-yellow' : 'text-tile'}`}>{w.tick ?? '\u00a0'}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export function Spark({ values }: { values: number[] }) {
  const lo = Math.min(...values), span = Math.max(...values) - lo || 1
  const at = (v: number, i: number) => [3 + (i / (values.length - 1)) * 58, values.every((x) => x === lo) ? 14 : 24 - ((v - lo) / span) * 20]
  const last = at(values[values.length - 1], values.length - 1)
  return (
    <svg viewBox="0 0 64 28" className="h-7 w-16" aria-hidden>
      <polyline points={values.map((v, i) => at(v, i).join()).join(' ')} fill="none" stroke="#a9cbd3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="3" fill="#ffc93c" />
    </svg>
  )
}

// ---------- sheet ----------

/**
 * Bottom sheet. Closes by pulling down, tapping outside, the button, Esc or the iPhone back swipe.
 * `instant` skips the exit animation when iOS already animated the page away.
 */
export function Sheet({ open, instant, onClose, title, children }: { open: boolean; instant: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const dlg = useRef<HTMLDialogElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const shade = useRef<HTMLDivElement>(null)
  useSheetDrag(panel, body, shade, onClose)

  useLayoutEffect(() => {
    const d = dlg.current!, p = panel.current!, s = shade.current!
    if (open) {
      const fresh = !d.open
      if (fresh) { d.showModal(); d.focus(); body.current!.scrollTop = 0 }
      const from = Number(s.style.opacity || 0)
      s.style.opacity = '1'
      s.animate([{ opacity: fresh ? 0 : from }, { opacity: 1 }], { duration: calm() ? 1 : 250 })
      slide(p, 'y', 0, 420, undefined, fresh ? p.offsetHeight : undefined)
    } else if (d.open) {
      if (instant) return d.close()
      const from = Number(s.style.opacity || 1)
      s.style.opacity = '0'
      s.animate([{ opacity: from }, { opacity: 0 }], { duration: calm() ? 1 : 220 })
      slide(p, 'y', p.offsetHeight, 260, () => d.close())
    }
  }, [open, instant])

  return (
    <dialog ref={dlg} tabIndex={-1} className="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }}>
      <div ref={shade} className="sheet-shade" onClick={onClose} />
      <div ref={panel} className="sheet-panel">
        <div className="px-6 pt-3 pb-3">
          <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-line" />
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-[26px] leading-tight font-extrabold tracking-tight">{title}</h2>
            <button onClick={onClose} aria-label="Close" className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-foam">
              <svg viewBox="0 0 20 20" className="size-5" aria-hidden><path d="M4 4l12 12M16 4L4 16" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
            </button>
          </div>
        </div>
        <div ref={body} className="sheet-body">{children}</div>
      </div>
    </dialog>
  )
}
