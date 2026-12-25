import { useState } from 'react'
import type { AppData } from '../lib/types'
import { addDays, daysBetween, fmtDate, fmtTime, round, today } from '../lib/calc'
import { runInsight } from '../lib/insights'
import { BigNumber, Columns, Hero, Note, Plot, Quiet, Rope, Section, Segmented } from '../components/ui'
import type { SheetId } from '../App'
import { Actions } from './Log'
import { RunList, RunProgress } from './RunProgress'

export default function Run({ d, openSheet }: { d: AppData; openSheet: (s: SheetId) => void }) {
  const now = today()
  const [view, setView] = useState<'plan' | 'progress' | 'runs'>('plan')
  const { goal, milestones, weeks, status, easyPace } = d.run
  const runs = [...d.run.runs].sort((a, b) => a.date.localeCompare(b.date))
  const longest = runs.length ? Math.max(...runs.map((r) => r.km)) : 0
  const next = milestones.filter((m) => m.km > longest).sort((a, b) => a.date.localeCompare(b.date))[0]
  const kmIn = (start: string) => round(runs.filter((r) => r.date >= start && r.date < addDays(start, 7)).reduce((n, r) => n + r.km, 0), 1)
  const i = weeks.findIndex((w) => now >= w.start && now < addDays(w.start, 7))
  const cur = weeks[i]
  // later weeks only have a long run so far, so they'd look like a drop next to full weeks
  const full = weeks.filter((w) => w.total != null || w.start <= now)
  const at = Math.max(0, full.indexOf(cur))
  const from = Math.max(0, Math.min(at - 3, full.length - 10))
  const shown = full.slice(from, from + 10)
  const recent = runs.slice(-12)
  const flagged = status && !/^(ok|clear|all clear)$/i.test(status.flag.trim())
  const left = daysBetween(now, goal.date)
  const pct = (km: number) => Math.min(100, (km / goal.km) * 100)

  return (
    <>
      <Hero photo="forest" eyebrow={cur ? `Week ${cur.wk} of ${weeks.length}` : undefined} title={longest ? `${round(longest, 1)} km so far` : 'First run ahead'}>
        {next ? `Next stop is ${next.km} km, ${next.date < now ? 'planned for' : 'by'} ${fmtDate(next.date, { day: 'numeric', month: 'long' })}.` : 'Every milestone is behind you.'}
        {left > 0 && ` ${left} days until ${goal.label}.`}
      </Hero>

      <div className="px-6 pt-1">
        <div className="mb-4"><Actions d={d} kind="run" openSheet={openSheet} /></div>
        <Segmented label="Run views" value={view} onChange={setView} options={[{ id: 'plan', label: 'Plan' }, { id: 'progress', label: 'Progress' }, { id: 'runs', label: 'Runs' }]} />
      </div>

      {view === 'progress' && <div className="px-6 pt-6"><RunProgress runs={runs} now={now} openSheet={openSheet} /></div>}
      {view === 'runs' && <div className="px-6 pt-4"><RunList runs={runs} /></div>}
      {view === 'plan' && <div className="px-6 pt-6">
        <Rope n={20} value={longest} max={goal.km} label={`Longest run ${longest} of ${goal.km} km`} />
        <div className="relative mt-2 h-5 text-sm text-tile" aria-hidden>
          {pct(longest) > 12 && <span className="absolute left-0">0</span>}
          {longest > 0 && <span className="absolute -translate-x-1/2 font-bold whitespace-nowrap text-yellow" style={{ left: `${Math.min(92, Math.max(6, pct(longest)))}%` }}>{round(longest, 1)} km</span>}
          {next && next.km < goal.km && pct(next.km) - pct(longest) > 12 && <span className="absolute -translate-x-1/2" style={{ left: `${pct(next.km)}%` }}>{next.km}</span>}
          {pct(longest) < 85 && <span className="absolute right-0">{goal.km}</span>}
        </div>

        {flagged && (
          <div className="mt-6 rounded-2xl bg-red p-5 text-deep">
            <h2 className="h2">{status.flag}</h2>
            <p className="mt-1 text-[15px] font-medium">{status.note} Since {fmtDate(status.since)}.</p>
          </div>
        )}

        <Note of={runInsight(d)} />

        {recent.length > 1 && (
          <div className="mt-4">
            <Plot
              points={recent.map((r, x) => ({ x, y: r.timeSec / r.km }))} invert band={{ range: easyPace, label: 'Easy pace' }}
              high={(n) => { const p = recent[n].timeSec / recent[n].km; return p < easyPace[0] }}
              read={(n) => <><b className="text-white">{fmtTime(recent[n].timeSec / recent[n].km)} per km</b> on {fmtDate(recent[n].date, { weekday: 'long', day: 'numeric', month: 'short' })}, {recent[n].km} km</>}
            />
            <p className="mt-1 text-sm text-tile">Higher is faster. Yellow runs were quicker than easy pace.</p>
          </div>
        )}

        {cur && (
          <Section title="This week" aside={`Long run ${cur.long} km`}>
            <BigNumber value={String(kmIn(cur.start))}>{cur.total ? `of ${cur.total} km` : 'km'}</BigNumber>
            {cur.total ? <Rope value={kmIn(cur.start)} max={cur.total} label={`${kmIn(cur.start)} of ${cur.total} km`} /> : <Quiet>No weekly total planned yet, only the long run.</Quiet>}
          </Section>
        )}

        <Section title="Week by week">
          <Columns start={at - from} items={shown.map((w) => ({ key: w.wk, tick: String(w.wk), plan: w.total ?? null, done: kmIn(w.start) }))}
            read={(n) => {
              const w = shown[n]
              return <><b className="text-white">Week {w.wk}:</b> {w.start > now ? `${w.total} km planned` : w.total ? `${kmIn(w.start)} of ${w.total} km` : `${kmIn(w.start)} km`}, long run {w.long} km.</>
            }} />
        </Section>
      </div>}
    </>
  )
}
