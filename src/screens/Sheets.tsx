import { useEffect, useRef, useState } from 'react'
import type { AppData } from '../lib/types'
import { addDays, firstDay, fmtDate, fmtInt, mondayOf, today } from '../lib/calc'
import { getConfig } from '../lib/github'
import { recap, type Best } from '../lib/insights'
import { Button, Quiet, Row, Section } from '../components/ui'

// ---------- weekly recap ----------

const vs = (now: number, before: number, unit: string) =>
  !before ? 'None the week before' : now === before ? 'Same as the week before' : `${before}${unit} the week before`

export function RecapSheet({ d, start }: { d: AppData; start: string }) {
  const now = today()
  const [monday, setMonday] = useState(start)
  const r = recap(d, monday, now)
  const older = addDays(monday, -1) >= firstDay(d)
  const newer = addDays(monday, 7) <= now
  const line = (title: string, value: string, sub: string) => <Row title={title} sub={sub} right={<span className="num text-2xl">{value}</span>} />
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
  return (
    <>
      <div className="-mx-3 flex items-center justify-between">
        <Arrow dir={-1} on={older} go={() => setMonday(addDays(monday, -7))} />
        <span className="font-semibold">{fmtDate(r.monday, { day: 'numeric', month: 'long' })} to {fmtDate(r.sunday, { day: 'numeric', month: 'long' })}</span>
        <Arrow dir={1} on={newer} go={() => setMonday(addDays(monday, 7))} />
      </div>

      <p className="title mt-3">{r.active} training {r.active === 1 ? 'day' : 'days'}{r.current && r.daysLeft > 0 ? ' so far' : ''}</p>
      <div className="mt-4 grid grid-cols-7 gap-[3px]" role="img" aria-label={`${r.active} trained, ${r.missed} missed`}>
        {r.status.map((s) => (
          <span key={s.date} className="text-center text-[13px] text-tile">
            <span className={`mb-1 block h-9 rounded-lg ${s.n ? 'bg-white' : s.missed ? 'border-2 border-red' : 'bg-float'}`} />
            {fmtDate(s.date, { weekday: 'short' })}
          </span>
        ))}
      </div>

      <Section title="Training">
        {line('Swim', `${r.now.swimKm} km`, `${count(r.now.swims, 'swim')}. ${vs(r.now.swimKm, r.before.swimKm, ' km')}`)}
        {line('Gym', `${r.now.sets} sets`, `${count(r.now.gyms, 'session')}. ${vs(r.now.sets, r.before.sets, ' sets')}`)}
        {line('Run', `${r.now.runKm} km`, `${count(r.now.runs, 'run')}. ${vs(r.now.runKm, r.before.runKm, ' km')}`)}
      </Section>

      <Section title="Food and weight">
        {r.food.n ? (
          <>
            {line('Calories a day', fmtInt(r.food.kcal), `Target ${fmtInt(r.food.target)}, over ${count(r.food.n, 'logged day')}`)}
            {line('Protein', `${r.food.proteinHits} of ${r.food.n}`, 'Days on target')}
          </>
        ) : <Quiet>No full days of food logged this week.</Quiet>}
        {r.weight && line('Weight trend', `${r.weight.to.toFixed(1)} kg`, r.weight.diff ? `${Math.abs(r.weight.diff)} kg ${r.weight.diff > 0 ? 'up' : 'down'} on the week before` : 'Same as the week before')}
      </Section>

      <Section title={r.bests.length ? count(r.bests.length, 'new best') : 'New bests'}>
        {r.bests.length ? r.bests.map((b) => <Row key={b.id} title={b.title} sub={`Was ${b.was}`} right={<span className="font-bold tabular-nums">{b.value}</span>} />) : <Quiet>None this week.</Quiet>}
      </Section>

      {r.ahead.length > 0 && monday >= addDays(mondayOf(now), -7) && (
        <Section title={r.current ? 'Next week' : 'This week'}>{r.ahead.map((a) => <Row key={a.title + a.text} title={a.title} sub={a.text} />)}</Section>
      )}
    </>
  )
}

