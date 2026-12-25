import type { StravaRun } from './strava'

// Shapes of the JSON files in the comeback repo's data/ folder (see data/README.md there).

export type Meal = {
  time?: string
  name: string
  items?: string
  kcal: number
  protein: number
  carbs: number
  fat: number
  estimate?: boolean
}

export type FoodDay = {
  date: string
  meals: Meal[]
  note?: string
}

export type Targets = {
  updated?: string
  hardDays: string[]
  rules: { from: string; to: string; hard: number; other: number }[]
  protein: number
  fat: number
  overrides: Record<string, { kcal: number; note?: string }>
}

export type DayPlan = { swim: string | null; gym: string | null; run: string | null; note?: string }

export type Schedule = {
  days: Record<string, DayPlan>
  overrides: Record<string, DayPlan>
}

export type WeighIn = { date: string; weightKg: number; bodyFat?: number; note?: string; comparable?: boolean }

export type Body = {
  start: { date: string; weightKg: number; bodyFat: number }
  goal: { bodyFat: number }
  heightCm: number | null
  entries: WeighIn[]
}

export type GymSet = { kg: number | null; reps: number; repsMax?: number; x?: number }
export type GymExercise = { name: string; sets: GymSet[]; note?: string }
/** `effort` is 1 (effortless) to 10 (max). `id` is set on entries logged in the app. */
export type GymSession = { date: string; name: string; note?: string; effort?: number; id?: string; exercises: GymExercise[] }
export type NextTarget = { exercise: string; last: string; next: string }

export type Gym = {
  catalog: Record<string, { primary: string[]; secondary: string[] }>
  sessions: GymSession[]
  nextTargets: { updated?: string } & Record<string, NextTarget[] | string | undefined>
}

export type SwimEvent = {
  event: string
  pbLcm: number
  pbScm: number
  target: [number, number]
  stretch: number
  bands: Record<string, number>
}

export type Swim = {
  program: {
    start: string
    timeTrial: string
    weeks: { wk: number; start: string; end: string; km: number; block: string; focus: string }[]
  }
  events: SwimEvent[]
  tests: { date: string; event: string; sec: number; dive?: boolean; note?: string }[]
  css: { date: string; secPer100: number; estimate?: boolean }[]
  swims: { date: string; km: number; session: string; note?: string; estimate?: boolean; effort?: number; id?: string }[]
}

export type RunLog = {
  date: string; km: number; timeSec: number; feel?: string; long?: boolean; estimate?: boolean; effort?: number; id?: string
  /** added on the phone, never saved */
  strava?: StravaRun
  unsaved?: boolean
}

export type Run = {
  goal: { date: string; km: number; label: string }
  milestones: { date: string; km: number; label: string }[]
  easyPace: [number, number]
  weeks: { wk: number; start: string; long: number; total?: number }[]
  status: { flag: string; since: string; note?: string } | null
  runs: RunLog[]
}

export type AppData = {
  targets: Targets
  schedule: Schedule
  body: Body
  gym: Gym
  swim: Swim
  run: Run
  food: Record<string, FoodDay>
  /** swimming/plan.md as text */
  swimPlan?: string
  syncedAt: string
}
