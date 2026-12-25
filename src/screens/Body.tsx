import type { AppData } from '../lib/types'
import { addDays, dayStatus, daysBetween, firstDay, fmtDate, fmtInt, lastNDays, mondayOf, round, targetFor, today, totals } from '../lib/calc'
import { bodyFacts, bodyInsight, foodStats, lastFullDays } from '../lib/insights'
import { BigNumber, Button, Columns, Hero, Note, Plot, Quiet, Rope, Section } from '../components/ui'
import type { SheetId } from '../App'

export default function Body({ d, openSheet, openDay }: { d: AppData; openSheet: (s: SheetId) => void; openDay: (date: string) => void }) {
  const now = today()
  const { body } = d
  const { trend, latest, change, reading, bf } = bodyFacts(d)
  const kg = Math.abs(change)
  const title = !latest ? 'No weigh-ins yet' : kg < 0.5 ? 'Weight is holding' : change < 0 ? `${kg} kg down` : `${kg} kg up`
  const x = (date: string) => daysBetween(body.start.date, date)

  const f = foodStats(d, lastFullDays(now, 7))
  const days14 = lastNDays(now, 14)

  const monday = mondayOf(now)
  const first = firstDay(d)
  // up to six weeks, but never weeks from before anything was logged
  const weeks = [5, 4, 3, 2, 1, 0].map((n) => addDays(monday, -7 * n)).filter((m) => addDays(m, 6) >= first)
  const cal = weeks.map((m) => lastNDays(addDays(m, 6), 7).map((date) => dayStatus(d, date, now)))
  const flat = cal.flat()
  const active = flat.filter((c) => c.n > 0).length
  const doubles = flat.filter((c, i) => c.missed && flat[i - 1]?.missed).length

  return (
    <>
      <Hero eyebrow={`Day ${daysBetween(body.start.date, now) + 1}`} title={title}>
        {latest && `${latest.trend.toFixed(1)} kg on trend, ${change === 0 ? 'exactly' : `${kg} kg ${change > 0 ? 'above' : 'below'}`} where you started.${trend.length < 5 ? ` Only ${trend.length} usable weigh-ins so far.` : ''}`}
      </Hero>
      <div className="px-6">
        {latest && (
          <Plot
            points={trend.map((p) => ({ x: x(p.date), y: p.weightKg }))} line={trend.map((p) => ({ x: x(p.date), y: p.trend }))}
            base={{ y: body.start.weightKg, label: `Start ${body.start.weightKg}` }}
            read={(i) => <><b className="text-white">{trend[i].weightKg} kg</b> on {fmtDate(trend[i].date, { day: 'numeric', month: 'long' })}. The line is the trend.</>}
          />
        )}

        <Note of={bodyInsight(d)} />

        <Section title="Body fat">
          {reading ? (
            <>
              <BigNumber value={`${bf}%`}>on {fmtDate(reading.date, { day: 'numeric', month: 'long' })}</BigNumber>
              <Rope value={body.start.bodyFat - bf} max={body.start.bodyFat - body.goal.bodyFat} label={`${bf}%, from ${body.start.bodyFat}% to ${body.goal.bodyFat}%`} />
              <p className="mt-2 text-[15px] text-tile">From {body.start.bodyFat}% at the start to {body.goal.bodyFat}%.</p>
            </>
          ) : <Quiet>{body.start.bodyFat}% at the start, {body.goal.bodyFat}% is the goal. No new reading yet, so there's no progress to show.</Quiet>}
        </Section>

        {f.n > 0 && (
          <Section title="Food, last 7 full days">
            <div className="grid grid-cols-2 gap-4">
              <div><div className="num text-[28px]">{f.proteinHits} of {f.n}</div><div className="mt-1 text-sm text-tile">days hit protein</div></div>
              <div><div className="num text-[28px]">{fmtInt(f.kcal)}</div><div className="mt-1 text-sm text-tile">kcal a day, target {fmtInt(f.target)}</div></div>
            </div>
            <div className="mt-5">
              <Columns start={12} height={96} items={days14.map((date) => {
                const t = targetFor(d.targets, date)
                const k = totals(d.food[date]).kcal
                return { key: date, plan: t?.kcal ?? null, done: k, over: !!t && k > t.kcal * 1.08, tick: String(Number(date.slice(8))) }
              })}
                read={(i) => {
                  const date = days14[i], t = targetFor(d.targets, date), k = totals(d.food[date]).kcal
                  return <><b className="text-white">{fmtDate(date, { weekday: 'long', day: 'numeric', month: 'short' })}:</b> {k ? `${fmtInt(k)} of ${fmtInt(t?.kcal ?? 0)} kcal` : 'not logged'}{date === now && k ? ' so far' : ''}</>
                }} />
            </div>
          </Section>
        )}

        <Section title={doubles ? `Missed two in a row ${doubles === 1 ? 'once' : `${doubles} times`}` : 'Never missed two in a row'} aside={`${active} training days`}>
          <div className="grid grid-cols-[62px_repeat(7,1fr)] items-center gap-[3px] text-center text-[13px] text-tile">
            <span />{'MTWTFSS'.split('').map((w, i) => <span key={i} aria-hidden>{w}</span>)}
            {cal.map((row, w) => [
              <span key={weeks[w]} className="text-left text-sm">{fmtDate(weeks[w])}</span>,
              ...row.map((c) => c.before ? <span key={c.date} /> : (
                <button key={c.date} onClick={() => openDay(c.date)} disabled={daysBetween(now, c.date) > 6}
                  aria-label={`${fmtDate(c.date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${c.n ? 'trained' : c.missed ? 'missed' : c.date > now ? 'coming up' : 'no training'}`}
                  className={`h-9 rounded-lg ${c.n ? 'bg-white' : c.missed ? 'border-2 border-red' : 'bg-float'} ${c.date === now ? 'outline-2 outline-offset-1 outline-yellow' : ''}`} />
              )),
            ])}
          </div>
          <p className="mt-3 text-[15px] text-tile">White is trained, red outline is a planned day with nothing logged. Tap a day to open it.</p>
        </Section>

        <Section title="Weekly recap">
          <p className="mb-3 text-[15px] text-tile">Swim, gym, run, food and new bests for one week, side by side with the week before.</p>
          <Button onClick={() => openSheet(`recap:${daysBetween(monday, now) >= 3 ? monday : addDays(monday, -7)}`)}>Open recap</Button>
        </Section>
        {round(bf - body.goal.bodyFat, 1) <= 0 && reading && <p className="mt-6 font-bold">You've reached {body.goal.bodyFat}%.</p>}
      </div>
    </>
  )
}
