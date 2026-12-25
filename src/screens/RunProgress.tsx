import { useState } from 'react'
import type { RunLog } from '../lib/types'
import { daysBetween, fmtDate, fmtDur, fmtTime, round } from '../lib/calc'
import { bestEfforts, predict, predictionHistory, weeklyRuns } from '../lib/running'
import { stravaReady } from '../lib/strava'
import { EffortTag } from '../components/Effort'
import { BigNumber, Button, Plot, Quiet, Row, Section, Segmented } from '../components/ui'
import type { SheetId } from '../App'

/** The week in numbers, distance over time, race predictions and best efforts. */
export function RunProgress({ runs, now, openSheet }: { runs: RunLog[]; now: string; openSheet: (s: SheetId) => void }) {
  const [unit, setUnit] = useState<'km' | 'time'>('km')
  if (!runs.length) return <Quiet>No runs logged yet.</Quiet>
  const weeks = weeklyRuns(runs, now)
  const cur = weeks[weeks.length - 1]
  const before = weeks[weeks.length - 2]
  const linked = runs.some((r) => r.strava)
  const efforts = bestEfforts(runs)
  const cell = (value: string, label: string) => <div><div className="num text-[23px] whitespace-nowrap">{value}</div><div className="mt-1 text-sm text-tile">{label}</div></div>
  const diff = before ? round(cur.km - before.km, 1) : 0
  return (
    <>
      <Section title="This week" aside={before && (diff ? `${Math.abs(diff)} km ${diff > 0 ? 'more' : 'less'} than last week` : 'Same as last week')}>
        <div className="grid grid-cols-3 gap-3 pt-1">
          {cell(`${cur.km} km`, 'Distance')}
          {cell(fmtDur(cur.sec), 'Time')}
          {linked ? cell(`${cur.climb} m`, 'Climbed') : cell(String(cur.runs), cur.runs === 1 ? 'Run' : 'Runs')}
        </div>
        <div className="mt-5"><Segmented label="Chart" value={unit} onChange={setUnit} options={[{ id: 'km', label: 'Distance' }, { id: 'time', label: 'Time' }]} /></div>
        <div className="mt-4">
          <Plot area points={weeks.map((w, x) => ({ x, y: unit === 'km' ? w.km : w.sec }))} height={140}
            read={(i) => {
              const w = weeks[i]
              return <><b className="text-white">{unit === 'km' ? `${w.km} km` : fmtDur(w.sec)}</b> {w === cur ? 'this week' : `in the week of ${fmtDate(w.start, { day: 'numeric', month: 'long' })}`}, {w.runs} {w.runs === 1 ? 'run' : 'runs'}</>
            }} />
          <div className="mt-1 flex justify-between text-sm text-tile" aria-hidden><span>{fmtDate(weeks[0].start)}</span><span>{fmtDate(cur.start)}</span></div>
        </div>
      </Section>

      <Prediction runs={runs} now={now} linked={linked} />

      <Section title="Best efforts" aside={efforts.length > 0 && 'From Strava'}>
        {efforts.length ? efforts.map((e) => (
          <Row key={e.m} title={e.name} sub={`${fmtDate(e.top[0].date, { day: 'numeric', month: 'long' })}${e.m > 1000 ? `, ${fmtTime(e.top[0].sec / (e.m / 1000))} per km` : ''}`} right={<span className="num text-[22px]">{fmtTime(e.top[0].sec)}</span>}>
            {e.top.length > 1 ? e.top.slice(1).map((t, i) => (
              <div key={t.date + t.sec} className="flex justify-between py-1"><span>{i ? 'Third' : 'Second'} fastest, {fmtDate(t.date)}</span><span className="tabular-nums">{fmtTime(t.sec)}</span></div>
            )) : undefined}
          </Row>
        )) : stravaReady() ? <Quiet>No efforts found yet. They appear after the next sync.</Quiet> : (
          <>
            <p className="mb-3 text-[15px] text-tile">Your fastest 1 km, 2 km and more come from Strava. Connect it once and every run arrives by itself.</p>
            <Button tone="main" onClick={() => openSheet('strava')}>Connect Strava</Button>
          </>
        )}
      </Section>
    </>
  )
}

function Prediction({ runs, now, linked }: { runs: RunLog[]; now: string; linked: boolean }) {
  const [race, setRace] = useState<'5000' | '10000'>('5000')
  const m = Number(race)
  const p = predict(runs, m, now)
  const past = predictionHistory(runs, m)
  if (!p) return null
  const change = past.length > 1 ? past[0].sec - p.sec : 0
  const points = past.map((x) => ({ x: daysBetween(past[0].date, x.date), y: x.sec }))
  return (
    <Section title="If you raced today">
      <Segmented label="Race" value={race} onChange={setRace} options={[{ id: '5000', label: '5 km' }, { id: '10000', label: '10 km' }]} />
      <div className="mt-4"><BigNumber value={fmtTime(p.sec)} size={54}>{fmtTime(p.sec / (m / 1000))} per km</BigNumber></div>
      <Quiet>
        {Math.abs(change) >= 5 ? `${fmtTime(Math.abs(change))} ${change > 0 ? 'faster' : 'slower'} than on ${fmtDate(past[0].date)}. ` : 'Steady since you started. '}
        {p.rough ? `A rough guess, because your longest run is still well short of ${m / 1000} km. Longer runs bring it down.` : 'Based on your strongest recent efforts.'}
      </Quiet>
      {past.length > 2 && (
        <div className="mt-4">
          <Plot key={race} invert points={points} line={points} height={110}
            read={(i) => <><b className="text-white">{fmtTime(past[i].sec)}</b> after the run on {fmtDate(past[i].date, { day: 'numeric', month: 'long' })}</>} />
        </div>
      )}
      {!linked && <p className="mt-2 text-sm text-tile">Gets more accurate with Strava connected.</p>}
    </Section>
  )
}

export function RunList({ runs }: { runs: RunLog[] }) {
  if (!runs.length) return <Quiet>No runs logged yet.</Quiet>
  return (
    <>
      {[...runs].reverse().slice(0, 40).map((r) => (
        <Row key={r.date + r.km} title={<>{fmtDate(r.date, { weekday: 'long', day: 'numeric', month: 'short' })}{r.long && ', long run'}</>}
          sub={`${fmtTime(r.timeSec / r.km)} per km${r.unsaved ? ', from Strava' : ''}`} right={<span className="num text-xl">{r.km} km</span>}>
          {r.effort && <p className="mb-1"><EffortTag v={r.effort} /></p>}
          {r.feel && <p className="mb-1">{r.feel.replace(/\.$/, '')}.</p>}
          <p className="text-tile">{fmtTime(r.timeSec)} in total{r.strava ? `, ${r.strava.climb} m climbed` : ''}.</p>
          {r.strava && <a href={`https://www.strava.com/activities/${r.strava.id}`} target="_blank" rel="noreferrer" className="flex min-h-11 items-center font-semibold text-yellow">View on Strava</a>}
        </Row>
      ))}
    </>
  )
}
