import type { AppData, SwimEvent } from '../lib/types'
import { clamp, daysBetween, fmtDate, fmtSwim, fmtTime, round, today } from '../lib/calc'
import { Card, Empty, Pill, Stat } from '../components/ui'

const SWIM = '#22d3ee'
const BLOCK_COLOR: Record<string, string> = { Rebuild: '#0e7490', Build: '#22d3ee', Sharpen: '#a5f3fc' }

export default function Swim({ d }: { d: AppData }) {
  const now = today()
  const { program, events, tests, css, swims } = d.swim
  const weeks = program.weeks
  const cur = weeks.find((w) => now >= w.start && now <= w.end)
  const daysLeft = daysBetween(now, program.timeTrial)
  const totalDays = daysBetween(program.start, program.timeTrial)
  const elapsed = clamp(daysBetween(program.start, now) / totalDays)
  const latestCss = css[css.length - 1]

  const kmByWeek = weeks.map((w) => round(swims.filter((s) => s.date >= w.start && s.date <= w.end).reduce((n, s) => n + s.km, 0), 1))
  const maxKm = Math.max(...weeks.map((w) => w.km), ...kmByWeek)
  const totalKm = round(swims.filter((s) => s.date >= program.start).reduce((n, s) => n + s.km, 0), 1)

  return (
    <div className="space-y-3 px-4">
      {/* countdown + program timeline */}
      <Card className="glow-swim relative overflow-hidden">
        <Waves />
        <div className="relative">
          <div className="flex items-start justify-between">
            <div>
              <div className="label">Time trial · {fmtDate(program.timeTrial, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
              <div className="num mt-1 text-[68px] leading-none font-extrabold" style={{ color: SWIM }}>
                {daysLeft > 0 ? daysLeft : daysLeft === 0 ? 'Today' : 'Done'}
              </div>
              {daysLeft > 0 && <div className="label -mt-0.5">days to go</div>}
            </div>
            {cur && (
              <div className="text-right">
                <Pill color={SWIM}>Week {cur.wk} / {weeks.length}</Pill>
                <div className="mt-2 text-sm font-semibold">{cur.block}</div>
                <div className="max-w-[150px] text-xs text-mute">{cur.focus}</div>
              </div>
            )}
          </div>

          <div className="relative mt-5">
            <div className="flex h-3 gap-[2px] overflow-hidden rounded-full">
              {weeks.map((w) => (
                <div key={w.wk} className="h-full flex-1" style={{ background: BLOCK_COLOR[w.block] ?? SWIM, opacity: now > w.end ? 1 : 0.28 }} />
              ))}
            </div>
            <div className="absolute -top-1 h-5 w-1 rounded-full bg-white shadow-[0_0_10px_#fff]" style={{ left: `calc(${elapsed * 100}% - 2px)` }} />
            <div className="mt-2 flex justify-between text-[10px] font-semibold text-mute">
              {['Rebuild', 'Build', 'Sharpen'].map((b) => <span key={b} style={{ color: BLOCK_COLOR[b] }}>{b}</span>)}
            </div>
          </div>
        </div>
      </Card>

      {/* events */}
      {events.map((e, i) => <EventCard key={e.event} e={e} tests={tests} delay={60 + i * 40} />)}

      {/* CSS */}
      <Card delay={200}>
        <div className="flex items-start justify-between">
          <Stat label="Critical swim speed" value={latestCss ? fmtTime(latestCss.secPer100) : '—'} unit="/100m" color={SWIM}
            sub={latestCss ? `${fmtDate(latestCss.date)}${latestCss.estimate ? ' · estimate' : ''}` : 'From Test Day A'} />
          <div className="text-right text-xs text-mute">
            {tests.filter((t) => t.event === '400 free' || t.event === '200 free').slice(-2).map((t) => (
              <div key={t.event + t.date}>{t.event} <span className="num text-base font-bold text-soft">{fmtTime(t.sec)}</span></div>
            ))}
          </div>
        </div>
        {latestCss && (
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[
              { z: 'Z2', lo: 8.5, hi: 12.5, c: '#0e7490' },
              { z: 'Z3', lo: -1.5, hi: 1.5, c: '#22d3ee' },
              { z: 'Z4', lo: -5.5, hi: -2.5, c: '#a5f3fc' },
            ].map((z) => (
              <div key={z.z} className="rounded-xl bg-panel-2 py-2">
                <div className="text-[11px] font-bold" style={{ color: z.c }}>{z.z}</div>
                <div className="num text-base font-semibold">{fmtTime(latestCss.secPer100 + z.lo)}–{fmtTime(latestCss.secPer100 + z.hi)}</div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* weekly volume */}
      <Card delay={240}>
        <div className="mb-3 flex items-baseline justify-between">
          <div className="label">Weekly km · plan vs done</div>
          <div className="text-xs text-mute"><span className="num text-base font-bold text-soft">{totalKm}</span> km in program</div>
        </div>
        <div className="flex h-32 items-end gap-1.5">
          {weeks.map((w, i) => (
            <div key={w.wk} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <div className="relative w-full flex-1">
                <div className="absolute bottom-0 w-full rounded-md border border-dashed" style={{ height: `${(w.km / maxKm) * 100}%`, borderColor: `${SWIM}55` }} />
                <div className="absolute bottom-0 w-full rounded-md" style={{ height: `${(kmByWeek[i] / maxKm) * 100}%`, background: SWIM, boxShadow: `0 0 10px ${SWIM}66` }} />
              </div>
              <span className={`text-[9px] font-bold ${cur?.wk === w.wk ? 'text-white' : 'text-mute'}`}>{w.wk}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card delay={280}>
        <div className="label mb-3">Recent swims</div>
        {swims.length ? (
          <ul className="space-y-2">
            {[...swims].reverse().slice(0, 8).map((s) => (
              <li key={s.date + s.session} className="flex items-center justify-between gap-3 rounded-2xl bg-panel-2 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{s.session}</div>
                  <div className="truncate text-xs text-mute">{fmtDate(s.date, { weekday: 'short', day: 'numeric', month: 'short' })}{s.note ? ` · ${s.note}` : ''}</div>
                </div>
                <div className="num shrink-0 text-xl font-bold" style={{ color: SWIM }}>{s.estimate && '~'}{s.km}<span className="text-xs text-mute">km</span></div>
              </li>
            ))}
          </ul>
        ) : <Empty>No swims logged yet.</Empty>}
      </Card>
    </div>
  )
}

/** Horizontal "distance to goal" track: slow on the left, fast on the right. */
function EventCard({ e, tests, delay }: { e: SwimEvent; tests: AppData['swim']['tests']; delay: number }) {
  const results = tests.filter((t) => t.event === e.event).sort((a, b) => a.date.localeCompare(b.date))
  const latest = results[results.length - 1]
  const best = results.length ? Math.min(...results.map((r) => r.sec)) : null
  const slow = Math.max(e.bands['4'] ?? e.target[1], latest?.sec ?? 0) + 0.6
  const fast = Math.min(e.pbScm, e.stretch) - 0.4
  const pos = (s: number) => clamp((slow - s) / (slow - fast)) * 100
  const gap = best != null ? round(best - e.target[1], 2) : null

  return (
    <Card delay={delay}>
      <div className="flex items-baseline justify-between">
        <div className="num text-2xl font-bold uppercase">{e.event}</div>
        <div className="text-right">
          {best != null ? (
            <>
              <span className="num text-3xl font-extrabold" style={{ color: SWIM }}>{fmtSwim(best)}</span>
              <div className="text-[11px] text-mute">{gap! <= 0 ? 'in the target zone 🎯' : `${fmtSwim(gap!)} s to target`}</div>
            </>
          ) : (
            <span className="text-xs text-mute">No test yet</span>
          )}
        </div>
      </div>

      <div className="relative mt-6 mb-7 h-2 rounded-full bg-[#1d2029]">
        {/* target zone */}
        <div className="absolute h-full rounded-full" style={{ left: `${pos(e.target[1])}%`, width: `${pos(e.target[0]) - pos(e.target[1])}%`, background: `${SWIM}66` }} />
        {/* progress fill */}
        {best != null && <div className="absolute h-full rounded-full" style={{ width: `${pos(best)}%`, background: `linear-gradient(90deg, ${SWIM}22, ${SWIM})` }} />}
        {/* band ticks */}
        {Object.entries(e.bands).map(([wk, s]) => (
          <div key={wk} className="absolute top-3 -translate-x-1/2 text-[9px] font-semibold text-mute" style={{ left: `${pos(s)}%` }}>
            <div className="mx-auto mb-0.5 h-1.5 w-px bg-mute" />wk{wk}
          </div>
        ))}
        {/* PB marker */}
        <div className="absolute -top-5 -translate-x-1/2 text-[9px] font-bold text-white" style={{ left: `${pos(e.pbScm)}%` }}>
          PB<div className="mx-auto mt-0.5 h-3 w-0.5 bg-white" />
        </div>
        {best != null && (
          <div className="pulse-dot absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink" style={{ left: `${pos(best)}%`, background: SWIM }} />
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div><div className="label">PB (scm)</div><div className="num text-lg font-bold">{fmtSwim(e.pbScm)}</div></div>
        <div><div className="label">Target</div><div className="num text-lg font-bold" style={{ color: SWIM }}>{fmtSwim(e.target[0])}–{fmtSwim(e.target[1])}</div></div>
        <div><div className="label">Stretch</div><div className="num text-lg font-bold">≤{fmtSwim(e.stretch)}</div></div>
      </div>
    </Card>
  )
}

function Waves() {
  return (
    <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full opacity-30" viewBox="0 0 400 100" preserveAspectRatio="none">
      <path d="M0,60 C60,40 120,80 200,60 C280,40 340,80 400,60 L400,100 L0,100 Z" fill="#22d3ee" opacity="0.18" />
      <path d="M0,75 C70,58 130,92 210,74 C290,56 340,90 400,72 L400,100 L0,100 Z" fill="#22d3ee" opacity="0.22" />
    </svg>
  )
}
