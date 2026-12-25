import type { AppData, DayPlan, FoodDay, GymSession, NextTarget, SwimEvent, Targets } from './types'

// ---------- dates (all in South African time) ----------

const TZ = 'Africa/Johannesburg'
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
}

export function addDays(date: string, n: number): string {
  const d = new Date(date + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000)
}

export function weekday(date: string): string {
  return WEEKDAYS[new Date(date + 'T12:00:00Z').getUTCDay()]
}

export function fmtDate(date: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  // en-ZA writes "Mon, 07 Dec"; plain "Mon 7 Dec" reads better
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-ZA', { ...opts, timeZone: 'UTC' }).replace(',', '').replace(/\b0(\d)\b/, '$1')
}

export function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = Math.round(sec - m * 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function fmtSwim(sec: number): string {
  return sec >= 60 ? `${Math.floor(sec / 60)}:${(sec % 60).toFixed(2).padStart(5, '0')}` : sec.toFixed(2)
}

export function lastNDays(end: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(end, i - n + 1))
}

/** Monday of the week a date falls in. */
export function mondayOf(date: string): string {
  return addDays(date, -((new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7))
}

/** "Today", "Tomorrow", "Yesterday", or the full date. */
export function dayName(date: string, now: string): string {
  const n = daysBetween(now, date)
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' })
}

/** "52 min" or "1 h 05" */
export function fmtDur(sec: number): string {
  const m = Math.round(sec / 60)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`
}

/** Whole number with a thin gap for thousands. */
export const fmtInt = (n: number) => Math.round(n).toLocaleString('en-ZA')

// ---------- nutrition ----------

export type DayTarget = { kcal: number; protein: number; fat: number; carbs: number; hard: boolean; note?: string }

export function targetFor(t: Targets, date: string): DayTarget | null {
  const hard = t.hardDays.includes(weekday(date))
  let kcal: number | undefined
  let note: string | undefined
  const ov = t.overrides?.[date]
  if (ov) {
    kcal = ov.kcal
    note = ov.note
  } else {
    const rule = t.rules.find((r) => date >= r.from && date <= r.to)
      // past the last rule: keep using the most recent one
      ?? [...t.rules].sort((a, b) => a.to.localeCompare(b.to)).filter((r) => r.to < date).pop()
    if (rule) kcal = hard ? rule.hard : rule.other
  }
  if (!kcal) return null
  const carbs = Math.max(0, Math.round((kcal - t.protein * 4 - t.fat * 9) / 4))
  return { kcal, protein: t.protein, fat: t.fat, carbs, hard, note }
}

export type Totals = { kcal: number; protein: number; carbs: number; fat: number }

export function totals(day?: FoodDay): Totals {
  const z = { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  for (const m of day?.meals ?? []) {
    z.kcal += m.kcal || 0
    z.protein += m.protein || 0
    z.carbs += m.carbs || 0
    z.fat += m.fat || 0
  }
  return z
}

// ---------- schedule ----------

export function planFor(d: AppData, date: string): DayPlan {
  return d.schedule.overrides?.[date] ?? d.schedule.days[weekday(date)] ?? { swim: null, gym: null, run: null }
}

export type Activity = { swim: boolean; gym: boolean; run: boolean }

export function activityOn(d: AppData, date: string): Activity {
  return {
    swim: d.swim.swims.some((s) => s.date === date) || d.swim.tests.some((t) => t.date === date),
    gym: d.gym.sessions.some((s) => s.date === date),
    run: d.run.runs.some((r) => r.date === date),
  }
}

/** True when the plan text is an actual session, not "Off", "Rest" or "Optional". */
export const isReal = (s: string | null | undefined): s is string => !!s && !/^(off|optional|rest)/i.test(s)

/** Plan text without bracketed asides and optional extras: "Upper B (moved from Fri)" -> "Upper B". */
export const cleanName = (s: string) => s.replace(/\s*\(.*?\)/g, '').replace(/\s*\+\s*optional.*$/i, '').trim()

/** First day anything was logged. Earlier days are not "missed". */
export function firstDay(d: AppData): string {
  return [d.body.start.date, ...d.gym.sessions.map((s) => s.date), ...d.run.runs.map((r) => r.date), ...d.swim.swims.map((s) => s.date)].sort()[0]
}

export function dayStatus(d: AppData, date: string, now: string) {
  const a = activityOn(d, date)
  const p = planFor(d, date)
  const n = +a.swim + +a.gym + +a.run
  const before = date < firstDay(d)
  const missed = !before && date < now && n === 0 && (isReal(p.swim) || isReal(p.gym) || isReal(p.run))
  return { date, n, a, before, missed }
}

export type Session = { kind: 'swim' | 'gym' | 'run'; name: string; done: boolean; detail: string }

/** The day's sessions in order: what was planned plus anything extra that was logged. */
export function sessionsOn(d: AppData, date: string): Session[] {
  const plan = planFor(d, date)
  const act = activityOn(d, date)
  const out: Session[] = []

  if (act.swim || isReal(plan.swim)) {
    const swims = d.swim.swims.filter((s) => s.date === date)
    const tests = d.swim.tests.filter((t) => t.date === date)
    const km = round(swims.reduce((n, s) => n + s.km, 0), 1)
    const stats = [km ? `${km} km` : '', ...tests.map((t) => `${t.event} ${fmtSwim(t.sec)}`)].filter(Boolean).join(', ')
    out.push({ kind: 'swim', name: tests.length || /^test/i.test(plan.swim ?? '') ? 'Swim test' : 'Swim', done: act.swim, detail: act.swim ? stats : plan.swim! })
  }
  if (act.gym || isReal(plan.gym)) {
    const logged = d.gym.sessions.filter((s) => s.date === date)
    const ex = logged.flatMap((s) => s.exercises)
    out.push({
      kind: 'gym', name: logged.length ? logged.map((s) => s.name).join(' + ') : cleanName(plan.gym!), done: act.gym,
      detail: act.gym ? `${ex.length} exercises, ${ex.reduce((n, e) => n + setCount(e), 0)} sets` : plan.gym!,
    })
  }
  if (act.run || isReal(plan.run)) {
    const runs = d.run.runs.filter((r) => r.date === date)
    const km = round(runs.reduce((n, r) => n + r.km, 0), 2)
    const sec = runs.reduce((n, r) => n + r.timeSec, 0)
    const text = plan.run ?? ''
    out.push({
      kind: 'run', name: runs.some((r) => r.long) || /^long/i.test(text) ? 'Long run' : /^easy/i.test(text) ? 'Easy run' : 'Run', done: act.run,
      detail: act.run ? `${km} km at ${fmtTime(sec / km)} per km` : text,
    })
  }
  return out
}

/** One-line story for the top of the Today screen. */
export function dayTitle(sessions: Session[], date: string, now: string): string {
  // no-break spaces keep "Upper A" on one line
  const names = (list: Session[]) =>
    list.map((s, i) => (i && s.kind !== 'gym' ? s.name.toLowerCase() : s.name).replace(/ (?=\S+$)/, '\u00a0')).join(', ').replace(/, ([^,]*)$/, ' and $1')
  const done = sessions.filter((s) => s.done)
  const todo = sessions.filter((s) => !s.done)
  if (!sessions.length) return 'Rest day'
  if (date < now) return done.length ? `${names(done)} done` : 'Nothing logged'
  if (!todo.length) return `${names(done)} done`
  if (done.length) return `${names(done)} done, ${todo[0].kind === 'gym' ? todo[0].name : todo[0].name.toLowerCase()} next`
  return names(todo)
}

// ---------- gym ----------

/** Held exercises are logged with seconds in `reps`. */
export const isTimed = (name: string) => /plank|hold/i.test(name)

export const MUSCLES = [
  'chest', 'front_delts', 'side_delts', 'rear_delts', 'biceps', 'triceps', 'forearms', 'traps',
  'lats', 'upper_back', 'lower_back', 'abs', 'obliques', 'glutes', 'quads', 'hamstrings', 'adductors', 'calves',
] as const

export const MUSCLE_LABEL: Record<string, string> = {
  chest: 'Chest', front_delts: 'Front delts', side_delts: 'Side delts', rear_delts: 'Rear delts',
  biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', traps: 'Traps', lats: 'Lats',
  upper_back: 'Upper back', lower_back: 'Lower back', abs: 'Abs', obliques: 'Obliques', glutes: 'Glutes',
  quads: 'Quads', hamstrings: 'Hamstrings', adductors: 'Adductors', calves: 'Calves',
}

export function setCount(ex: { sets: { x?: number }[] }): number {
  // an exercise logged without set details still counts as one working set
  return Math.max(1, ex.sets.reduce((n, s) => n + (s.x ?? 1), 0))
}

/** Weighted sets per muscle (primary = 1, secondary = 0.5) over the given sessions. */
export function muscleVolume(d: AppData, sessions: GymSession[]): Record<string, number> {
  const vol: Record<string, number> = {}
  for (const s of sessions) {
    for (const ex of s.exercises) {
      const cat = d.gym.catalog[ex.name]
      if (!cat) continue
      const n = setCount(ex)
      cat.primary.forEach((m) => (vol[m] = (vol[m] ?? 0) + n))
      cat.secondary.forEach((m) => (vol[m] = (vol[m] ?? 0) + n * 0.5))
    }
  }
  return vol
}

/** Exercises that hit a muscle in the given sessions. */
export function exercisesFor(d: AppData, sessions: GymSession[], muscle: string) {
  const out: { date: string; session: string; name: string; sets: number; primary: boolean }[] = []
  for (const s of sessions)
    for (const ex of s.exercises) {
      const cat = d.gym.catalog[ex.name]
      if (!cat) continue
      const primary = cat.primary.includes(muscle)
      if (primary || cat.secondary.includes(muscle))
        out.push({ date: s.date, session: s.name, name: ex.name, sets: setCount(ex), primary })
    }
  return out
}

export const e1rm = (kg: number, reps: number) => kg * (1 + reps / 30)

export type LiftPoint = { date: string; kg: number; reps: number; e1rm: number }

/** Best set (by estimated 1RM) per session, per weighted exercise. */
export function liftHistory(d: AppData): Record<string, LiftPoint[]> {
  const out: Record<string, LiftPoint[]> = {}
  for (const s of [...d.gym.sessions].sort((a, b) => a.date.localeCompare(b.date)))
    for (const ex of s.exercises) {
      let best: LiftPoint | null = null
      for (const set of ex.sets) {
        if (set.kg == null) continue
        const p = { date: s.date, kg: set.kg, reps: set.reps, e1rm: e1rm(set.kg, set.reps) }
        if (!best || p.e1rm > best.e1rm) best = p
      }
      if (best) (out[ex.name] ??= []).push(best)
    }
  return out
}

/** Bodyweight-rep history (e.g. pull-ups): best reps per session. */
export function repHistory(d: AppData): Record<string, { date: string; reps: number }[]> {
  const out: Record<string, { date: string; reps: number }[]> = {}
  for (const s of [...d.gym.sessions].sort((a, b) => a.date.localeCompare(b.date)))
    for (const ex of s.exercises) {
      if (!ex.sets.length || ex.sets.some((x) => x.kg != null)) continue
      const reps = Math.max(...ex.sets.map((x) => x.reps))
      ;(out[ex.name] ??= []).push({ date: s.date, reps })
    }
  return out
}

/** The next planned gym session that isn't done yet, with its written targets. */
export function nextSession(d: AppData, now: string): { date: string; name: string; aside: string | null; targets: NextTarget[] } | null {
  for (let i = 0; i < 8; i++) {
    const date = addDays(now, i)
    const p = planFor(d, date)
    if (!isReal(p.gym) || (i === 0 && activityOn(d, date).gym)) continue
    const text = p.gym
    const key = Object.keys(d.gym.nextTargets).find((k) => k !== 'updated' && text.toLowerCase().includes(k.toLowerCase()))
    return {
      date, name: cleanName(text), aside: text.match(/\((.*?)\)/)?.[1] ?? null,
      targets: key ? (d.gym.nextTargets[key] as NextTarget[]) : [],
    }
  }
  return null
}

/** Splits "75-80 kg, aim 8-10, only if..." into the load and the rest, for a scannable layout. */
export function splitTarget(next: string): { load: string | null; rest: string } {
  const tidy = (s: string) => s.replace(/(\d)-(\d)/g, '$1\u2013$2').replace(/(\d)\s?x\s?(\d)/g, '$1 \u00d7 $2').replace(/(^|\s)x\s?(\d)/g, '$1\u00d7 $2').replace(/\s*->\s*/g, ', then ')
  const m = next.match(/^([\d.]+(?:-[\d.]+)?) kg\b( a side)?[\s,]*(.*)$/s)
  if (!m) return { load: null, rest: tidy(next) }
  const rest = tidy(m[3]).trim()
  return { load: `${tidy(m[1])} kg${m[2] ?? ''}`, rest: rest.charAt(0).toUpperCase() + rest.slice(1) }
}

// ---------- swim ----------

/**
 * Race-equivalent time for a test. Some tests are timed without the reaction; the note then carries
 * an estimate such as "~26.4 with reaction added". Targets are race times, so compare against this.
 */
export function raceTime(t: { sec: number; note?: string }): { sec: number; adjusted: boolean } {
  const m = t.note?.match(/(\d+(?:\.\d+)?)\s+with reaction/i)
  return m ? { sec: Number(m[1]), adjusted: true } : { sec: t.sec, adjusted: false }
}

export function eventState(d: AppData, event: SwimEvent) {
  const tests = d.swim.tests.filter((t) => t.event === event.event).sort((a, b) => a.date.localeCompare(b.date))
  const best = tests.length ? tests.reduce((a, b) => (b.sec < a.sec ? b : a)) : null
  const race = best ? raceTime(best) : null
  return { tests, best, race, gap: race ? round(race.sec - event.target[1], 2) : null }
}

// ---------- body ----------

/** Exponentially smoothed weight trend over comparable weigh-ins. */
export function weightTrend(entries: { date: string; weightKg: number; comparable?: boolean }[]) {
  const pts = entries.filter((e) => e.comparable !== false).sort((a, b) => a.date.localeCompare(b.date))
  let t: number | null = null
  return pts.map((p) => {
    t = t == null ? p.weightKg : t + 0.3 * (p.weightKg - t)
    return { date: p.date, weightKg: p.weightKg, trend: Math.round(t * 10) / 10 }
  })
}

// ---------- misc ----------

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
export const round = (v: number, dp = 0) => Math.round(v * 10 ** dp) / 10 ** dp
