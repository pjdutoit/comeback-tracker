import type { AppData } from './types'
import { DISTANCES } from './running'
import {
  addDays, dayStatus, daysBetween, eventState, fmtDate, fmtInt, fmtSwim, fmtTime, isTimed, lastNDays, liftHistory, planFor, repHistory, round, setCount,
  targetFor, totals, weightTrend,
} from './calc'

export type Insight = { title: string; text: string } | null

// ---------- food ----------

/** Averages over the logged days in a list. Days without meals are left out, never counted as zero. */
export function foodStats(d: AppData, days: string[]) {
  const rows = days.flatMap((date) => {
    const t = targetFor(d.targets, date)
    return d.food[date]?.meals.length && t ? [{ date, t, s: totals(d.food[date]) }] : []
  })
  const n = rows.length
  const avg = (f: (r: (typeof rows)[0]) => number) => (n ? Math.round(rows.reduce((a, r) => a + f(r), 0) / n) : 0)
  const short = rows.filter((r) => r.s.protein < r.t.protein * 0.95)
  return {
    n, kcal: avg((r) => r.s.kcal), target: avg((r) => r.t.kcal), proteinHits: n - short.length,
    proteinShort: short.length ? Math.round(short.reduce((a, r) => a + r.t.protein - r.s.protein, 0) / short.length) : 0,
  }
}

/** Today is still being eaten, so averages always stop at yesterday. */
export const lastFullDays = (now: string, n: number) => lastNDays(addDays(now, -1), n)

export function foodInsight(d: AppData, now: string): Insight {
  const f = foodStats(d, lastFullDays(now, 7))
  if (f.n < 3) return null
  if (f.proteinHits < f.n * 0.7)
    return { title: 'Protein is the one to fix', text: `You hit it on ${f.proteinHits} of your last ${f.n} logged days. The other days were about ${f.proteinShort} g short.` }
  const diff = f.kcal - f.target
  if (Math.abs(diff) <= f.target * 0.04)
    return { title: 'Food is on track', text: `You averaged ${fmtInt(f.kcal)} kcal over ${f.n} logged days. The target was ${fmtInt(f.target)}.` }
  return {
    title: diff > 0 ? 'Eating a bit over' : 'Eating a bit under',
    text: `You averaged ${fmtInt(f.kcal)} kcal over ${f.n} logged days, ${fmtInt(Math.abs(diff))} ${diff > 0 ? 'above' : 'below'} target.`,
  }
}

// ---------- gym ----------

export function gymInsight(d: AppData, now: string): Insight {
  const since = addDays(now, -28)
  const gains = Object.entries(liftHistory(d)).flatMap(([name, all]) => {
    const pts = all.filter((p) => p.date >= since)
    if (pts.length < 2) return []
    const a = pts[0], b = pts[pts.length - 1]
    return [{ name, a, b, pct: b.e1rm / a.e1rm - 1 }]
  })
  const top = gains.sort((x, y) => y.pct - x.pct)[0]
  if (!top || top.pct < 0.02) return null
  return {
    title: `${top.name} is climbing fastest`,
    text: `From ${top.a.kg} kg × ${top.a.reps} on ${fmtDate(top.a.date)} to ${top.b.kg} kg × ${top.b.reps} on ${fmtDate(top.b.date)}.`,
  }
}

// ---------- swim ----------

export function swimInsight(d: AppData, now: string): Insight {
  const wk = d.swim.program.weeks.find((w) => now <= w.end)?.wk ?? 12
  const next = [4, 8, 12].find((b) => b >= wk) ?? 12
  const rows = d.swim.events.flatMap((e) => {
    const { race } = eventState(d, e)
    const band = e.bands[String(next)]
    return race && band ? [{ event: e.event, gap: round(race.sec - band, 2), band }] : []
  }).sort((a, b) => a.gap - b.gap)
  const best = rows[0]
  if (!best) return null
  return best.gap <= 0
    ? { title: `${best.event} is ahead of plan`, text: `You're already under your week ${next} mark of ${fmtSwim(best.band)}.` }
    : { title: `${best.event} is closest`, text: `About ${best.gap.toFixed(1)} s to find to reach your week ${next} mark of ${fmtSwim(best.band)}.` }
}

// ---------- run ----------

