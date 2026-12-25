import { useEffect, useState, type ReactNode } from 'react'
import type { AppData, GymSet, NextTarget } from '../lib/types'
import { activityOn, addDays, cleanName, dayName, fmtDate, isReal, isTimed, liftHistory, planFor, splitTarget, today } from '../lib/calc'
import { EFFORT, nameOf, newId, type Entry, type Kind } from '../lib/entries'
import { parseSwimPlan, type SwimSession } from '../lib/swimplan'
import { stravaReady } from '../lib/strava'
import { EffortSlider } from '../components/Effort'
import { Button, Quiet, Row, Section, Segmented } from '../components/ui'
import type { SheetId } from '../App'

export type SaveFn = (e: Entry) => Promise<string | null>

/** "Log a gym" isn't English. */
const WORD: Record<Kind, string> = { swim: 'swim', gym: 'session', run: 'run' }

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** Accepts "7,5" from a South African keyboard as well as "7.5". */
const num = (s: string) => Number(s.replace(',', '.').trim() || NaN)

/** The day's logged sessions of one sport. */
export function loggedOn(d: AppData, kind: Kind, date: string): { name: string; effort?: number; unsaved?: boolean }[] {
  if (kind === 'swim') return d.swim.swims.filter((s) => s.date === date).map((s) => ({ name: nameOf.swim(s), effort: s.effort }))
  if (kind === 'gym') return d.gym.sessions.filter((s) => s.date === date).map((s) => ({ name: nameOf.gym(s), effort: s.effort }))
  return d.run.runs.filter((r) => r.date === date).map((r) => ({ name: nameOf.run(r), effort: r.effort, unsaved: r.unsaved }))
}

// ---------- the buttons under each sport's photo ----------

export function Actions({ d, kind, openSheet, children }: { d: AppData; kind: Kind; openSheet: (s: SheetId) => void; children?: ReactNode }) {
  const now = today()
  const planned = isReal(planFor(d, now)[kind])
  const logged = loggedOn(d, kind, now)
  const saved = logged.filter((s) => !s.unsaved)
  const last = saved[saved.length - 1]
  const label = saved.length ? (last.effort ? `Effort ${last.effort}, ${EFFORT[last.effort].toLowerCase()}` : `Rate today's ${WORD[kind]}`)
    : logged.length ? "Save today's run" : planned ? `Log today's ${WORD[kind]}` : `Log a ${WORD[kind]}`
  const urgent = !saved.length && (planned || logged.length > 0)
  return (
    <div className={`grid gap-3 ${children ? 'grid-cols-2' : ''}`}>
      {children}
      <Button tone={urgent ? 'main' : 'plain'} onClick={() => openSheet(saved.length ? `rate:${kind}:${now}` : `log:${kind}:${now}`)}>{label}</Button>
    </div>
  )
}

// ---------- today's swim program ----------

/** The program to open first: today's, otherwise the next one coming up. */
export function nextProgram(d: AppData, now: string): SwimSession | null {
  const { days } = parseSwimPlan(d.swimPlan, d.swim.program.weeks)
  return days[now] && !days[now].off && !activityOn(d, now).swim ? days[now]
    : Object.values(days).filter((s) => s.date > now && !s.off).sort((a, b) => a.date.localeCompare(b.date))[0] ?? days[now] ?? null
}

