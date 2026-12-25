import type { AppData, SwimEvent } from '../lib/types'
import { clamp, dayName, daysBetween, eventState, fmtDate, fmtSwim, fmtTime, raceTime, round, today } from '../lib/calc'
import { swimInsight } from '../lib/insights'
import { BigNumber, Columns, Divider, Hero, Note, Quiet, Rope, Row, Section } from '../components/ui'
import type { SheetId } from '../App'

const long = (date: string) => fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' })

export default function Swim({ d, openSheet }: { d: AppData; openSheet: (s: SheetId) => void }) {
  const now = today()
  const { program, events, css, swims, tests } = d.swim
  const weeks = program.weeks
  const cur = weeks.find((w) => now >= w.start && now <= w.end)
  const left = daysBetween(now, program.timeTrial)
  const km = weeks.map((w) => round(swims.filter((s) => s.date >= w.start && s.date <= w.end).reduce((n, s) => n + s.km, 0), 1))
  const i = cur ? weeks.indexOf(cur) : now < program.start ? 0 : weeks.length - 1
  const pace = css[css.length - 1]
  const before = css[css.length - 2]
  const adjusted = events.some((e) => eventState(d, e).race?.adjusted)
  const noKm = cur ? tests.filter((t) => t.date >= cur.start && t.date <= cur.end && !swims.some((s) => s.date === t.date)).map((t) => t.date) : []

  return (
    <>
      <Hero photo="pool" eyebrow={cur ? `Week ${cur.wk} of ${weeks.length}, ${cur.block}` : undefined}
        title={left > 1 ? `${left} days to go` : left === 1 ? 'Tomorrow' : left === 0 ? 'Time trial day' : 'Time trial done'}>
        {left < 0 ? 'It was' : 'Time trial'} on {long(program.timeTrial)}.
      </Hero>

      <div className="bg-water">
        {events.map((e, n) => (
          <div key={e.event}>
            {n > 0 && <Divider />}
            <Lane d={d} e={e} open={() => openSheet(`event:${e.event}`)} />
          </div>
        ))}
      </div>

      <div className="px-6 pt-3">
        <Quiet>The wall is your target. Tap a lane for the details.{adjusted && ' Tests were timed without reaction, so distances to target add it back.'}</Quiet>

        <Note of={swimInsight(d, now)} />

        {cur && (
          <Section title="This week" aside={`Until ${dayName(cur.end, now).replace(/ \w+$/, '')}`}>
            <BigNumber value={String(km[i])}>of {cur.km} km</BigNumber>
            <Rope value={km[i]} max={cur.km} label={`${km[i]} of ${cur.km} km`} />
            <p className="mt-2 text-[15px] text-tile">{cur.focus}.{noKm.length > 0 && ` The test on ${fmtDate(noKm[0])} has no distance logged, so this is a little low.`}</p>
          </Section>
        )}

        {pace && (
          <Section title="Threshold pace">
            <BigNumber value={fmtPace(pace.secPer100)}>per 100 m</BigNumber>
            <Quiet>
              {before && `${Math.abs(round(before.secPer100 - pace.secPer100, 1))} s ${pace.secPer100 < before.secPer100 ? 'faster' : 'slower'} than on ${fmtDate(before.date)}. `}
              {pace.estimate && 'Still an estimate until the next test.'}
            </Quiet>
            <div className="mt-3 grid grid-cols-3 gap-4">
              {([['Easy', 8.5, 12.5], ['Threshold', -1.5, 1.5], ['Hard', -5.5, -2.5]] as const).map(([name, lo, hi]) => (
                <div key={name}>
                  <div className="text-[17px] font-bold whitespace-nowrap tabular-nums">{fmtTime(pace.secPer100 + lo)}–{fmtTime(pace.secPer100 + hi)}</div>
                  <div className="text-sm text-tile">{name}</div>
                </div>
              ))}
            </div>
          </Section>
        )}

        <Section title="12-week plan">
          <Columns start={i} items={weeks.map((w, n) => ({ key: w.wk, tick: String(w.wk), plan: w.km, done: km[n] }))}
            read={(n) => <><b className="text-white">Week {weeks[n].wk}:</b> {km[n]} of {weeks[n].km} km. {weeks[n].focus}.</>} />
        </Section>

        <Section title="Recent swims">
          {swims.length ? [...swims].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8).map((s) => (
            <Row key={s.date + s.session} title={s.session} sub={fmtDate(s.date, { weekday: 'long', day: 'numeric', month: 'short' })}
              right={<span className="num text-xl">{s.km} km</span>}>
              {s.note || s.estimate ? <>{s.note}{s.estimate && ' Distance is an estimate.'}</> : undefined}
            </Row>
          )) : <Quiet>No swims logged yet.</Quiet>}
        </Section>
      </div>
    </>
  )
}