export function runInsight(d: AppData): Insight {
  const [fast, slow] = d.run.easyPace
  const runs = [...d.run.runs].filter((r) => !r.estimate).sort((a, b) => a.date.localeCompare(b.date))
  const last = runs.slice(-3)
  if (last.length < 3) return null
  const pace = last.map((r) => r.timeSec / r.km)
  const zone = `${fmtTime(fast)} to ${fmtTime(slow)}`
  if (pace.every((p) => p < fast)) return { title: 'Slow down a little', text: `Your last three runs were all faster than your easy pace of ${zone}.` }
  if (pace.every((p) => p >= fast && p <= slow)) return { title: 'Pacing is right', text: `Your last three runs all stayed in your easy zone of ${zone}.` }
  const inZone = pace.filter((p) => p >= fast && p <= slow).length
  return { title: 'Keep it easy', text: `${inZone} of your last three runs stayed in your easy zone of ${zone}.` }
}

// ---------- body ----------

export function bodyFacts(d: AppData) {
  const { body } = d
  const trend = weightTrend(body.entries)
  const latest = trend[trend.length - 1] ?? null
  const reading = [...body.entries].filter((e) => e.bodyFat != null).sort((a, b) => a.date.localeCompare(b.date)).pop() ?? null
  const bf = reading?.bodyFat ?? body.start.bodyFat
  const goalWeight = latest ? round((latest.trend * (1 - bf / 100)) / (1 - body.goal.bodyFat / 100), 1) : null
  return { trend, latest, change: latest ? round(latest.trend - body.start.weightKg, 1) : 0, reading, bf, goalWeight }
}

export function bodyInsight(d: AppData): Insight {
  const { latest, goalWeight, reading } = bodyFacts(d)
  if (!latest || !goalWeight || goalWeight >= latest.trend) return null
  return {
    title: `${d.body.goal.bodyFat}% is about ${goalWeight} kg`,
    text: `That's ${round(latest.trend - goalWeight, 1)} kg of fat to lose if you keep your muscle. It's an estimate from your ${reading ? 'last' : 'starting'} body fat reading.`,
  }
}

// ---------- new bests ----------

/** `rank` decides which one leads when several land at once: swims, then runs, then the biggest lift jump. */
export type Best = { id: string; date: string; title: string; value: string; was: string; rank: number }

