import { useMemo } from 'react'
import type { AppData } from '../lib/types'
import { addDays, daysBetween, fmtDate, fmtTime, round, today } from '../lib/calc'
import { Card, Empty, LineChart, Pill } from '../components/ui'

const RUN = '#ffb020'

export default function Run({ d }: { d: AppData }) {
  const now = today()
  const { goal, milestones, runs, weeks, status, easyPace } = d.run
  const sorted = [...runs].sort((a, b) => a.date.localeCompare(b.date))
  const longest = sorted.length ? Math.max(...sorted.map((r) => r.km)) : 0
  const daysToGoal = daysBetween(now, goal.date)
  const nextMs = milestones.filter((m) => m.date >= now).sort((a, b) => a.date.localeCompare(b.date))[0]

  const curWeek = weeks.find((w) => now >= w.start && now < addDays(w.start, 7))
  const weekRuns = curWeek ? sorted.filter((r) => r.date >= curWeek.start && r.date < addDays(curWeek.start, 7)) : []
  const weekKm = round(weekRuns.reduce((n, r) => n + r.km, 0), 2)

  const weekly = weeks.slice(0, Math.max(8, (curWeek?.wk ?? 0) + 3)).map((w) => ({
    ...w,
    done: round(sorted.filter((r) => r.date >= w.start && r.date < addDays(w.start, 7)).reduce((n, r) => n + r.km, 0), 1),
  }))
  const maxWeek = Math.max(...weekly.map((w) => Math.max(w.total ?? w.long, w.done)))

  return (
    <div className="space-y-3 px-4">
      <Card className="glow-run overflow-hidden !p-0">
        <div className="flex items-start justify-between p-4 pb-0">
          <div>
            <div className="label">Longest run</div>
            <div className="num text-[56px] leading-none font-extrabold" style={{ color: RUN }}>
              {longest.toFixed(2)}<span className="text-xl text-mute">km</span>
            </div>
          </div>
          <div className="text-right">
            <div className="label">{goal.label}</div>
            <div className="num text-3xl font-bold">{daysToGoal > 0 ? daysToGoal : 0}<span className="text-sm text-mute"> days</span></div>
            <div className="text-[11px] text-mute">{fmtDate(goal.date, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
          </div>
        </div>
        <Road done={longest} goal={goal.km} milestones={milestones.filter((m) => m.km <= goal.km)} />
        <div className="grid grid-cols-2 border-t border-line text-center">
          <div className="border-r border-line py-3">
            <div className="label">To go</div>
            <div className="num text-2xl font-bold">{Math.max(0, round(goal.km - longest, 2))} km</div>
          </div>
          <div className="py-3">
            <div className="label">Next milestone</div>
            <div className="num text-2xl font-bold">{nextMs ? `${nextMs.km} km` : '—'}</div>
            {nextMs && <div className="text-[11px] text-mute">{nextMs.label} · {fmtDate(nextMs.date)}</div>}
          </div>
        </div>
      </Card>

      {status && !/^(ok|clear|all clear)$/i.test(status.flag.trim()) && (
        <Card delay={40} className="border-lift/40 !bg-[#1c120f]">
          <div className="flex items-center gap-2">
            <Pill color="#ff5a36" solid>⚠ {status.flag}</Pill>
            <span className="text-xs text-mute">since {fmtDate(status.since)}</span>
          </div>
          {status.note && <div className="mt-2 text-sm leading-snug text-soft">{status.note}</div>}
        </Card>
      )}

      {curWeek && (
        <Card delay={80}>
          <div className="mb-2 flex items-center justify-between">
            <div className="label">Week {curWeek.wk} · from {fmtDate(curWeek.start, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
            <Pill color={RUN}>Long run {curWeek.long} km</Pill>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="num text-4xl font-extrabold">{weekKm}</span>
            <span className="text-sm text-mute">/ {curWeek.total ?? '?'} km this week</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#1d2029]">
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, (weekKm / (curWeek.total || 1)) * 100)}%`, background: RUN }} />
          </div>
        </Card>
      )}

      <Card delay={120}>
        <div className="mb-1 flex items-baseline justify-between">
          <div className="label">Pace per run</div>
          <div className="text-[11px] text-mute">easy zone {fmtTime(easyPace[0])}–{fmtTime(easyPace[1])}/km</div>
        </div>
        <LineChart
          points={sorted.map((r, i) => ({ x: i, y: r.timeSec / r.km }))}
          color={RUN} band={easyPace} invert yFormat={(v) => fmtTime(v)}
        />
        <div className="text-[10px] text-mute">Higher = faster. Shaded band = the easy zone.</div>
      </Card>

      <Card delay={160}>
        <div className="label mb-3">Weekly km · plan vs done</div>
        <div className="space-y-1.5">
          {weekly.map((w) => (
            <div key={w.wk} className="flex items-center gap-2">
              <span className={`w-7 text-[11px] font-bold ${curWeek?.wk === w.wk ? 'text-white' : 'text-mute'}`}>W{w.wk}</span>
              <div className="relative h-4 flex-1">
                <div className="absolute inset-y-0 left-0 rounded border border-dashed" style={{ width: `${((w.total ?? w.long) / maxWeek) * 100}%`, borderColor: `${RUN}55` }} />
                <div className="absolute inset-y-0 left-0 rounded" style={{ width: `${(w.done / maxWeek) * 100}%`, background: RUN }} />
              </div>
              <span className="num w-16 text-right text-sm"><b>{w.done}</b><span className="text-mute">/{w.total ?? `${w.long}L`}</span></span>
            </div>
          ))}
        </div>
      </Card>

      <Card delay={200}>
        <div className="label mb-3">Recent runs</div>
        {sorted.length ? (
          <ul className="space-y-2">
            {[...sorted].reverse().slice(0, 8).map((r) => {
              const pace = r.timeSec / r.km
              const inZone = pace >= easyPace[0] && pace <= easyPace[1]
              return (
                <li key={r.date + r.km} className="flex items-center justify-between gap-3 rounded-2xl bg-panel-2 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">{fmtDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' })}{r.long && <span className="ml-2 text-[10px] font-bold text-run">LONG</span>}</div>
                    {r.feel && <div className="truncate text-xs text-mute">{r.feel}</div>}
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="num text-xl font-bold">{r.km}<span className="text-xs text-mute">km</span></div>
                    <div className={`text-[11px] font-semibold ${inZone ? 'text-fuel' : 'text-mute'}`}>{fmtTime(pace)}/km</div>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : <Empty>No runs logged yet.</Empty>}
      </Card>
    </div>
  )
}

/** A winding road from start to the goal distance, filled up to the longest run. */
function Road({ done, goal, milestones }: { done: number; goal: number; milestones: { km: number; label: string }[] }) {
  const W = 360
  const H = 300
  const { pts, cum } = useMemo(() => {
    const pts: [number, number][] = []
    const N = 240
    for (let i = 0; i <= N; i++) {
      const t = i / N
      pts.push([W / 2 + 120 * Math.sin(t * Math.PI * 2.4 - 0.4) * (0.55 + 0.45 * t), H - 30 - t * (H - 60)])
    }
    const cum = [0]
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    return { pts, cum }
  }, [])
  const total = cum[cum.length - 1]
  const at = (km: number) => {
    const L = (Math.min(km, goal) / goal) * total
    let i = cum.findIndex((c) => c >= L)
    if (i <= 0) return pts[0]
    const f = (L - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)
    return [pts[i - 1][0] + f * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + f * (pts[i][1] - pts[i - 1][1])] as [number, number]
  }
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const doneLen = (Math.min(done, goal) / goal) * total
  const me = at(done)

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <defs>
        <filter id="rglow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <path d={d} fill="none" stroke="#1a1d25" strokeWidth="26" strokeLinecap="round" />
      <path d={d} fill="none" stroke="#2a2f3b" strokeWidth="1.5" strokeDasharray="6 8" />
      <path
        d={d} fill="none" stroke={RUN} strokeWidth="10" strokeLinecap="round" filter="url(#rglow)" className="draw"
        strokeDasharray={`${doneLen} ${total}`} style={{ ['--len' as string]: `${doneLen}` }}
      />
      {Array.from({ length: Math.floor(goal) - 1 }, (_, i) => i + 1).map((k) => {
        const [x, y] = at(k)
        const passed = k <= done
        return (
          <g key={k}>
            <circle cx={x} cy={y} r="3" fill={passed ? '#08090c' : '#3a4050'} />
            <text x={x + (x > W / 2 ? 18 : -18)} y={y + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill={passed ? RUN : '#4a5162'}>{k}</text>
          </g>
        )
      })}
      {milestones.map((m) => {
        const [x, y] = at(m.km)
        return (
          <g key={m.label} transform={`translate(${x},${y})`}>
            <line x1="0" y1="0" x2="0" y2="-26" stroke="#fff" strokeWidth="2" />
            <path d="M0,-26 L16,-21 L0,-16 Z" fill={m.km >= goal ? RUN : '#fff'} />
          </g>
        )
      })}
      <text x={pts[0][0]} y={pts[0][1] + 22} textAnchor="middle" fontSize="10" fontWeight="700" fill="#7d8597">START</text>
      <text x={pts[pts.length - 1][0]} y={pts[pts.length - 1][1] - 32} textAnchor="middle" fontSize="11" fontWeight="800" fill={RUN}>{goal} KM</text>
      <g transform={`translate(${me[0]},${me[1]})`}>
        <circle r="13" fill={RUN} opacity="0.25" className="pulse-dot" />
        <circle r="8" fill="#fff" stroke={RUN} strokeWidth="3" />
      </g>
    </svg>
  )
}
