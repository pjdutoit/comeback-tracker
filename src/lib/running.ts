import type { AppData, RunLog } from './types'
import type { StravaRun } from './strava'
import { addDays, daysBetween, round } from './calc'

/** Joins Strava runs with the logged ones. A Strava run nobody logged yet still counts. */
export function mergeStrava(d: AppData, strava: StravaRun[]): AppData {
  if (!strava.length) return d
  const free = [...strava]
  const runs: RunLog[] = d.run.runs.map((r) => {
    const i = free.findIndex((s) => s.date === r.date && Math.abs(s.km - r.km) <= 0.2)
    return i < 0 ? r : { ...r, strava: free.splice(i, 1)[0] }
  })
  const start = d.run.runs.map((r) => r.date).sort()[0] ?? ''
  for (const s of free) if (s.date >= start) runs.push({ date: s.date, km: s.km, timeSec: s.moving, strava: s, unsaved: true })
  return { ...d, run: { ...d.run, runs: runs.sort((a, b) => a.date.localeCompare(b.date)) } }
}

export const DISTANCES: { m: number; name: string }[] = [
  { m: 400, name: '400 m' }, { m: 1000, name: '1 km' }, { m: 1609, name: '1 mile' }, { m: 2000, name: '2 km' }, { m: 3000, name: '3 km' },
  { m: 5000, name: '5 km' }, { m: 10000, name: '10 km' }, { m: 15000, name: '15 km' }, { m: 21097, name: 'Half marathon' },
]

/** Top times per distance, fastest first. */
export function bestEfforts(runs: RunLog[]) {
  return DISTANCES.flatMap(({ m, name }) => {
    const all = runs.flatMap((r) => (r.strava?.efforts?.[m] ? [{ date: r.date, sec: r.strava.efforts[m] }] : [])).sort((a, b) => a.sec - b.sec)
    return all.length ? [{ m, name, top: all.slice(0, 3) }] : []
  })
}

/**
 * Race prediction in the spirit of Strava's: take the strongest recent efforts and stretch them to the
 * race distance with Riegel's formula, T2 = T1 * (D2 / D1) ^ k.
 * Riegel's k is 1.06 for trained runners. Someone whose longest run is far short of the race slows down
 * more, so k grows with that gap and shrinks back as the long run gets longer.
 */
export function predict(runs: RunLog[], metres: number, asOf: string) {
  const recent = runs.filter((r) => r.date <= asOf && daysBetween(r.date, asOf) <= 84)
  if (!recent.length) return null
  const longest = Math.max(...recent.map((r) => r.km)) * 1000
  const k = 1.06 + 0.12 * (1 - Math.min(1, longest / metres))
  let best: { sec: number; date: string; from: number } | null = null
  for (const r of recent) {
    const list = Object.entries(r.strava?.efforts ?? {}).map(([m, sec]) => [Number(m), sec])
    // the whole run counts too, unless it had long stops
    if (!r.strava) list.push([r.km * 1000, r.timeSec])
    else if (r.strava.elapsed <= r.strava.moving * 1.1) list.push([r.km * 1000, r.strava.elapsed])
    for (const [m, sec] of list) {
      if (m < 1500) continue // very short efforts say little about 5 km
      const stale = 1 + 0.005 * (daysBetween(r.date, asOf) / 7) // fitness fades: half a percent a week
      const t = sec * (metres / m) ** k * stale
      if (!best || t < best.sec) best = { sec: t, date: r.date, from: m }
    }
  }
  return best && { ...best, sec: Math.round(best.sec), rough: longest < metres * 0.8 }
}

/** How the prediction moved: one point per run. */
export function predictionHistory(runs: RunLog[], metres: number) {
  return [...new Set(runs.map((r) => r.date))].flatMap((date) => {
    const p = predict(runs, metres, date)
    return p ? [{ date, sec: p.sec }] : []
  })
}

/** Weeks run Sunday to Saturday, like the running plan. Oldest first, at most 12, none from before the first run. */
export function weeklyRuns(runs: RunLog[], now: string) {
  const sunday = addDays(now, -new Date(now + 'T12:00:00Z').getUTCDay())
  const first = runs[0]?.date ?? now
  return Array.from({ length: 12 }, (_, i) => addDays(sunday, (i - 11) * 7)).filter((s) => addDays(s, 6) >= first).map((start) => {
    const list = runs.filter((r) => r.date >= start && r.date <= addDays(start, 6))
    return {
      start, runs: list.length, km: round(list.reduce((n, r) => n + r.km, 0), 1),
      sec: list.reduce((n, r) => n + r.timeSec, 0), climb: Math.round(list.reduce((n, r) => n + (r.strava?.climb ?? 0), 0)),
    }
  })
}