/** m:ss.t when there are tenths to show. */
const fmtPace = (s: number) => (s % 1 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}` : fmtTime(s))

/** The lane starts 10% slower than the target; the wall is the slow end of the target range. */
const along = (sec: number, target: number) => clamp((target * 1.1 - sec) / (target * 0.1)) * 100

function Lane({ d, e, open }: { d: AppData; e: SwimEvent; open: () => void }) {
  const { best, race, gap } = eventState(d, e)
  const pos = race ? along(race.sec, e.target[1]) : null
  return (
    <button onClick={open} className="block w-full px-6 pt-3 pb-4 text-left active:bg-float">
      <span className="flex items-baseline gap-2.5">
        <span className="text-[17px] font-bold">{e.event}</span>
        <span className="flex-1 text-sm text-foam">{gap == null ? 'No test yet' : gap <= 0 ? 'On target' : `${race!.adjusted ? `About ${gap.toFixed(1)}` : gap.toFixed(2)} s off target`}</span>
        <span className="num text-[26px]">{best ? fmtSwim(best.sec) : '–'}</span>
      </span>
      <span className="relative mt-1.5 block h-[22px]" aria-hidden>
        <span className="absolute top-[9px] right-3.5 left-0 h-1 bg-[#06303f]" />
        {pos != null && (
          <span className="absolute inset-y-0 right-3.5 left-0">
            <span className="absolute top-[9px] left-0 h-1 bg-white" style={{ width: `${pos}%` }} />
            <span className="absolute top-px size-5 -translate-x-1/2 rounded-full bg-yellow" style={{ left: `max(10px, ${pos}%)` }} />
          </span>
        )}
        <span className="absolute -top-0.5 right-0 h-[26px] w-[5px] bg-white" />
      </span>
    </button>
  )
}

export function EventSheet({ d, name }: { d: AppData; name: string }) {
  const e = d.swim.events.find((x) => x.event === name)
  if (!e) return null
  const { tests, race, gap } = eventState(d, e)
  const line = (label: string, value: string, note?: string) => <Row title={label} sub={note} right={<span className="num text-xl">{value}</span>} />
  return (
    <>
      {race && <p className="mb-2 text-foam">{gap! <= 0 ? 'You are inside the target range.' : `About ${gap!.toFixed(1)} s to find${race.adjusted ? ', with reaction time added' : ''}.`}</p>}
      {line('Target', `${fmtSwim(e.target[0])}–${fmtSwim(e.target[1])}`, 'Short course, by the time trial')}
      {line('Stretch', fmtSwim(e.stretch))}
      {line('Lifetime best', fmtSwim(e.pbScm), `Short course. Long course ${fmtSwim(e.pbLcm)}`)}
      <Section title="Marks on the way">
        {Object.entries(e.bands).map(([wk, s]) => (
          <Row key={wk} title={`Week ${wk}`} sub={race ? (race.sec <= s ? 'Already there' : `${(race.sec - s).toFixed(1)} s away`) : undefined} right={<span className="num text-xl">{fmtSwim(s)}</span>} />
        ))}
      </Section>
      <Section title="Tests">
        {tests.length ? [...tests].reverse().map((t) => (
          <div key={t.date} className="py-2">
            <div className="flex items-baseline justify-between"><span className="font-semibold">{fmtDate(t.date, { day: 'numeric', month: 'long' })}</span><span className="num text-xl">{fmtSwim(t.sec)}</span></div>
            {raceTime(t).adjusted && <p className="text-sm text-foam">About {raceTime(t).sec.toFixed(1)} raced.</p>}
            {t.note && <p className="text-sm text-tile">{t.note}</p>}
          </div>
        )) : <Quiet>No test for this event yet.</Quiet>}
      </Section>
    </>
  )
}
