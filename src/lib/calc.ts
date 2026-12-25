import type { AppData, DayPlan, FoodDay, GymSession, Targets } from './types'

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
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-ZA', { ...opts, timeZone: 'UTC' })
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