const Arrow = ({ dir, on, go }: { dir: 1 | -1; on: boolean; go: () => void }) => (
  <button onClick={go} disabled={!on} aria-label={dir < 0 ? 'Week before' : 'Week after'} className="grid size-11 place-items-center disabled:opacity-25">
    <svg viewBox="0 0 20 20" className="size-5" aria-hidden><path d={dir < 0 ? 'M12.500 4l-6 6 6 6' : 'M7.500 4l6 6-6 6'} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </button>
)

// ---------- settings ----------

export function SettingsSheet({ syncedAt, syncing, err, onSync, onDisconnect }: { syncedAt?: string; syncing: boolean; err: string | null; onSync: () => void; onDisconnect: () => void }) {
  const [sure, setSure] = useState(false)
  const at = syncedAt ? new Date(syncedAt) : null
  return (
    <>
      <Row title="Last synced" sub={err ?? 'Syncs by itself every time you open the app.'}
        right={<span className="font-bold tabular-nums">{at ? at.toLocaleString('en-ZA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Never'}</span>} />
      <div className="mt-2 mb-4"><Button tone="main" onClick={onSync} disabled={syncing}>{syncing ? 'Syncing' : 'Sync now'}</Button></div>
      <Row title="Data repo" sub="Read-only. This app never changes your data." right={<span className="text-[15px] break-all text-foam">{getConfig()?.repo}</span>} />
      <Section title="Disconnect">
        <p className="mb-3 text-[15px] text-tile">Removes the key and saved data from this phone. Your repo stays as it is. You'll need the key to connect again.</p>
        {sure ? (
          <div className="grid grid-cols-2 gap-3">
            <Button onClick={() => setSure(false)}>Keep connected</Button>
            <Button tone="danger" onClick={onDisconnect}>Disconnect</Button>
          </div>
        ) : <Button onClick={() => setSure(true)}>Disconnect this phone</Button>}
      </Section>
      <p className="mt-8 text-sm text-tile">Photos from Unsplash, including work by Markus Spiske, John Towner, Maria Teneva and Alex Saks.</p>
    </>
  )
}

// ---------- new best ----------

/** Plays once per new best: a swimmer crosses the lane, touches the wall, and the number lands. */
export function NewBest({ list, onClose }: { list: Best[]; onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!dlg.current!.open) dlg.current!.showModal(); dlg.current!.focus() }, [])
  const [top, ...rest] = list
  return (
    <dialog ref={dlg} tabIndex={-1} className="best" aria-label="New best" onClick={onClose} onCancel={onClose}>
      <div className="mx-auto flex h-full max-w-[520px] flex-col justify-center px-6">
        <div className="relative mb-10 h-10" aria-hidden>
          <span className="absolute top-[18px] right-0 left-0 h-1 bg-[#06303f]" />
          <span className="absolute inset-y-0 right-7 left-4"><span className="swimmer absolute top-1 size-8 -translate-x-1/2 rounded-full bg-yellow" /></span>
          <span className="wall absolute inset-y-0 right-0 w-2 bg-white" />
        </div>
        <div className="late">
          <p className="text-lg font-medium text-foam">New best</p>
          <p className="title mt-1">{top.title}</p>
          <p className="num mt-4 text-[52px]">{top.value}</p>
          <p className="mt-3 text-lg text-foam">Was {top.was}.</p>
          {rest.length > 0 && (
            <div className="mt-8">{rest.slice(0, 4).map((b) => <Row key={b.id} title={b.title} sub={`Was ${b.was}`} right={<span className="font-bold tabular-nums">{b.value}</span>} />)}</div>
          )}
          {rest.length > 4 && <Quiet>And {rest.length - 4} more in the weekly recap.</Quiet>}
          <div className="mt-10"><Button tone="main">Keep going</Button></div>
        </div>
      </div>
    </dialog>
  )
}
