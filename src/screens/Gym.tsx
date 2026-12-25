import { useMemo, useState } from 'react'
import type { AppData } from '../lib/types'
import {
  MUSCLES, MUSCLE_LABEL, addDays, dayName, exercisesFor, fmtDate, isTimed, liftHistory, muscleVolume, nextSession, repHistory, round, setCount, splitTarget, today,
} from '../lib/calc'
import { gymInsight } from '../lib/insights'
import Anatomy from '../components/Anatomy'
import { EffortTag } from '../components/Effort'
import { Hero, Note, Quiet, Rope, Row, Section, Segmented, Spark } from '../components/ui'
import { Actions } from './Log'
import type { SheetId } from '../App'

type View = 'next' | 'muscles' | 'lifts' | 'log'

export default function Gym({ d, openSheet }: { d: AppData; openSheet: (s: SheetId) => void }) {
  const now = today()
  const [view, setView] = useState<View>('next')
  const next = nextSession(d, now)
  return (
    <>
      <Hero photo="bar" eyebrow={next ? dayName(next.date, now) : undefined} title={next?.name ?? 'No session planned'}>
        {next && [next.targets.length ? `${next.targets.length} exercises.` : '', next.aside ? `${next.aside.charAt(0).toUpperCase()}${next.aside.slice(1)}.` : ''].join(' ').trim()}
      </Hero>
      <div className="px-6 pt-1">
        <div className="mb-4"><Actions d={d} kind="gym" openSheet={openSheet} /></div>
        <Segmented label="Gym views" value={view} onChange={setView}
          options={[{ id: 'next', label: 'Next' }, { id: 'muscles', label: 'Muscles' }, { id: 'lifts', label: 'Lifts' }, { id: 'log', label: 'Log' }]} />
        <div className="mt-5">
          {view === 'next' && <Next d={d} next={next} now={now} />}
          {view === 'muscles' && <Muscles d={d} now={now} />}
          {view === 'lifts' && <Lifts d={d} />}
          {view === 'log' && <Log d={d} />}
        </div>
      </div>
    </>
  )
}

function Next({ d, next, now }: { d: AppData; next: ReturnType<typeof nextSession>; now: string }) {
  return (
    <>
      <Section>
        {next?.targets.length ? next.targets.map((t) => {
          const { load, rest } = splitTarget(t.next)
          const last = splitTarget(t.last)
          return (
            <div key={t.exercise} className="py-2.5">
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="font-semibold">{t.exercise}</h3>
                {load && <span className="shrink-0 text-lg font-bold tabular-nums">{load}</span>}
              </div>
              {rest && <p className="text-[15px] text-foam">{rest.replace(/^× ([\d–]+)/, '$1 reps')}</p>}
              <p className="text-sm text-tile">Last: {last.load ? `${last.load}${/^[×(]/.test(last.rest) ? ' ' : ', '}${last.rest}` : last.rest}</p>
            </div>
          )
        }) : <Quiet>{next ? `No targets written for ${next.name} yet. Ask your Gym project for them.` : 'Nothing in the schedule for the next week.'}</Quiet>}
      </Section>
      <Note of={gymInsight(d, now)} />
    </>
  )
}

function Muscles({ d, now }: { d: AppData; now: string }) {
  const [range, setRange] = useState<'7' | '28'>('7')
  const [muscle, setMuscle] = useState<string | null>(null)
  const days = Number(range)
  const sessions = useMemo(() => d.gym.sessions.filter((s) => s.date > addDays(now, -days) && s.date <= now), [d, now, days])
  // always per week, so both ranges read on the same scale: 10 sets a week fills the rope
  const vol = useMemo(() => Object.fromEntries(Object.entries(muscleVolume(d, sessions)).map(([m, v]) => [m, round(v / (days / 7), 1)])), [d, sessions, days])
  const heat = Object.fromEntries(Object.entries(vol).map(([m, v]) => [m, Math.min(1, v / 10)]))
  const ranked = MUSCLES.map((m) => ({ m, v: vol[m] ?? 0 })).sort((a, b) => b.v - a.v)
  const rest = ranked.filter((r) => !r.v).map((r) => MUSCLE_LABEL[r.m].toLowerCase())
  const list = muscle ? exercisesFor(d, sessions, muscle) : []
  return (
    <>
      <Segmented label="Period" value={range} onChange={setRange} options={[{ id: '7', label: 'Last 7 days' }, { id: '28', label: 'Last 4 weeks' }]} />
      <div className="mt-4"><Anatomy heat={heat} selected={muscle} onPick={(m) => setMuscle(muscle === m ? null : m)} /></div>
      <div className="min-h-20 pt-2" aria-live="polite">
        {muscle ? (
          <>
            <h2 className="h2">{MUSCLE_LABEL[muscle]}: {vol[muscle] ?? 0} sets{days > 7 ? ' a week' : ''}</h2>
            {list.length ? list.slice().reverse().map((x, i) => (
              <div key={i} className="flex justify-between gap-4 py-1 text-[15px]">
                <span className="text-foam">{x.name}{!x.primary && ' (helps)'}</span><span className="shrink-0 text-tile">{x.sets} sets, {fmtDate(x.date)}</span>
              </div>
            )) : <Quiet>Not trained in this period.</Quiet>}
          </>
        ) : <Quiet>Brighter means more sets. Tap a muscle to see what trained it.</Quiet>}
      </div>
      <Section title="Sets a week" aside="One float is one set">
        {ranked.filter((r) => r.v > 0).map((r) => (
          <button key={r.m} onClick={() => { setMuscle(r.m); window.scrollTo({ top: 240, behavior: 'smooth' }) }} className="flex min-h-11 w-full items-center gap-3 text-left">
            <span className="w-24 shrink-0 text-[15px]">{MUSCLE_LABEL[r.m]}</span>
            <span className="flex-1"><Rope n={10} end={0} value={r.v} max={10} label={`${r.v} sets`} /></span>
            <span className="w-9 shrink-0 text-right font-bold tabular-nums">{r.v}</span>
          </button>
        ))}
        {rest.length > 0 && <p className="mt-2 text-[15px] text-tile">{rest.length === MUSCLES.length ? 'No sessions logged in this period.' : `Not trained: ${rest.join(', ')}.`}</p>}
      </Section>
    </>
  )
}

