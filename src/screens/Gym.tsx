import { useMemo, useState } from 'react'
import type { AppData, NextTarget } from '../lib/types'
import {
  MUSCLE_LABEL, MUSCLES, addDays, activityOn, exercisesFor, fmtDate, isTimed, liftHistory, muscleVolume, planFor, repHistory, round, setCount, today,
} from '../lib/calc'
import Anatomy from '../components/Anatomy'
import { Bar, Card, Empty, Pill, Stat } from '../components/ui'

const LIFT = '#ff5a36'

export default function Gym({ d }: { d: AppData }) {
  const now = today()
  const [range, setRange] = useState<7 | 28>(7)
  const [muscle, setMuscle] = useState<string | null>(null)

  const sessions = useMemo(
    () => d.gym.sessions.filter((s) => s.date > addDays(now, -range) && s.date <= now),
    [d, now, range],
  )
  const vol = useMemo(() => muscleVolume(d, sessions), [d, sessions])
  // ~10 hard sets a week per muscle = full glow
  const full = range === 7 ? 10 : 36
  const heat = Object.fromEntries(Object.entries(vol).map(([m, v]) => [m, Math.min(1, v / full)]))
  const totalSets = sessions.reduce((n, s) => n + s.exercises.reduce((k, e) => k + setCount(e), 0), 0)
  const ranked = MUSCLES.map((m) => ({ m, v: vol[m] ?? 0 })).sort((a, b) => b.v - a.v)
  const missed = ranked.filter((r) => r.v === 0).map((r) => MUSCLE_LABEL[r.m])

  const next = nextSession(d, now)
  const lifts = liftHistory(d)
  const reps = repHistory(d)
  const byRecent = (a: [string, { date: string }[]], b: [string, { date: string }[]]) =>
    b[1][b[1].length - 1].date.localeCompare(a[1][a[1].length - 1].date)
  const liftCards = Object.entries(lifts).filter(([, p]) => p.length > 1).sort(byRecent)
  const singles = [
    ...Object.entries(lifts).filter(([, p]) => p.length === 1).map(([n, p]) => ({ n, date: p[0].date, txt: `${p[0].kg} kg × ${p[0].reps}` })),
    ...Object.entries(reps).map(([n, p]) => ({ n, date: p[p.length - 1].date, txt: `${p[p.length - 1].reps} ${isTimed(n) ? 's' : 'reps'}` })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  return (
    <div className="space-y-3 px-4">
      <Card className="glow-lift">
        <div className="mb-2 flex items-center justify-between">
          <div className="label">Muscles trained</div>
          <div className="flex rounded-full bg-panel-2 p-0.5 text-[11px] font-bold">
            {([7, 28] as const).map((r) => (
              <button key={r} onClick={() => setRange(r)} className={`rounded-full px-3 py-1 ${range === r ? 'bg-lift text-ink' : 'text-mute'}`}>
                {r === 7 ? '7 days' : '4 weeks'}
              </button>
            ))}
          </div>
        </div>
        <Anatomy heat={heat} color={LIFT} selected={muscle} onPick={(m) => setMuscle(muscle === m ? null : m)} />
        <div className="mt-1 flex items-center justify-center gap-2 text-[10px] text-mute">
          <span>less</span>
          <div className="h-1.5 w-28 rounded-full" style={{ background: `linear-gradient(90deg, #1f232d, ${LIFT}55, ${LIFT})` }} />
          <span>more</span>
          <span className="ml-2">· tap a muscle</span>
        </div>

        {muscle && <MuscleDetail d={d} sessions={sessions} muscle={muscle} vol={vol[muscle] ?? 0} />}

        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4">
          <Stat label="Sessions" value={sessions.length} color={LIFT} />
          <Stat label="Sets" value={totalSets} />
          <Stat label="Muscles" value={ranked.filter((r) => r.v > 0).length} unit={`/${MUSCLES.length}`} />
        </div>
      </Card>

      <Card delay={60}>
        <div className="label mb-3">Sets per muscle · {range === 7 ? 'last 7 days' : 'last 4 weeks'}</div>
        <div className="space-y-2">
          {ranked.filter((r) => r.v > 0).map((r) => (
            <button key={r.m} onClick={() => setMuscle(r.m)} className="flex w-full items-center gap-3 text-left">
              <span className="w-24 shrink-0 text-xs text-soft">{MUSCLE_LABEL[r.m]}</span>
              <Bar value={r.v} max={full} color={LIFT} height={6} />
              <span className="num w-8 shrink-0 text-right text-sm font-bold">{round(r.v, 1)}</span>
            </button>
          ))}
          {!ranked.some((r) => r.v > 0) && <Empty>No sessions logged in this window.</Empty>}
        </div>
        {missed.length > 0 && missed.length < MUSCLES.length && (
          <div className="mt-3 text-xs text-mute">Not hit: {missed.join(', ')}</div>
        )}
      </Card>

      {next && (
        <Card delay={100}>
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="label">Next session</div>
              <div className="num mt-1 text-2xl font-bold uppercase">{next.name}</div>
            </div>
            <Pill color={LIFT}>{next.date === now ? 'Today' : fmtDate(next.date, { weekday: 'short', day: 'numeric', month: 'short' })}</Pill>
          </div>
          {next.targets.length ? (
            <div className="divide-y divide-line">
              {next.targets.map((t) => (
                <div key={t.exercise} className="py-2.5">
                  <div className="text-sm font-semibold">{t.exercise}</div>
                  <div className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs">
                    <span className="text-mute">Last</span><span className="text-soft">{t.last}</span>
                    <span className="font-bold" style={{ color: LIFT }}>Next</span><span>{t.next}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : <Empty>No targets written for {next.name} yet.</Empty>}
        </Card>
      )}

      <Card delay={140}>
        <div className="label mb-3">Lift progress <span className="normal-case tracking-normal">(best set, est. 1RM)</span></div>
        <div className="grid grid-cols-2 gap-2">
          {liftCards.map(([name, pts]) => {
            const last = pts[pts.length - 1]
            const diff = pts.length > 1 ? last.e1rm - pts[0].e1rm : 0
            return (
              <div key={name} className="rounded-2xl bg-panel-2 p-3">
                <div className="truncate text-xs font-semibold text-soft">{name}</div>
                <div className="num mt-1 text-2xl font-bold">
                  {last.kg}<span className="text-sm text-mute">kg × {last.reps}</span>
                </div>
                <div className="mt-1 h-8"><Spark values={pts.map((p) => p.e1rm)} /></div>
                <div className={`text-[11px] font-bold ${diff >= 0 ? 'text-fuel' : 'text-lift'}`}>
                  {diff >= 0 ? '▲' : '▼'} {Math.abs(round(diff, 1))} kg e1RM ({pts.length})
                </div>
              </div>
            )
          })}
        </div>
        {!liftCards.length && <Empty>Trends appear once a lift has been logged twice.</Empty>}
        {singles.length > 0 && (
          <div className="mt-3">
            <div className="label mb-1">Latest bests</div>
            <div className="divide-y divide-line">
              {singles.map((s) => (
                <div key={s.n} className="flex items-center justify-between py-1.5 text-xs">
                  <span className="text-soft">{s.n}</span>
                  <span><b className="num text-sm">{s.txt}</b> <span className="text-mute">· {fmtDate(s.date)}</span></span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Card delay={180}>
        <div className="label mb-3">Session log</div>
        <div className="space-y-2">
          {[...d.gym.sessions].reverse().slice(0, 8).map((s) => (
            <details key={s.date + s.name} className="group rounded-2xl bg-panel-2 px-3 py-2.5">
              <summary className="flex cursor-pointer list-none items-center justify-between">
                <span className="font-semibold">{s.name}</span>
                <span className="text-xs text-mute">{fmtDate(s.date, { weekday: 'short', day: 'numeric', month: 'short' })} ›</span>
              </summary>
              {s.note && <div className="mt-1 text-xs text-mute">{s.note}</div>}
              <ul className="mt-2 space-y-1 text-xs">
                {s.exercises.map((e) => (
                  <li key={e.name} className="flex justify-between gap-2">
                    <span className="text-soft">{e.name}</span>
                    <span className="text-right text-mute">{fmtSets(e.sets, isTimed(e.name))}</span>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </Card>
    </div>
  )
}

function MuscleDetail({ d, sessions, muscle, vol }: { d: AppData; sessions: AppData['gym']['sessions']; muscle: string; vol: number }) {
  const list = exercisesFor(d, sessions, muscle)
  return (
    <div className="mt-3 rounded-2xl bg-panel-2 p-3">
      <div className="flex items-baseline justify-between">
        <div className="num text-xl font-bold uppercase" style={{ color: LIFT }}>{MUSCLE_LABEL[muscle]}</div>
        <div className="text-xs text-mute">{round(vol, 1)} weighted sets</div>
      </div>
      {list.length ? (
        <ul className="mt-2 space-y-1 text-xs">
          {list.map((x, i) => (
            <li key={i} className="flex justify-between">
              <span className="text-soft">{x.name} {!x.primary && <span className="text-mute">(assist)</span>}</span>
              <span className="text-mute">{x.sets} sets · {fmtDate(x.date)}</span>
            </li>
          ))}
        </ul>
      ) : <div className="mt-1 text-xs text-mute">Not trained in this window.</div>}
    </div>
  )
}

function Spark({ values }: { values: number[] }) {
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${hi === lo ? 14 : 26 - ((v - lo) / (hi - lo)) * 22}`)
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-full w-full">
      <polyline points={pts.join(' ')} fill="none" stroke={LIFT} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  )
}

function fmtSets(sets: AppData['gym']['sessions'][0]['exercises'][0]['sets'], timed = false) {
  if (!sets.length) return 'done'
  return sets
    .map((s) => `${s.x ? `${s.x}×` : ''}${s.kg != null ? `${s.kg}kg×` : ''}${s.reps}${s.repsMax ? `-${s.repsMax}` : ''}${timed ? ' s' : ''}`)
    .join(', ')
}

function nextSession(d: AppData, now: string): { date: string; name: string; targets: NextTarget[] } | null {
  for (let i = 0; i < 8; i++) {
    const date = addDays(now, i)
    const p = planFor(d, date)
    if (!p.gym || p.gym.toLowerCase().startsWith('optional')) continue
    if (i === 0 && activityOn(d, date).gym) continue
    const key = Object.keys(d.gym.nextTargets).find((k) => p.gym!.toLowerCase().includes(k.toLowerCase()))
    const targets = key ? (d.gym.nextTargets[key] as NextTarget[]) : []
    return { date, name: p.gym, targets }
  }
  return null
}
