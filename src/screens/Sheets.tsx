import { useEffect, useRef, useState } from 'react'
import type { AppData } from '../lib/types'
import { addDays, firstDay, fmtDate, fmtDur, fmtInt, mondayOf, today } from '../lib/calc'
import { getConfig } from '../lib/github'
import { recap, type Best } from '../lib/insights'
import { authUrl, cachedRuns, callbackDomain, finishConnect, forgetStrava, getStrava, stravaReady } from '../lib/strava'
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
        {line('Run', `${r.now.runKm} km`, `${count(r.now.runs, 'run')}, ${fmtDur(r.now.runSec)}. ${vs(r.now.runKm, r.before.runKm, ' km')}`)}
        {r.now.efforts.length > 0 && line('Effort', (r.now.efforts.reduce((a, b) => a + b, 0) / r.now.efforts.length).toFixed(1), `Average of ${count(r.now.efforts.length, 'rated session')}, out of 10`)}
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

export function SettingsSheet({ syncedAt, syncing, err, waiting, readOnly, onSync, onStrava, onDisconnect }: {
  syncedAt?: string; syncing: boolean; err: string | null; waiting: number; readOnly: boolean; onSync: () => void; onStrava: () => void; onDisconnect: () => void
}) {
  const [sure, setSure] = useState(false)
  const at = syncedAt ? new Date(syncedAt) : null
  return (
    <>
      <Row title="Last synced" sub={err ?? 'Syncs by itself every time you open the app.'}
        right={<span className="font-bold tabular-nums">{at ? at.toLocaleString('en-ZA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Never'}</span>} />
      <div className="mt-2 mb-4"><Button tone="main" onClick={onSync} disabled={syncing}>{syncing ? 'Syncing' : 'Sync now'}</Button></div>
      {waiting > 0 && <Row title={`${waiting} waiting to be saved`} sub={readOnly ? 'Your key can only read. See below.' : 'Sent on the next sync with signal.'} />}
      {readOnly && <WriteAccess />}
      <Row title="Strava" sub={stravaReady() ? `${cachedRuns().length} runs` : 'Brings in your runs and best efforts'} right={<button onClick={onStrava} className="min-h-11 px-1 font-semibold text-yellow">{stravaReady() ? 'Manage' : 'Connect'}</button>} />
      <Row title="Data repo" sub="The app only changes it when you log something." right={<span className="text-[15px] break-all text-foam">{getConfig()?.repo}</span>} />
      <Section title="Disconnect">
        <p className="mb-3 text-[15px] text-tile">Removes the keys and saved data from this phone. Your repo stays as it is. You'll need the key to connect again.</p>
        {sure ? (
          <div className="grid grid-cols-2 gap-3">
            <Button onClick={() => setSure(false)}>Keep connected</Button>
            <Button tone="danger" onClick={onDisconnect}>Disconnect</Button>
          </div>
        ) : <Button onClick={() => setSure(true)}>Disconnect this phone</Button>}
      </Section>
      <p className="mt-8 text-sm text-tile">Photos from Unsplash, including work by Markus Spiske, John Towner, Maria Teneva and Alex Saks. Run data powered by Strava.</p>
    </>
  )
}

/** How to let the key save. Editing a key keeps the same key, so nothing has to be typed in again. */
export function WriteAccess() {
  return (
    <div className="my-2 rounded-2xl bg-deep p-5 text-[15px] text-foam">
      <h3 className="h2 text-white">Let the app save</h3>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5">
        <li>Open <a className="font-semibold text-yellow" href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noreferrer">your keys on GitHub</a> and tap the one for this app.</li>
        <li>Tap Edit. Under Repository permissions, set Contents to <b>Read and write</b>.</li>
        <li>Save. The key stays the same, so come back here and tap Sync now.</li>
      </ol>
    </div>
  )
}

// ---------- strava ----------

const input = 'mt-1.5 h-13 w-full rounded-2xl border-2 border-line bg-deep px-4 text-base outline-none placeholder:text-tile/70 focus:border-yellow'

export function StravaSheet({ onDone, close }: { onDone: () => void; close: () => void }) {
  const old = getStrava()
  const [id, setId] = useState(old?.clientId ?? '')
  const [secret, setSecret] = useState(old?.clientSecret ?? '')
  const [asked, setAsked] = useState(!!old?.state)
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const finish = async () => {
    setBusy(true)
    try { await finishConnect(code); onDone(); close() } catch (e) { setMsg(e instanceof TypeError ? "Couldn't reach Strava." : (e as Error).message) } finally { setBusy(false) }
  }
  if (stravaReady())
    return (
      <>
        <p className="text-foam">Connected. New runs come in every time you open the app.</p>
        <div className="mt-6"><Button onClick={() => { forgetStrava(); onDone(); close() }}>Disconnect Strava</Button></div>
      </>
    )
  return (
    <>
      <p className="text-foam">A one-time setup of about three minutes. Your keys stay on this phone.</p>
      <Section title="1. Make your Strava key">
        <p className="text-[15px] text-foam">Open <a className="font-semibold text-yellow" href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer">strava.com/settings/api</a> and create an app. Any name and website work. Under Authorization Callback Domain put:</p>
        <p className="mt-2 rounded-xl bg-deep px-4 py-3 font-semibold select-all">{callbackDomain()}</p>
      </Section>
      <Section title="2. Copy two things from that page">
        <label className="block font-semibold">Client ID<input className={input} inputMode="numeric" value={id} onChange={(e) => setId(e.target.value.trim())} /></label>
        <label className="mt-4 block font-semibold">Client secret<input className={input} type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value.trim())} /></label>
      </Section>
      <Section title="3. Allow access">
        <Button tone="main" disabled={!/^\d+$/.test(id) || secret.length < 20} onClick={() => { window.open(authUrl(id, secret), '_blank'); setAsked(true) }}>Open Strava</Button>
        {asked && (
          <>
            <label className="mt-5 block font-semibold">Code<input className={input} value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="off" autoCorrect="off" placeholder="Paste the code you got back" /></label>
            <div className="mt-3"><Button tone="main" disabled={busy || !code.trim()} onClick={finish}>{busy ? 'Connecting' : 'Finish'}</Button></div>
          </>
        )}
        {msg && <p role="alert" className="mt-3 rounded-2xl bg-red px-4 py-3 font-medium text-deep">{msg}</p>}
      </Section>
    </>
  )
}

/** Where Strava sends you back when that opened in a separate browser window: shows the code to carry over. */
export function CodePage({ code }: { code: string | null }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="mx-auto flex min-h-dvh max-w-[520px] flex-col justify-center px-6">
      <h1 className="title">{code ? 'Strava said yes' : 'Strava access was declined'}</h1>
      <p className="mt-3 text-foam">{code ? 'Copy this code, go back to the app and paste it under step 3.' : 'Go back to the app and try again. Leave the activity box ticked.'}</p>
      {code && (
        <>
          <p className="mt-6 rounded-2xl bg-basin px-4 py-4 font-semibold break-all select-all">{code}</p>
          <div className="mt-4"><Button tone="main" onClick={() => navigator.clipboard.writeText(code).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy code'}</Button></div>
        </>
      )}
    </div>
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