function Lifts({ d }: { d: AppData }) {
  const all = Object.entries(liftHistory(d)).sort((a, b) => b[1][b[1].length - 1].date.localeCompare(a[1][a[1].length - 1].date))
  const once = [
    ...all.filter(([, p]) => p.length === 1).map(([n, p]) => ({ n, date: p[0].date, txt: `${p[0].kg} kg × ${p[0].reps}` })),
    ...Object.entries(repHistory(d)).map(([n, p]) => ({ n, date: p[p.length - 1].date, txt: `${p[p.length - 1].reps} ${isTimed(n) ? 's' : 'reps'}` })),
  ].sort((a, b) => b.date.localeCompare(a.date))
  const trends = all.filter(([, p]) => p.length > 1)
  return (
    <>
      <Section title="Progress">
        <Quiet>Best set each session. The change is in estimated one-rep max, so reps count too.</Quiet>
        <div className="mt-2">
          {trends.map(([name, p]) => {
            const last = p[p.length - 1]
            const diff = round(last.e1rm - p[0].e1rm, 1)
            return (
              <Row key={name} title={name} sub={diff === 0 ? 'No change yet' : `${diff > 0 ? 'Up' : 'Down'} ${Math.abs(diff)} kg in ${p.length} sessions`}
                right={<span className="flex items-center gap-3"><Spark values={p.map((x) => x.e1rm)} /><span className="w-[92px] text-right font-bold tabular-nums">{last.kg} kg × {last.reps}</span></span>} />
            )
          })}
          {!trends.length && <Quiet>A lift shows up here once it has been logged twice.</Quiet>}
        </div>
      </Section>
      {once.length > 0 && (
        <Section title="Latest">
          {once.map((s) => <Row key={s.n} title={s.n} right={<><span className="font-bold tabular-nums">{s.txt}</span><span className="block text-sm text-tile">{fmtDate(s.date)}</span></>} />)}
        </Section>
      )}
    </>
  )
}

function Log({ d }: { d: AppData }) {
  const list = [...d.gym.sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 16)
  if (!list.length) return <Quiet>No sessions logged yet.</Quiet>
  return (
    <>
      {list.map((s) => (
        <Row key={s.date + s.name} title={s.name} sub={fmtDate(s.date, { weekday: 'long', day: 'numeric', month: 'long' })}
          right={<span className="text-[15px] text-foam">{s.exercises.reduce((n, e) => n + setCount(e), 0)} sets</span>}>
          {s.effort && <p className="mb-2"><EffortTag v={s.effort} /></p>}
          {s.note && <p className="mb-2 text-tile">{s.note}</p>}
          {s.exercises.map((e) => (
            <div key={e.name} className="flex justify-between gap-4 py-1">
              <span>{e.name}</span><span className="text-right text-tile">{fmtSets(e.sets, isTimed(e.name))}</span>
            </div>
          ))}
        </Row>
      ))}
    </>
  )
}

function fmtSets(sets: AppData['gym']['sessions'][0]['exercises'][0]['sets'], timed: boolean) {
  if (!sets.length) return 'Done'
  return sets.map((s) => `${s.x ? `${s.x} × ` : ''}${s.kg != null ? `${s.kg} kg × ` : ''}${s.reps}${s.repsMax ? `–${s.repsMax}` : ''}${timed ? ' s' : ''}`).join(', ')
}
