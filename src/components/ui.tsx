import type { ReactNode } from 'react'
import { clamp } from '../lib/calc'

export function Card({ children, className = '', delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <section className={`card rise p-4 ${className}`} style={{ animationDelay: `${delay}ms` }}>
      {children}
    </section>
  )
}

export function Header({ kicker, title, accent, right }: { kicker: string; title: string; accent: string; right?: ReactNode }) {
  return (
    <header className="safe-top flex items-end justify-between px-5 pb-4">
      <div>
        <div className="label" style={{ color: accent }}>{kicker}</div>
        <h1 className="num mt-1 text-[40px] leading-none font-extrabold uppercase">{title}</h1>
      </div>
      {right}
    </header>
  )
}

/** Animated progress ring. value/max may exceed 1 (overflow shown as a second lap). */
export function Ring({
  value, max, size = 220, stroke = 18, color, track = '#1d2029', children,
}: { value: number; max: number; size?: number; stroke?: number; color: string; track?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const p = max > 0 ? value / max : 0
  const first = clamp(p)
  const over = clamp(p - 1)
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          className="draw" cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={`${first * c} ${c}`}
          style={{ ['--len' as string]: `${first * c}`, strokeDashoffset: 0, filter: `drop-shadow(0 0 10px ${color}66)` }}
        />
        {over > 0 && (
          <circle
            className="draw" cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#ff4d4d" strokeWidth={stroke}
            strokeLinecap="round" strokeDasharray={`${over * c} ${c}`}
            style={{ ['--len' as string]: `${over * c}`, strokeDashoffset: 0 }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

export function Bar({ value, max, color, height = 8 }: { value: number; max: number; color: string; height?: number }) {
  const p = max > 0 ? clamp(value / max) : 0
  return (
    <div className="w-full overflow-hidden rounded-full bg-[#1d2029]" style={{ height }}>
      <div
        className="h-full rounded-full transition-[width] duration-1000 ease-out"
        style={{ width: `${p * 100}%`, background: value > max * 1.05 ? '#ff4d4d' : color, boxShadow: `0 0 12px ${color}55` }}
      />
    </div>
  )
}

export function Stat({ label, value, unit, color, sub }: { label: string; value: ReactNode; unit?: string; color?: string; sub?: ReactNode }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="num mt-1 text-3xl font-bold leading-none" style={{ color }}>
        {value}
        {unit && <span className="ml-1 text-base font-semibold text-mute">{unit}</span>}
      </div>
      {sub && <div className="mt-1 text-xs text-mute">{sub}</div>}
    </div>
  )
}

export function Pill({ children, color, solid }: { children: ReactNode; color: string; solid?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider"
      style={solid ? { background: color, color: '#08090c' } : { background: `${color}1a`, color, boxShadow: `inset 0 0 0 1px ${color}40` }}
    >
      {children}
    </span>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-mute">{children}</div>
}

/** Small line chart with optional band and reference lines. Hand-rolled SVG. */
export function LineChart({
  points, color, height = 140, band, refs = [], yFormat = (v: number) => String(v), invert = false, secondary,
}: {
  points: { x: number; y: number; label?: string }[]
  color: string
  height?: number
  band?: [number, number]
  refs?: { y: number; label: string; color?: string }[]
  yFormat?: (v: number) => string
  invert?: boolean
  secondary?: { x: number; y: number }[]
}) {
  const W = 320
  const H = height
  const pad = { l: 34, r: 10, t: 10, b: 18 }
  const all = [...points.map((p) => p.y), ...(secondary ?? []).map((p) => p.y), ...refs.map((r) => r.y), ...(band ?? [])]
  if (!points.length) return <Empty>No data yet</Empty>
  let lo = Math.min(...all)
  let hi = Math.max(...all)
  if (hi - lo < 1e-6) { lo -= 1; hi += 1 }
  const span = hi - lo
  lo -= span * 0.12
  hi += span * 0.12
  const xs = points.map((p) => p.x).concat((secondary ?? []).map((p) => p.x))
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  const sx = (x: number) => pad.l + (x1 === x0 ? (W - pad.l - pad.r) / 2 : ((x - x0) / (x1 - x0)) * (W - pad.l - pad.r))
  const sy = (y: number) => {
    const t = (y - lo) / (hi - lo)
    return pad.t + (invert ? t : 1 - t) * (H - pad.t - pad.b)
  }
  const path = (ps: { x: number; y: number }[]) => ps.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ')
  const ticks = [lo + (hi - lo) * 0.15, (lo + hi) / 2, hi - (hi - lo) * 0.15]
  const id = `g${color.slice(1)}`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }}>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} stroke="#1d2029" />
          <text x={pad.l - 6} y={sy(t) + 3} textAnchor="end" fontSize="9" fill="#5d6475">{yFormat(t)}</text>
        </g>
      ))}
      {band && (
        <rect x={pad.l} width={W - pad.l - pad.r} y={Math.min(sy(band[0]), sy(band[1]))} height={Math.abs(sy(band[0]) - sy(band[1]))} fill={color} opacity="0.09" rx="4" />
      )}
      {refs.map((r) => (
        <g key={r.label}>
          <line x1={pad.l} x2={W - pad.r} y1={sy(r.y)} y2={sy(r.y)} stroke={r.color ?? '#5d6475'} strokeDasharray="4 4" />
          <text x={W - pad.r} y={sy(r.y) - 4} textAnchor="end" fontSize="9" fill={r.color ?? '#7d8597'} fontWeight="600">{r.label}</text>
        </g>
      ))}
      {points.length > 1 && !secondary && (
        <path d={`${path(points)} L${sx(points[points.length - 1].x)},${H - pad.b} L${sx(points[0].x)},${H - pad.b} Z`} fill={`url(#${id})`} />
      )}
      {secondary && secondary.length > 1 && <path d={path(secondary)} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
      {points.length > 1 && (
        <path d={path(points)} fill="none" stroke={color} strokeWidth={secondary ? 1.2 : 2.5} strokeDasharray={secondary ? '3 3' : undefined} strokeLinecap="round" strokeLinejoin="round" opacity={secondary ? 0.6 : 1} />
      )}
      {points.map((p, i) => (
        <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={i === points.length - 1 ? 4.5 : 2.5} fill={i === points.length - 1 ? color : '#08090c'} stroke={color} strokeWidth="1.5" />
      ))}
    </svg>
  )
}