/** The conditions and side notes in a session title: "..., if the pool is open (Block 1 level)". */
const aside = (title: string) => [title.match(/, (if [^(]+)/)?.[1].trim(), ...[...title.matchAll(/\((.*?)\)/g)].map((m) => m[1])].filter((x): x is string => !!x).map(sentence)

export function ProgramSheet({ d, start, openSheet }: { d: AppData; start: string; openSheet: (s: SheetId) => void }) {
  const now = today()
  const [date, setDate] = useState(start)
  const { days, warmup } = parseSwimPlan(d.swimPlan, d.swim.program.weeks)
  const s = days[date]
  const plan = planFor(d, date)
  const wk = d.swim.program.weeks.find((w) => date >= w.start && date <= w.end)
  const done = activityOn(d, date).swim
  return (
    <>
      <DayPicker date={date} setDate={setDate} now={now} max={13} />
      {s && !s.off ? (
        <>
          <p className="title mt-4 !text-[30px]">{cleanName(s.title).replace(/, if .*$/, '')}</p>
          <p className="mt-2 text-foam">{[s.km && `${s.km} km`, wk && `Week ${wk.wk}, ${wk.block}`, ...aside(s.title)].filter(Boolean).join('. ')}.</p>
          {warmup && !/^race warm-up/i.test(s.sets[0] ?? '') && s.sets.length > 0 && <div className="mt-3"><Row title="Warm-up" sub="Band work, then about 900 m">{warmup}</Row></div>}
          {s.sets.length ? (
            <ol className="mt-3">
              {s.sets.map((x, i) => {
                // "8 × 100 free Z3, 15 s rest" -> the big part and the small print
                const m = x.match(/^([^()]+(?:\([^)]*\)[^()]*?)*?)(?:, (.+)| on (\d:\d\d.*))$/)
                return (
                  <li key={i} className="border-t border-line py-3.5 first:border-t-0">
                    <span className="block text-xl leading-snug font-bold tabular-nums">{m ? m[1] : x}</span>
                    {m && <span className="text-foam">{sentence(m[2] ?? `on ${m[3]}`)}</span>}
                  </li>
                )
              })}
            </ol>
          ) : <div className="mt-4"><Quiet>The sets aren't written yet. Ask your Swimming project for this session.</Quiet></div>}
          {date <= now && !done && <div className="mt-5"><Button tone="main" onClick={() => openSheet(`log:swim:${date}`)}>Log this swim</Button></div>}
          {done && <p className="mt-4 font-semibold">This swim is logged.</p>}
        </>
      ) : (
        <>
          <p className="title mt-2 !text-[30px]">{s?.off ? 'No swim' : isReal(plan.swim) ? cleanName(plan.swim) : 'No swim planned'}</p>
          <div className="mt-3"><Quiet>{s?.off ? sentence(s.title) + '.' : isReal(plan.swim) ? `The sets for this day aren't written yet.${wk ? ` This week's focus: ${wk.focus.toLowerCase()}.` : ''} Ask your Swimming project for the session.` : 'Enjoy the rest.'}</Quiet></div>
        </>
      )}
    </>
  )
}

function DayPicker({ date, setDate, now, max }: { date: string; setDate: (s: string) => void; now: string; max: number }) {
  const step = (n: 1 | -1, label: string, path: string) => {
    const to = addDays(date, n)
    return (
      <button type="button" onClick={() => setDate(to)} disabled={to > addDays(now, max)} aria-label={label} className="grid size-12 place-items-center rounded-2xl bg-float disabled:opacity-30">
        <svg viewBox="0 0 20 20" className="size-5" aria-hidden><path d={path} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
    )
  }
  return (
    <div className="flex items-center justify-between">
      {step(-1, 'Day before', 'M12.500 4l-6 6 6 6')}
      <span className="font-semibold">{Math.abs(Date.parse(date) - Date.parse(now)) <= 864e5 ? `${dayName(date, now)}, ${fmtDate(date)}` : dayName(date, now)}</span>
      {step(1, 'Day after', 'M7.500 4l6 6-6 6')}
    </div>
  )
}

// ---------- logging ----------

const box = 'h-13 w-full rounded-2xl border-2 border-line bg-deep px-4 text-lg font-semibold tabular-nums outline-none placeholder:font-normal placeholder:text-tile/70 focus:border-yellow'

export function LogSheet({ d, kind, date: start, save, close }: { d: AppData; kind: Kind; date: string; save: SaveFn; close: () => void }) {
  const now = today()
  const [date, setDate] = useState(start)
  const [effort, setEffort] = useState<number>()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const send = async (rest: DistributiveOmit<Entry, 'id' | 'date' | 'effort' | 'note'>) => {
    setBusy(true)
    const problem = await save({ ...rest, id: newId(), date, effort, note: note.trim() || undefined } as Entry)
    setBusy(false)
    if (problem) setMsg(problem)
    else close()
  }
  const recent = start === now || start === addDays(now, -1)
  const again = loggedOn(d, kind, date).filter((s) => !s.unsaved)
  if (msg)
    return (
      <>
        <p className="title !text-[30px]">Kept on your phone</p>
        <p className="mt-3 text-foam">{msg}</p>
        <div className="mt-6"><Button tone="main" onClick={close}>OK</Button></div>
      </>
    )
  const shared = (
    <>
      <div className="mt-6"><EffortSlider value={effort} onChange={setEffort} /></div>
      <label className="mt-6 block font-semibold">Note<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" className={`${box} mt-1.5 !text-base !font-normal`} /></label>
    </>
  )
  const props = { d, date, busy, send, shared, key: date }
  return (
    <>
      {recent ? (
        <Segmented label="Day" value={date} onChange={setDate} options={[{ id: addDays(now, -1), label: 'Yesterday' }, { id: now, label: 'Today' }]} />
      ) : <p className="font-semibold">{dayName(date, now)}</p>}
      {again.length > 0 && <p className="mt-3 text-[15px] text-foam">Already logged: {again.map((s) => s.name).join(', ')}. This adds another one.</p>}
      <div className="mt-5">
        {kind === 'swim' && <SwimForm {...props} />}
        {kind === 'gym' && <GymForm {...props} />}
        {kind === 'run' && <RunForm {...props} />}
      </div>
    </>
  )
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never
type FormProps = { d: AppData; date: string; busy: boolean; shared: ReactNode; send: (e: DistributiveOmit<Entry, 'id' | 'date' | 'effort' | 'note'>) => void }

function Stepper({ label, unit, value, onChange, step }: { label: string; unit: string; value: string; onChange: (s: string) => void; step: number }) {
  const bump = (n: number) => onChange(String(Math.max(0, Math.round(((num(value) || 0) + n) * 100) / 100)))
  return (
    <div>
      <span className="font-semibold">{label}</span>
      <div className="mt-1.5 grid grid-cols-[56px_1fr_56px] gap-2">
        <button type="button" onClick={() => bump(-step)} aria-label={`Less ${label.toLowerCase()}`} className="h-16 rounded-2xl bg-float text-2xl font-bold active:opacity-70">−</button>
        <label className="relative">
          <input value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" aria-label={`${label} in ${unit}`} onFocus={(e) => e.target.select()} className={`${box} num !h-16 text-center !text-[30px]`} />
          <span className="pointer-events-none absolute inset-y-0 right-4 grid place-items-center text-tile">{unit}</span>
        </label>
        <button type="button" onClick={() => bump(step)} aria-label={`More ${label.toLowerCase()}`} className="h-16 rounded-2xl bg-float text-2xl font-bold active:opacity-70">+</button>
      </div>
    </div>
  )
}

const SaveButton = ({ busy, off, what }: { busy: boolean; off: boolean; what: string }) => (
  <button disabled={busy || off} className="mt-7 min-h-14 w-full rounded-2xl bg-white text-lg font-bold text-deep active:opacity-80 disabled:opacity-40">{busy ? 'Saving' : `Save ${what}`}</button>
)

function SwimForm({ d, date, busy, shared, send }: FormProps) {
  const plan = parseSwimPlan(d.swimPlan, d.swim.program.weeks).days[date]
  const text = planFor(d, date).swim
  const [km, setKm] = useState(plan?.km && !plan.off ? String(plan.km) : '')
  const [name, setName] = useState(plan && !plan.off ? cleanName(plan.title).replace(/, if .*$/, '') : isReal(text) ? cleanName(text) : '')
  return (
    <form onSubmit={(e) => { e.preventDefault(); send({ kind: 'swim', km: num(km), session: name.trim() || 'Swim' }) }}>
      <Stepper label="Distance" unit="km" value={km} onChange={setKm} step={0.1} />
      <label className="mt-5 block font-semibold">Session<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Swim" className={`${box} mt-1.5 !text-base`} /></label>
      {shared}
      <SaveButton busy={busy} off={!(num(km) > 0 && num(km) < 30)} what="swim" />
    </form>
  )
}

function RunForm({ d, date, busy, shared, send }: FormProps) {
  const found = d.run.runs.find((r) => r.date === date && r.unsaved)
  const [km, setKm] = useState(found ? String(found.km) : '')
  const [min, setMin] = useState(found ? String(Math.floor(found.timeSec / 60)) : '')
  const [sec, setSec] = useState(found ? String(found.timeSec % 60).padStart(2, '0') : '')
  const [long, setLong] = useState(/^long/i.test(planFor(d, date).run ?? ''))
  const time = (num(min) || 0) * 60 + (num(sec) || 0)
  const pace = num(km) > 0 && time > 0 ? time / num(km) : 0
  return (
    <form onSubmit={(e) => { e.preventDefault(); send({ kind: 'run', km: num(km), timeSec: time, ...(long ? { long: true } : {}) }) }}>
      {found ? <p className="mb-4 text-foam">Filled in from Strava.</p> : !stravaReady() && <p className="mb-4 text-[15px] text-tile">Connect Strava in Settings and this fills itself in.</p>}
      <Stepper label="Distance" unit="km" value={km} onChange={setKm} step={0.1} />
      <fieldset className="mt-5">
        <legend className="font-semibold">Time</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-3">
          {([['min', min, setMin], ['sec', sec, setSec]] as const).map(([u, v, set]) => (
            <label key={u} className="relative"><input value={v} onChange={(e) => set(e.target.value.replace(/\D/g, ''))} inputMode="numeric" aria-label={u === 'min' ? 'Minutes' : 'Seconds'} className={`${box} num !h-16 !text-[26px]`} />
              <span className="pointer-events-none absolute inset-y-0 right-4 grid place-items-center text-tile">{u}</span></label>
          ))}
        </div>
      </fieldset>
      <p className="mt-2 h-6 text-foam" aria-live="polite">{pace > 120 && pace < 1200 && `${Math.floor(pace / 60)}:${String(Math.round(pace % 60)).padStart(2, '0')} per km`}</p>
      <button type="button" role="switch" aria-checked={long} onClick={() => setLong(!long)} className="mt-2 flex min-h-12 w-full items-center justify-between font-semibold">
        Long run<span className={`relative h-8 w-13 rounded-full transition-colors duration-200 ${long ? 'bg-yellow' : 'bg-float'}`}><i className={`absolute top-1 left-1 size-6 rounded-full bg-white transition-transform duration-200 ${long ? 'translate-x-5' : ''}`} /></span>
      </button>
      {shared}
      <SaveButton busy={busy} off={!(pace > 120 && pace < 1200)} what="run" />
    </form>
  )
}

// ---------- gym ----------

type SetDraft = { kg: string; reps: string }
type ExDraft = { name: string; hint: string; last: string; sets: SetDraft[] }

/** "15 kg, aim 15–20 all sets" on one line. */
function line(text: string): string {
  const { load, rest } = splitTarget(text)
  return !load ? rest : !rest ? load : /^[×(]/.test(rest) ? `${load} ${rest}` : `${load}, ${rest.charAt(0).toLowerCase()}${rest.slice(1)}`
}

const gymNames = (d: AppData) => Object.keys(d.gym.nextTargets).filter((k) => Array.isArray(d.gym.nextTargets[k]))

/** The planned session with its targets filled in, or any other one by name. */
function gymDraft(d: AppData, date: string, pick?: string): { name: string; list: ExDraft[] } {
  const plan = planFor(d, date).gym
  const key = pick ?? (isReal(plan) ? gymNames(d).find((k) => plan.toLowerCase().includes(k.toLowerCase())) : undefined)
  const list = ((key && d.gym.nextTargets[key]) as NextTarget[] || []).map((t): ExDraft => {
    const { load } = splitTarget(t.next)
    const kg = load?.match(/^[\d.]+/)?.[0] ?? ''
    const count = Number(t.next.match(/\b(\d)\s?(?:x\s?\d|sets)/)?.[1] ?? t.last.match(/\b(\d)x\d/)?.[1] ?? 3)
    return { name: t.exercise, hint: line(t.next), last: line(t.last), sets: Array.from({ length: Math.min(6, count || 3) }, () => ({ kg, reps: '' })) }
  })
  return { name: key ?? (isReal(plan) ? cleanName(plan) : 'Gym'), list }
}

function GymForm({ d, date, busy, shared, send }: FormProps) {
  const store = `comeback.draft.gym.${date}`
  // kept while you train, even if the phone closes the app
  const [draft, setDraft] = useState<{ name: string; list: ExDraft[] }>(() => {
    try { return JSON.parse(localStorage.getItem(store) || 'null') ?? gymDraft(d, date) } catch { return gymDraft(d, date) }
  })
  const [open, setOpen] = useState<number | null>(null)
  useEffect(() => localStorage.setItem(store, JSON.stringify(draft)), [store, draft])

  const filled = (e: ExDraft) => e.sets.filter((s) => num(s.reps) > 0)
  const count = draft.list.filter((e) => filled(e).length).length
  const change = (i: number, f: (e: ExDraft) => ExDraft) => setDraft((x) => ({ ...x, list: x.list.map((e, n) => (n === i ? f(e) : e)) }))
  const setSet = (i: number, n: number, patch: Partial<SetDraft>) => change(i, (e) => {
    const old = e.sets[n]
    return {
      ...e, sets: e.sets.map((s, k) => {
        if (k === n) return { ...s, ...patch }
        // a new weight carries over to the sets you haven't done yet
        return patch.kg != null && k > n && !s.reps && s.kg === old.kg ? { ...s, kg: patch.kg } : s
      }),
    }
  })
  const submit = () => {
    const exercises = draft.list.filter((e) => filled(e).length).map((e) => {
      const sets: GymSet[] = []
      for (const s of filled(e)) {
        const row = { kg: num(s.kg) >= 0 ? num(s.kg) : null, reps: Math.round(num(s.reps)) }
        const prev = sets[sets.length - 1]
        if (prev && prev.kg === row.kg && prev.reps === row.reps) prev.x = (prev.x ?? 1) + 1
        else sets.push(row)
      }
      return { name: e.name, sets }
    })
    send({ kind: 'gym', name: draft.name.trim() || 'Gym', exercises })
  }
  const others = Object.keys(d.gym.catalog).filter((n) => !draft.list.some((e) => e.name === n)).sort()
  const lifts = liftHistory(d)

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit() }}>
      <h3 className="font-semibold">Session</h3>
      <div role="group" aria-label="Session" className="mt-2 flex flex-wrap gap-2">
        {gymNames(d).map((n) => (
          <button key={n} type="button" aria-pressed={n === draft.name} disabled={count > 0 && n !== draft.name} onClick={() => { setDraft(gymDraft(d, date, n)); setOpen(null) }}
            className={`min-h-11 rounded-2xl px-4 text-[15px] font-semibold disabled:opacity-35 ${n === draft.name ? 'bg-white text-deep' : 'bg-float'}`}>{n}</button>
        ))}
      </div>
      <p className="mt-5 mb-1 text-[15px] text-tile">Tap an exercise and fill in the reps. Leave out what you skipped.</p>
      {draft.list.map((e, i) => {
        const done = filled(e)
        const timed = isTimed(e.name)
        return (
          <div key={e.name} className="border-t border-line">
            <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} className="flex min-h-15 w-full items-center justify-between gap-3 py-2 text-left">
              <span className="min-w-0"><span className="block font-semibold">{e.name}</span><span className="line-clamp-1 text-sm text-tile">{done.length ? done.map((s) => `${s.kg ? `${s.kg} × ` : ''}${s.reps}`).join(', ') : e.hint}</span></span>
              {done.length > 0 && <span className="shrink-0 font-bold tabular-nums">{done.length} {done.length === 1 ? 'set' : 'sets'}</span>}
            </button>
            {open === i && (
              <div className="pb-4">
                {e.last && <p className="mb-3 text-sm text-foam">Last: {e.last}</p>}
                {e.sets.map((s, n) => (
                  <div key={n} className="mb-2 grid grid-cols-[20px_1fr_1fr_64px] items-center gap-2">
                    <span className="text-center text-tile tabular-nums">{n + 1}</span>
                    <label className="relative"><input value={s.kg} onChange={(x) => setSet(i, n, { kg: x.target.value })} onFocus={(x) => x.target.select()} inputMode="decimal" aria-label={`Set ${n + 1} weight`} className={box} /><span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-sm text-tile">kg</span></label>
                    <label className="relative"><input value={s.reps} onChange={(x) => setSet(i, n, { reps: x.target.value.replace(/\D/g, '') })} onFocus={(x) => x.target.select()} inputMode="numeric" aria-label={`Set ${n + 1} ${timed ? 'seconds' : 'reps'}`} className={box} /><span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-sm text-tile">{timed ? 's' : 'reps'}</span></label>
                    {n > 0 && !s.reps && e.sets[n - 1].reps ? <button type="button" onClick={() => setSet(i, n, { ...e.sets[n - 1] })} className="h-13 rounded-2xl bg-float text-[15px] font-semibold">Same</button> : <span />}
                  </div>
                ))}
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => change(i, (x) => ({ ...x, sets: [...x.sets, { kg: x.sets[x.sets.length - 1]?.kg ?? '', reps: '' }] }))} className="min-h-11 flex-1 rounded-2xl bg-float font-semibold">Add set</button>
                  <button type="button" onClick={() => setOpen(i + 1 < draft.list.length ? i + 1 : null)} className="min-h-11 flex-1 rounded-2xl bg-float font-semibold">{i + 1 < draft.list.length ? 'Next exercise' : 'Done'}</button>
                </div>
              </div>
            )}
          </div>
        )
      })}
      <label className="relative mt-1 flex min-h-13 items-center border-t border-line font-semibold text-yellow">
        Add an exercise
        <select value="" onChange={(e) => {
          const name = e.target.value
          const p = lifts[name]?.at(-1)
          setDraft((x) => ({ ...x, list: [...x.list, { name, hint: '', last: p ? `${p.kg} kg × ${p.reps}` : '', sets: Array.from({ length: 3 }, () => ({ kg: p ? String(p.kg) : '', reps: '' })) }] }))
          setOpen(draft.list.length)
        }} aria-label="Add an exercise" className="absolute inset-0 w-full opacity-0">
          <option value="" disabled>Choose an exercise</option>
          {others.map((n) => <option key={n}>{n}</option>)}
        </select>
      </label>
      {shared}
      <SaveButton busy={busy} off={!count} what={count ? `${count} ${count === 1 ? 'exercise' : 'exercises'}` : 'session'} />
    </form>
  )
}

