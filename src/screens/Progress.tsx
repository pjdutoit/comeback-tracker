import type { AppData } from '../lib/types'
import { activityOn, clamp, daysBetween, fmtDate, lastNDays, planFor, round, targetFor, today, totals, weightTrend } from '../lib/calc'
import { Card, Empty, LineChart, Stat } from '../components/ui'

const BODY = '#a78bfa'
const FUEL = '#c6f432'

export default function Progress({ d }: { d: AppData }) {
  const now = today()
  const { body } = d
  const trend = weightTrend(body.entries)
  const latest = trend[trend.length - 1]
  const change = latest ? round(latest.trend - body.start.weightKg, 1) : 0
  const bfEntry = [...body.entries].filter((e) => e.bodyFat != null).pop()
  const bf = bfEntry?.bodyFat ?? body.start.bodyFat
  const lean = latest ? latest.trend * (1 - bf / 100) : null
  const goalWeight = lean ? round(lean / (1 - body.goal.bodyFat / 100), 1) : null
  const bfProgress = clamp((body.start.bodyFat - bf) / (body.start.bodyFat - body.goal.bodyFat))

  // nutrition: last 14 days
  const days14 = lastNDays(now, 14)
  const nut = days14.map((date) => {
    const t = targetFor(d.targets, date)
    const f = d.food[date]
    const s = totals(f)
    return { date, t, s, logged: (f?.meals.length ?? 0) > 0 }
  })
  // today is still being logged, so it stays out of the averages
  const logged = nut.filter((n) => n.logged && n.date < now)
  const avgK = logged.length ? Math.round(logged.reduce((a, n) => a + n.s.kcal, 0) / logged.length) : null
  const avgT = logged.length ? Math.round(logged.reduce((a, n) => a + (n.t?.kcal ?? 0), 0) / logged.length) : null
  const proteinHits = logged.filter((n) => n.t && n.s.protein >= n.t.protein * 0.95).length
  const maxK = Math.max(1, ...nut.map((n) => Math.max(n.s.kcal, n.t?.kcal ?? 0)))

  // consistency: last 28 days
  const firstDay = [d.gym.sessions[0]?.date, d.run.runs[0]?.date, d.swim.swims[0]?.date, body.start.date].filter(Boolean).sort()[0]!
  const cal = lastNDays(now, 28).map((date) => {
    const a = activityOn(d, date)
    const p = planFor(d, date)
    const n = +a.swim + +a.gym + +a.run
    const real = (s: string | null) => !!s && !/^(off|optional|rest)/i.test(s)
    const planned = real(p.swim) || real(p.gym) || real(p.run)
    const before = date < firstDay
    const missed = !before && date < now && planned && n === 0
    return { date, n, a, missed, before }
  })
  let doubleMiss = 0
  cal.forEach((c, i) => { if (c.missed && cal[i - 1]?.missed) doubleMiss++ })
  const activeDays = cal.filter((c) => c.n > 0).length
  const offset = (new Date(cal[0].date + 'T12:00:00Z').getUTCDay() + 6) % 7 // Monday-first grid

  return (
    <div className="space-y-3 px-4">
      <Card className="relative overflow-hidden" delay={0}>
        <div className="flex items-start justify-between">
          <Stat label="Weight (trend)" value={latest ? latest.trend.toFixed(1) : '—'} unit="kg" color={BODY}
            sub={latest ? `${change > 0 ? '+' : ''}${change} kg since ${fmtDate(body.start.date)}` : 'No weigh-ins yet'} />
          <Stat label="Start" value={body.start.weightKg} unit="kg" />
        </div>
        <div className="mt-3">
          <LineChart
            points={trend.map((p) => ({ x: daysBetween(body.start.date, p.date), y: p.weightKg }))}
            secondary={trend.map((p) => ({ x: daysBetween(body.start.date, p.date), y: p.trend }))}
            color={BODY} yFormat={(v) => v.toFixed(1)}
          />
        </div>
        <div className="text-[10px] text-mute">Dots = weigh-ins. Line = smoothed trend. Weigh-ins marked as off are left out.</div>
      </Card>

      <Card delay={60}>
        <div className="label mb-3">Body fat · {body.start.bodyFat}% → {body.goal.bodyFat}%</div>
        <div className="relative h-4 rounded-full bg-[#1d2029]">
          <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(4, bfProgress * 100)}%`, background: `linear-gradient(90deg, ${BODY}55, ${BODY})` }} />
        </div>
        <div className="mt-2 flex justify-between text-xs">
          <span className="text-mute">{body.start.bodyFat}% start</span>
          <span className="num text-base font-bold" style={{ color: BODY }}>{bf}% now{bfEntry ? '' : ' (est.)'}</span>
          <span className="text-mute">{body.goal.bodyFat}% goal</span>
        </div>
        {goalWeight && (
          <div className="mt-3 rounded-2xl bg-panel-2 p-3 text-xs text-soft">
            Keeping your current muscle, {body.goal.bodyFat}% lands at about <b className="num text-base text-white">{goalWeight} kg</b>
            <span className="text-mute">, roughly {round(latest!.trend - goalWeight, 1)} kg of fat to go (~est).</span>
          </div>
        )}
      </Card>

      <Card delay={120}>
        <div className="mb-3 flex items-baseline justify-between">
          <div className="label">Calories · last 14 days</div>
          {avgK != null && <div className="text-xs text-mute">avg to yesterday <b className="num text-base text-white">{avgK}</b> / {avgT}</div>}
        </div>
        {nut.some((n) => n.logged) ? (
          <>
            <div className="flex h-32 items-end gap-1">
              {nut.map((n) => {
                const over = n.t && n.s.kcal > n.t.kcal * 1.08
                return (
                  <div key={n.date} className="relative flex h-full flex-1 flex-col justify-end">
                    {n.t && n.logged && <div className="absolute w-full border-t-2 border-dashed border-white/40" style={{ bottom: `${(n.t.kcal / maxK) * 100}%` }} />}
                    <div className="w-full rounded-t-md" style={{ height: `${(n.s.kcal / maxK) * 100}%`, background: over ? '#ff4d4d' : FUEL, opacity: n.logged ? 1 : 0.15 }} />
                  </div>
                )
              })}
            </div>
            <div className="mt-1 flex justify-between text-[9px] text-mute"><span>{fmtDate(days14[0])}</span><span>today</span></div>
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3">
              <Stat label="Days logged" value={logged.length} unit="/13" />
              <Stat label="Protein hit" value={proteinHits} unit={`/${logged.length}`} color={FUEL} />
            </div>
          </>
        ) : <Empty>Once meals are logged, your 14-day intake vs target shows up here.</Empty>}
      </Card>

      <Card delay={180}>
        <div className="mb-3 flex items-baseline justify-between">
          <div className="label">Last 4 weeks · never miss twice</div>
          <div className="text-xs text-mute"><b className="num text-base text-white">{activeDays}</b> active days</div>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => <div key={i} className="text-center text-[9px] font-bold text-mute">{w}</div>)}
          {Array.from({ length: offset }, (_, i) => <div key={'x' + i} />)}
          {cal.map((c) => (
            <div
              key={c.date}
              className="relative aspect-square rounded-lg"
              style={{
                background: c.before ? 'transparent' : c.n === 0 ? (c.missed ? '#2a1616' : '#16181e') : `rgba(198,244,50,${0.25 + 0.25 * c.n})`,
                boxShadow: c.date === now ? 'inset 0 0 0 1.5px #fff' : c.missed ? 'inset 0 0 0 1px #ff4d4d55' : undefined,
              }}
              title={c.date}
            >
              <span className={`absolute top-0.5 left-1 text-[8px] font-bold ${c.n ? 'text-ink' : 'text-mute'}`}>{Number(c.date.slice(8))}</span>
              <div className="absolute right-1 bottom-1 flex gap-[2px]">
                {c.a.swim && <i className="size-1 rounded-full bg-swim" />}
                {c.a.gym && <i className="size-1 rounded-full bg-lift" />}
                {c.a.run && <i className="size-1 rounded-full bg-run" />}
              </div>
            </div>
          ))}
        </div>
        <div className={`mt-3 rounded-xl px-3 py-2 text-xs font-semibold ${doubleMiss ? 'bg-[#2a1616] text-red-300' : 'bg-[#16200a] text-fuel'}`}>
          {doubleMiss ? `Missed two planned days in a row ${doubleMiss}× in the last 4 weeks.` : 'No double misses in the last 4 weeks. Keep it moving.'}
        </div>
      </Card>
    </div>
  )
}
