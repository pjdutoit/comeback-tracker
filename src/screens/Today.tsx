import { useState } from 'react'
import type { AppData } from '../lib/types'
import { activityOn, addDays, fmtDate, lastNDays, planFor, targetFor, today, totals } from '../lib/calc'
import { Bar, Card, Empty, Pill, Ring } from '../components/ui'

const FUEL = '#c6f432'

export default function Today({ d }: { d: AppData }) {
  const now = today()
  const [date, setDate] = useState(now)
  const isToday = date === now
  const day = d.food[date]
  const t = targetFor(d.targets, date)
  const sum = totals(day)
  const left = t ? t.kcal - sum.kcal : 0
  const plan = planFor(d, date)
  const act = activityOn(d, date)
  const waterGoal = d.targets.water || 8

  return (
    <div className="space-y-3 px-4">
      {/* date switcher */}
      <div className="flex items-center justify-between px-1">
        <button onClick={() => setDate(addDays(date, -1))} className="grid size-9 place-items-center rounded-full bg-panel-2 text-soft" aria-label="Previous day">‹</button>
        <div className="text-center">
          <div className="num text-xl font-bold uppercase tracking-wide">{isToday ? 'Today' : fmtDate(date, { weekday: 'long' })}</div>
          <div className="text-xs text-mute">{fmtDate(date, { weekday: 'short', day: 'numeric', month: 'long' })}</div>
        </div>
        <button onClick={() => setDate(addDays(date, 1))} disabled={isToday} className="grid size-9 place-items-center rounded-full bg-panel-2 text-soft disabled:opacity-25" aria-label="Next day">›</button>
      </div>

      {/* calorie ring */}
      <Card className="glow-fuel flex flex-col items-center pt-5 pb-5">
        <div className="mb-3 flex gap-2">
          {t && <Pill color={t.hard ? '#ff5a36' : FUEL} solid={t.hard}>{t.hard ? '● Hard day' : 'Other day'}</Pill>}
          {t?.note && <Pill color="#a78bfa">{t.note}</Pill>}
        </div>
        <Ring value={sum.kcal} max={t?.kcal ?? 0} color={FUEL} size={230} stroke={20}>
          <div className="num text-[64px] leading-none font-extrabold" style={{ color: left < 0 ? '#ff4d4d' : '#fff' }}>
            {t ? Math.abs(left).toLocaleString('en-ZA') : '—'}
          </div>
          <div className="label mt-1">{left < 0 ? 'kcal over' : 'kcal left'}</div>
          <div className="mt-2 text-xs text-mute">
            <span className="text-soft">{sum.kcal.toLocaleString('en-ZA')}</span> / {t?.kcal.toLocaleString('en-ZA') ?? '?'} eaten
          </div>
        </Ring>

        {t && (
          <div className="mt-5 grid w-full grid-cols-3 gap-3 px-1">
            <Macro label="Protein" v={sum.protein} max={t.protein} color={FUEL} hero />
            <Macro label="Carbs" v={sum.carbs} max={t.carbs} color="#7dd3fc" />
            <Macro label="Fat" v={sum.fat} max={t.fat} color="#fbbf24" />
          </div>
        )}
        {!t && <div className="mt-3 text-xs text-mute">No target set for this date. The Gym project sets it in targets.json.</div>}
      </Card>

      {/* plan for the day */}
      <Card delay={60}>
        <div className="label mb-3">The plan</div>
        <div className="grid grid-cols-3 gap-2">
          <PlanTile icon="🏊" label="Swim" text={plan.swim} done={act.swim} color="#22d3ee" />
          <PlanTile icon="🏋️" label="Gym" text={plan.gym} done={act.gym} color="#ff5a36" />
          <PlanTile icon="🏃" label="Run" text={plan.run} done={act.run} color="#ffb020" />
        </div>
        {plan.note && <div className="mt-2 text-xs text-mute">{plan.note}</div>}
      </Card>

      {/* water + creatine */}
      <Card delay={100} className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="label mb-2">Water <span className="text-soft">{day?.water ?? 0}/{waterGoal}</span></div>
          <div className="flex gap-1.5">
            {Array.from({ length: waterGoal }, (_, i) => (
              <Glass key={i} full={i < (day?.water ?? 0)} />
            ))}
          </div>
        </div>
        <div className="text-center">
          <div className="label mb-2">Creatine</div>
          <div className={`grid size-9 place-items-center rounded-full text-lg font-bold ${day?.creatine ? 'bg-fuel text-ink' : 'bg-panel-2 text-mute'}`}>
            {day?.creatine ? '✓' : '·'}
          </div>
        </div>
      </Card>

      {/* meals */}
      <Card delay={140}>
        <div className="mb-3 flex items-center justify-between">
          <div className="label">Meals</div>
          <div className="text-xs text-mute">{day?.meals.length ?? 0} logged</div>
        </div>
        {day?.meals.length ? (
          <ul className="space-y-2">
            {day.meals.map((m, i) => (
              <li key={i} className="rounded-2xl bg-panel-2 p-3">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold">
                      {m.name}
                      {m.time && <span className="ml-2 text-xs font-normal text-mute">{m.time}</span>}
                    </div>
                    {m.items && <div className="mt-0.5 text-xs leading-snug text-mute">{m.items}</div>}
                  </div>
                  <div className="num shrink-0 text-2xl font-bold">
                    {m.estimate && <span className="mr-0.5 text-sm text-mute">~</span>}
                    {m.kcal}
                  </div>
                </div>
                <div className="mt-2 flex gap-3 text-[11px] font-semibold">
                  <span style={{ color: FUEL }}>P {m.protein}g</span>
                  <span className="text-sky-300">C {m.carbs}g</span>
                  <span className="text-amber-300">F {m.fat}g</span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>
            {isToday ? <>Nothing logged yet. Tell your Gym project what you ate.</> : day?.note ?? 'Nothing logged this day.'}
          </Empty>
        )}
      </Card>

      <WeekStrip d={d} end={now} selected={date} onPick={setDate} />
    </div>
  )
}

function Macro({ label, v, max, color, hero }: { label: string; v: number; max: number; color: string; hero?: boolean }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className={`text-[11px] font-bold uppercase tracking-wider ${hero ? '' : 'text-mute'}`} style={hero ? { color } : undefined}>{label}</span>
      </div>
      <Bar value={v} max={max} color={color} height={hero ? 9 : 7} />
      <div className="mt-1.5 text-xs">
        <span className="num text-lg font-bold">{Math.round(v)}</span>
        <span className="text-mute"> / {max}g</span>
      </div>
    </div>
  )
}

function PlanTile({ icon, label, text, done, color }: { icon: string; label: string; text: string | null; done: boolean; color: string }) {
  const rest = !text
  return (
    <div
      className="relative rounded-2xl p-3"
      style={{ background: done ? `${color}1f` : '#181b22', boxShadow: done ? `inset 0 0 0 1px ${color}66` : undefined, opacity: rest && !done ? 0.5 : 1 }}
    >
      {done && <span className="absolute top-2 right-2 grid size-5 place-items-center rounded-full text-[11px] font-black text-ink" style={{ background: color }}>✓</span>}
      <div className="text-xl">{icon}</div>
      <div className="mt-1 text-[11px] font-bold uppercase tracking-wider" style={{ color }}>{label}</div>
      <div className="mt-0.5 text-xs leading-snug text-soft">{text ?? (done ? 'Extra' : 'Rest')}</div>
    </div>
  )
}

function Glass({ full }: { full: boolean }) {
  return (
    <svg width="20" height="26" viewBox="0 0 20 26">
      <path d="M2 2 L18 2 L16 24 L4 24 Z" fill={full ? '#22d3ee' : 'none'} fillOpacity={full ? 0.85 : 0} stroke={full ? '#22d3ee' : '#2b303c'} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  )
}

function WeekStrip({ d, end, selected, onPick }: { d: AppData; end: string; selected: string; onPick: (s: string) => void }) {
  const days = lastNDays(end, 7)
  return (
    <Card delay={180}>
      <div className="label mb-3">Last 7 days</div>
      <div className="grid grid-cols-7 gap-1.5">
        {days.map((date) => {
          const t = targetFor(d.targets, date)
          const k = totals(d.food[date]).kcal
          const logged = (d.food[date]?.meals.length ?? 0) > 0
          const p = t && logged ? k / t.kcal : 0
          const status = !logged ? 'none' : p > 1.08 ? 'over' : p < 0.85 ? 'under' : 'hit'
          const col = { none: '#232733', over: '#ff4d4d', under: '#fbbf24', hit: '#c6f432' }[status]
          const a = activityOn(d, date)
          return (
            <button key={date} onClick={() => onPick(date)} className={`flex flex-col items-center gap-1.5 rounded-xl py-2 ${selected === date ? 'bg-panel-2' : ''}`}>
              <span className="text-[10px] font-bold text-mute uppercase">{fmtDate(date, { weekday: 'narrow' })}</span>
              <div className="relative h-12 w-2.5 overflow-hidden rounded-full bg-[#1d2029]">
                <div className="absolute bottom-0 w-full rounded-full" style={{ height: `${Math.min(1, p) * 100}%`, background: col }} />
              </div>
              <div className="flex gap-0.5">
                <Dot on={a.swim} c="#22d3ee" />
                <Dot on={a.gym} c="#ff5a36" />
                <Dot on={a.run} c="#ffb020" />
              </div>
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-mute">
        <Legend c="#c6f432" t="On target" /><Legend c="#fbbf24" t="Under" /><Legend c="#ff4d4d" t="Over" />
        <span className="ml-auto">dots: swim · gym · run</span>
      </div>
    </Card>
  )
}

const Dot = ({ on, c }: { on: boolean; c: string }) => <span className="size-1.5 rounded-full" style={{ background: on ? c : '#232733' }} />
const Legend = ({ c, t }: { c: string; t: string }) => (
  <span className="flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: c }} />{t}</span>
)