export const clearGymDraft = (date: string) => localStorage.removeItem(`comeback.draft.gym.${date}`)

// ---------- rating something that's already logged ----------

export function RateSheet({ d, kind, date, save, close, openSheet }: { d: AppData; kind: Kind; date: string; save: SaveFn; close: () => void; openSheet: (s: SheetId) => void }) {
  const list = loggedOn(d, kind, date).filter((s) => !s.unsaved)
  const [name, setName] = useState(list[list.length - 1]?.name ?? '')
  const cur = list.find((s) => s.name === name)
  const [effort, setEffort] = useState(cur?.effort)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const go = async () => {
    setBusy(true)
    const problem = await save({ kind: 'effort', of: kind, id: newId(), date, name, effort })
    setBusy(false)
    if (problem) setMsg(problem)
    else close()
  }
  if (!cur) return <Quiet>Nothing logged on this day.</Quiet>
  return (
    <>
      {list.length > 1 ? <Segmented label="Session" value={name} onChange={(n) => { setName(n); setEffort(list.find((s) => s.name === n)?.effort) }} options={list.map((s) => ({ id: s.name, label: s.name }))} /> : <p className="text-foam">{name}</p>}
      <div className="mt-4"><EffortSlider value={effort} onChange={setEffort} /></div>
      {msg && <p role="status" className="mt-4 text-foam">{msg}</p>}
      <div className="mt-6"><Button tone="main" onClick={go} disabled={busy || !effort || effort === cur.effort}>{busy ? 'Saving' : 'Save effort'}</Button></div>
      <Section><div className="mt-3"><Button onClick={() => openSheet(`log:${kind}:${date}`)}>Log another {WORD[kind]}</Button></div></Section>
    </>
  )
}