/** Every time a lift, rep count, longest run or swim test beat all earlier ones. */
export function bests(d: AppData): Best[] {
  const out: Best[] = []
  for (const [name, pts] of Object.entries(liftHistory(d))) {
    let top = pts[0]
    for (const p of pts.slice(1))
      if (p.e1rm > top.e1rm + 0.01) {
        out.push({ id: `lift:${name}:${p.date}`, date: p.date, title: name, value: `${p.kg} kg × ${p.reps}`, was: `${top.kg} kg × ${top.reps}`, rank: p.e1rm / top.e1rm })
        top = p
      }
  }
  for (const [name, pts] of Object.entries(repHistory(d))) {
    const unit = isTimed(name) ? 's' : 'reps'
    let top = pts[0]
    for (const p of pts.slice(1))
      if (p.reps > top.reps) {
        out.push({ id: `reps:${name}:${p.date}`, date: p.date, title: name, value: `${p.reps} ${unit}`, was: `${top.reps} ${unit}`, rank: 1 })
        top = p
      }
  }
  const runs = [...d.run.runs].sort((a, b) => a.date.localeCompare(b.date))
  let far = runs[0]
  for (const r of runs.slice(1))
    if (r.km > far.km) {
      out.push({ id: `run:${r.date}`, date: r.date, title: 'Longest run', value: `${r.km} km`, was: `${far.km} km`, rank: 10 })
      far = r
    }
  for (const { m, name } of DISTANCES) {
    if (m < 1000) continue
    let top: number | null = null
    for (const r of runs) {
      const sec = r.strava?.efforts?.[m]
      if (!sec) continue
      if (top && sec < top) out.push({ id: `effort:${m}:${r.date}`, date: r.date, title: `Fastest ${name}`, value: fmtTime(sec), was: fmtTime(top), rank: 15 })
      top = Math.min(top ?? Infinity, sec)
    }
  }
  const swum: Record<string, number> = {}
  for (const t of [...d.swim.tests].sort((a, b) => a.date.localeCompare(b.date))) {
    const prev = swum[t.event]
    if (prev != null && t.sec < prev) out.push({ id: `swim:${t.event}:${t.date}`, date: t.date, title: t.event, value: fmtSwim(t.sec), was: fmtSwim(prev), rank: 20 })
    swum[t.event] = Math.min(prev ?? Infinity, t.sec)
  }
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

const SEEN = 'comeback.seenBests'

/** Bests that haven't been celebrated on this device yet. Only recent ones, so old data never floods in. */
export function unseenBests(d: AppData, now: string): Best[] {
  let seen: string[] | null = null
  try { seen = JSON.parse(localStorage.getItem(SEEN) || 'null') } catch { /* treat as first run */ }
  const from = addDays(now, seen ? -7 : -1)
  return bests(d).filter((b) => b.date >= from && b.date <= now && !seen?.includes(b.id)).sort((a, b) => b.rank - a.rank)
}

export function markBestsSeen(d: AppData) {
  localStorage.setItem(SEEN, JSON.stringify(bests(d).map((b) => b.id)))
}

// ---------- weekly recap ----------

export function recap(d: AppData, monday: string, now: string) {
  const week = (from: string) => {
    const to = addDays(from, 6)
    const inWeek = (x: { date: string }) => x.date >= from && x.date <= to && x.date <= now
    const gym = d.gym.sessions.filter(inWeek)
    const run = d.run.runs.filter(inWeek)
    const swim = d.swim.swims.filter(inWeek)
    const swimDays = new Set([...swim, ...d.swim.tests.filter(inWeek)].map((s) => s.date)).size
    return {
      swims: swimDays, swimKm: round(swim.reduce((n, s) => n + s.km, 0), 1),
      gyms: gym.length, sets: gym.reduce((n, s) => n + s.exercises.reduce((k, e) => k + setCount(e), 0), 0),
      runs: run.length, runKm: round(run.reduce((n, r) => n + r.km, 0), 1), runSec: run.reduce((n, r) => n + r.timeSec, 0),
      efforts: [...gym, ...run, ...swim].flatMap((x) => (x.effort ? [x.effort] : [])),
    }
  }
  const sunday = addDays(monday, 6)
  const days = lastNDays(sunday, 7)
  const status = days.map((x) => ({ ...dayStatus(d, x, now), future: x > now }))
  const trend = weightTrend(d.body.entries)
  const at = (date: string) => [...trend].reverse().find((p) => p.date <= date)
  const w1 = at(sunday), w0 = at(addDays(monday, -1))

  const nextMon = addDays(monday, 7), nextSun = addDays(monday, 13)
  const swimWeek = d.swim.program.weeks.find((w) => nextMon >= w.start && nextMon <= w.end)
  const longDay = lastNDays(nextSun, 7).find((x) => /^long/i.test(planFor(d, x).run ?? ''))
  const longWeek = longDay ? d.run.weeks.find((w) => longDay >= w.start && longDay < addDays(w.start, 7)) : undefined
  const ahead = [
    swimWeek && { title: `Swim ${swimWeek.km} km`, text: swimWeek.focus },
    longWeek && { title: `Long run of ${longWeek.long} km`, text: fmtDate(longDay!, { weekday: 'long' }) },
    ...Object.entries(d.targets.overrides ?? {}).filter(([x, o]) => x >= nextMon && x <= nextSun && o.note)
      .map(([x, o]) => ({ title: o.note!, text: `${fmtDate(x, { weekday: 'long' })}, ${fmtInt(o.kcal)} kcal` })),
  ].filter((x) => !!x)

  return {
    monday, sunday, current: now >= monday && now <= sunday, status,
    active: status.filter((s) => s.n > 0).length, missed: status.filter((s) => s.missed).length,
    now: week(monday), before: week(addDays(monday, -7)),
    food: foodStats(d, days.filter((x) => x < now)),
    weight: w1 && w0 && w1.date !== w0.date ? { to: w1.trend, diff: round(w1.trend - w0.trend, 1) } : null,
    bests: bests(d).filter((b) => b.date >= monday && b.date <= sunday),
    ahead, daysLeft: Math.max(0, daysBetween(now, sunday)),
  }
}
