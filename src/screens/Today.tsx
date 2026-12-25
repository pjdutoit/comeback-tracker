import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { AppData } from '../lib/types'
import { addDays, dayName, dayTitle, daysBetween, fmtDate, fmtInt, lastNDays, mondayOf, planFor, sessionsOn, targetFor, today, totals } from '../lib/calc'
import { foodInsight } from '../lib/insights'
import { useDaySwipe } from '../lib/gestures'
import type { PhotoName } from '../lib/photos'
import { BigNumber, Hero, Note, Quiet, Rope, Row, Section } from '../components/ui'
import type { SheetId } from '../App'

const PHOTO: Record<string, PhotoName> = { swim: 'swimmer', gym: 'bar', run: 'road' }

export default function Today({ d, date, setDate, openSheet }: { d: AppData; date: string; setDate: (s: string) => void; openSheet: (s: SheetId) => void }) {
  const now = today()
  const page = useRef<HTMLDivElement>(null)
  // back as far as the food history goes, and a week ahead to see what's coming
  const can = (n: 1 | -1) => { const gap = daysBetween(now, addDays(date, n)); return gap <= 6 && gap >= -59 }
  useDaySwipe(page, (n) => flushSync(() => setDate(addDays(date, n))), can)

  const sessions = sessionsOn(d, date)
  const plan = planFor(d, date)
  const todo = sessions.filter((s) => !s.done)
  const lead = (date >= now && todo[0]) || sessions[0]
  const only = sessions.length === 1 ? sessions[0] : null
  const sub = only?.done ? `${only.detail}.` : plan.note ? `${plan.note}.` : null

  const tomorrow = sessionsOn(d, addDays(date, 1))
  const tTarget = targetFor(d.targets, addDays(date, 1))
  const day = d.food[date]

  // Sunday shows the week so far, Monday looks back at the one that ended
  const wd = new Date(now + 'T12:00:00Z').getUTCDay()
  const recapWeek = date !== now ? null : wd === 0 ? mondayOf(now) : wd === 1 ? addDays(now, -7) : null

  return (
    <div className="overflow-x-clip">
      <div ref={page}>
        <Hero
          photo={lead ? PHOTO[lead.kind] : 'pool'} title={dayTitle(sessions, date, now)}
          eyebrow={
            <div className="flex items-center justify-between">
              <span>{date === now ? fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' }) : dayName(date, now)}</span>
              <span className="-mr-3 flex">
                <Step to={-1} on={can(-1)} go={() => setDate(addDays(date, -1))} />
                <Step to={1} on={can(1)} go={() => setDate(addDays(date, 1))} />
              </span>
            </div>
          }
        >{sub}</Hero>

        <div className="px-6 pt-1">
          {recapWeek && (
            <button onClick={() => openSheet(`recap:${recapWeek}`)} className="mb-6 flex min-h-14 w-full items-center justify-between rounded-2xl bg-white px-5 text-left font-bold text-deep active:opacity-80">
              {wd === 0 ? 'Your week so far' : "Last week's recap"}<span className="font-medium">Open</span>
            </button>
          )}

          <Food d={d} date={date} now={now} />

          {(sessions.length > 1 || (only && !only.done)) && (
            <Section title={date < now ? 'Training' : 'Sessions'}>
              {sessions.map((s) => <Row key={s.kind} title={s.name} sub={s.detail === s.name ? null : s.detail} right={s.done ? <Tick /> : date < now ? <span className="text-sm text-tile">Not logged</span> : null} />)}
            </Section>
          )}

          {date <= now && (
            <Section title={date === now ? 'Eaten today' : 'Eaten'}>
              {day?.meals.length ? day.meals.map((m, i) => (
                <Row key={i} title={m.name} sub={[m.time, m.items].filter(Boolean).join(', ')}
                  right={<><span className="num block text-[22px]">{fmtInt(m.kcal)}</span><span className="text-sm text-tile">{Math.round(m.protein)} g protein</span></>}>
                  {Math.round(m.carbs)} g carbs and {Math.round(m.fat)} g fat.{m.estimate && ' Numbers are estimated.'}
                </Row>
              )) : <Quiet>{date === now ? 'Nothing logged yet. Tell your Gym project what you ate.' : day?.note ?? 'No meals logged this day.'}</Quiet>}
            </Section>
          )}

          {date === now && <Note of={foodInsight(d, now)} />}

          {date === now && (
            <Section title="Tomorrow">
              <Row title={dayTitle(tomorrow, addDays(now, 1), now)}
                sub={[planFor(d, addDays(now, 1)).note, tTarget && `${fmtInt(tTarget.kcal)} kcal`].filter(Boolean).join(', ')}
                right={<button onClick={() => setDate(addDays(now, 1))} className="min-h-11 px-1 font-semibold text-yellow">See plan</button>} />
            </Section>
          )}

          <Week d={d} now={now} date={date} pick={setDate} />
        </div>
      </div>
    </div>
  )
}

function Food({ d, date, now }: { d: AppData; date: string; now: string }) {
  const t = targetFor(d.targets, date)
  const s = totals(d.food[date])
  if (!t) return <Quiet>No food target for this day yet. The Gym project sets it.</Quiet>

  if (date > now)
    return (
      <div>
        <BigNumber value={fmtInt(t.kcal)} size={54}>kcal to eat</BigNumber>
        <Quiet>{t.protein} g protein, {t.carbs} g carbs, {t.fat} g fat.{t.note && ` ${t.note}.`}</Quiet>
      </div>
    )

  const left = t.kcal - s.kcal
  const live = date === now
  const head = live ? (left >= 0 ? [left, 'kcal left'] : [-left, 'kcal over']) : [s.kcal, 'kcal eaten']
  const foot = live
    ? `${fmtInt(s.kcal)} of ${fmtInt(t.kcal)} eaten.`
    : !s.kcal ? `The target was ${fmtInt(t.kcal)}.` : `${fmtInt(Math.abs(left))} ${left >= 0 ? 'under' : 'over'} the ${fmtInt(t.kcal)} target.`
  return (
    <div>
      <BigNumber value={fmtInt(head[0] as number)} size={54}>{head[1]}</BigNumber>
      <Rope value={s.kcal} max={t.kcal} label={`${Math.round((s.kcal / t.kcal) * 100)}% of the calorie target`} />
      <p className="mt-2 text-[15px] text-tile">{foot} {t.note ? `${t.note} target.` : t.hard ? 'Hard day.' : 'Lighter day.'}</p>
      <div className="mt-5 grid grid-cols-3 gap-4">
        <Macro name="Protein" v={s.protein} max={t.protein} live={live} />
        <Macro name="Carbs" v={s.carbs} max={t.carbs} live={live} />
        <Macro name="Fat" v={s.fat} max={t.fat} live={live} />
      </div>
    </div>
  )
}

function Macro({ name, v, max, live }: { name: string; v: number; max: number; live: boolean }) {
  const left = Math.round(max - v)
  return (
    <div>
      <div className="text-xl leading-tight font-bold tabular-nums">{live ? Math.abs(left) : Math.round(v)} g</div>
      <div className="mb-1.5 text-sm text-tile">{name} {live ? (left >= 0 ? 'left' : 'over') : `of ${max}`}</div>
      <Rope thin n={10} value={v} max={max} label={`${name}: ${Math.round(v)} of ${max} g`} />
    </div>
  )
}

/** Tap a day to open it. Column = calories against that day's target. */
function Week({ d, now, date, pick }: { d: AppData; now: string; date: string; pick: (s: string) => void }) {
  return (
    <Section title="Last 7 days" aside="Calories against target">
      <div className="grid grid-cols-7 gap-1">
        {lastNDays(now, 7).map((x) => {
          const t = targetFor(d.targets, x)
          const k = totals(d.food[x]).kcal
          const p = t ? k / t.kcal : 0
          const word = !k ? 'not logged' : x === now ? 'so far' : p > 1.08 ? 'over' : p < 0.85 ? 'under' : 'on target'
          return (
            <button key={x} onClick={() => { pick(x); window.scrollTo({ top: 0, behavior: 'smooth' }) }} aria-current={x === date}
              aria-label={`${fmtDate(x, { weekday: 'long', day: 'numeric', month: 'long' })}, ${word}`} className="flex flex-col items-center pt-1">
              <span className="relative block h-16 w-full overflow-hidden rounded-lg bg-float">
                <span className={`absolute inset-x-0 bottom-0 ${p > 1.08 ? 'bg-red' : 'bg-white'}`} style={{ height: `${Math.min(1, p) * 100}%` }} />
              </span>
              <span className={`mt-1.5 text-[13px] ${x === date ? 'font-bold text-yellow' : 'text-tile'}`}>{fmtDate(x, { weekday: 'short' })}</span>
              <span className="text-[13px] leading-tight text-tile">{word === 'over' ? 'Over' : word === 'under' ? 'Under' : '\u00a0'}</span>
            </button>
          )
        })}
      </div>
    </Section>
  )
}

const Step = ({ to, on, go }: { to: 1 | -1; on: boolean; go: () => void }) => (
  <button onClick={go} disabled={!on} aria-label={to < 0 ? 'Previous day' : 'Next day'} className="grid size-11 place-items-center disabled:opacity-30">
    <svg viewBox="0 0 20 20" className="size-5" aria-hidden><path d={to < 0 ? 'M12.500 4l-6 6 6 6' : 'M7.500 4l6 6-6 6'} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </button>
)

export const Tick = () => (
  <svg viewBox="0 0 24 24" className="size-7" role="img" aria-label="Done"><circle cx="12" cy="12" r="11" fill="#f4f8f6" /><path d="M7 12.500l3.500 3.500L17 9" fill="none" stroke="#06222e" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" /></svg>
)

/** Keeps the Today screen on "today" when the app is reopened after midnight. */
export function useDay() {
  const now = today()
  const [date, setDate] = useState(now)
  useEffect(() => setDate(now), [now])
  return [date, setDate] as const
}
