import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { AppData } from './lib/types'
import { today } from './lib/calc'
import { clearAll, getCached, getConfig, saveCache, sync } from './lib/github'
import { apply, flush, getOutbox, queue, ReadOnlyKey, type Entry, type Kind } from './lib/entries'
import { usePager } from './lib/gestures'
import { mergeStrava } from './lib/running'
import { cachedRuns, finishConnect, forgetStrava, getStrava, syncStrava, takeCallback } from './lib/strava'
import { markBestsSeen, unseenBests, type Best } from './lib/insights'
import { Sheet } from './components/ui'
import Setup from './screens/Setup'
import Today, { useDay } from './screens/Today'
import Gym from './screens/Gym'
import Swim, { EventSheet } from './screens/Swim'
import Run from './screens/Run'
import Body from './screens/Body'
import { clearGymDraft, LogSheet, ProgramSheet, RateSheet } from './screens/Log'
import { CodePage, NewBest, RecapSheet, SettingsSheet, StravaSheet } from './screens/Sheets'

type Tab = 'today' | 'gym' | 'swim' | 'run' | 'body'
export type SheetId = 'settings' | 'strava' | `recap:${string}` | `event:${string}` | `program:${string}` | `log:${Kind}:${string}` | `rate:${Kind}:${string}`

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'today', label: 'Today', icon: 'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400' },
  { id: 'gym', label: 'Gym', icon: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12' },
  { id: 'swim', label: 'Swim', icon: 'M2 17c2.500 0 2.500-1.600 5-1.600S9.500 17 12 17s2.500-1.600 5-1.600S19.500 17 22 17M5 12.500l6-5 5 4.500M16.200 8.500a1.800 1.800 0 1 0 3.600 0 1.800 1.800 0 1 0-3.600 0' },
  { id: 'run', label: 'Run', icon: 'M5 21 9 3M19 21 15 3M12 4v3M12 10.500v3M12 17v3' },
  { id: 'body', label: 'Body', icon: 'M4 18 9 12l4 3 7-9' },
]

// set when Strava has just sent the browser back here
const callback = takeCallback()
const ownCallback = !!callback?.code && callback.state === getStrava()?.state

const savedTab = (): Tab => {
  const t = localStorage.getItem('comeback.tab')
  return TABS.find((x) => x.id === t)?.id ?? 'today'
}

export default function App() {
  const [base, setBase] = useState<AppData | null>(() => (getConfig() ? getCached() : null))
  const [box, setBox] = useState(getOutbox)
  const [strava, setStrava] = useState(cachedRuns)
  // what's on screen: the repo's data, plus entries still waiting to be saved, plus Strava
  const data = useMemo(() => base && mergeStrava(box.reduce((d, e) => apply(d, e), base), strava), [base, box, strava])
  const [live, setLive] = useState(false)
  const [readOnly, setReadOnly] = useState(false)
  const [peek, setPeek] = useState<{ tab: Tab; side: 1 | -1; top: number } | null>(null)
  const track = useRef<HTMLDivElement>(null)
  const [connected, setConnected] = useState(() => !!getConfig())
  const [tab, setTab] = useState<Tab>(savedTab)
  const [date, setDate] = useDay()
  const [syncing, setSyncing] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [best, setBest] = useState<Best[]>([])
  const [sheet, setSheet] = useState<{ id: SheetId; open: boolean; instant: boolean } | null>(null)
  const [scrolled, setScrolled] = useState(false)
  const scrolls = useRef<Partial<Record<Tab, number>>>({})
  const busy = useRef(false)

  /** Sends what's waiting, and keeps showing it while GitHub catches up. */
  const send = useCallback(async (cfg: NonNullable<ReturnType<typeof getConfig>>) => {
    try {
      const saved = await flush(cfg)
      setReadOnly(false)
      return saved
    } catch (e) {
      if (e instanceof ReadOnlyKey) setReadOnly(true)
      throw e
    }
  }, [])

  const refresh = useCallback(async () => {
    const cfg = getConfig()
    if (!cfg || busy.current) return
    busy.current = true
    setSyncing(true)
    try {
      const saved = await send(cfg).catch(() => [] as Entry[])
      const fresh = saved.reduce((d, e) => apply(d, e), await sync(cfg))
      setBase(fresh)
      setBox(getOutbox())
      setErr(null)
      try {
        if (ownCallback && getStrava()?.state) await finishConnect(callback!.code!)
        setStrava(await syncStrava())
      } catch (e) {
        setStrava(cachedRuns())
        setErr(e instanceof TypeError ? "Couldn't reach Strava." : (e as Error).message)
      }
      setLive(true)
    } catch (e) {
      // fetch throws a TypeError when it can't connect at all
      setErr(!navigator.onLine ? "You're offline." : e instanceof TypeError ? "Couldn't reach GitHub." : (e as Error).message)
    } finally {
      busy.current = false
      setSyncing(false)
    }
  }, [send])

  /** Saves something logged in the app. Returns a message when it could only be kept on the phone. */
  const save = async (e: Entry): Promise<string | null> => {
    queue(e)
    setBox(getOutbox())
    if (e.kind === 'gym') clearGymDraft(e.date)
    const cfg = getConfig()
    if (!cfg) return null
    try {
      const saved = await send(cfg)
      setBase((b) => { const n = b && saved.reduce((d, x) => apply(d, x), b); if (n) saveCache(n); return n })
      setBox(getOutbox())
      return null
    } catch (x) {
      return x instanceof ReadOnlyKey
        ? 'Your key can read but not save yet. Open Settings to see how to change that. This entry goes through as soon as you have.'
        : 'There was no connection, so it will be sent the next time you open the app with signal.'
    }
  }

  // a new best plays once, whether it came from a sync, from Strava or from logging it here
  useEffect(() => {
    if (!data || !live) return
    const news = unseenBests(data, today())
    markBestsSeen(data)
    if (news.length) setBest(news)
  }, [data, live])

  // sync on open and whenever the app comes back to the foreground
  useEffect(() => {
    if (!connected) return
    refresh()
    const onVis = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [connected, refresh])

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 120)
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  // Sheets live in the browser history, so the iPhone's edge swipe closes them.
  useEffect(() => {
    if (history.state?.sheet) history.replaceState(null, '')
    const pop = (e: PopStateEvent) => {
      const id = e.state?.sheet as SheetId | undefined
      setSheet((s) => (id ? { id, open: true, instant: false } : s && { ...s, open: false, instant: !!e.hasUAVisualTransition }))
    }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])
  // going from one sheet to another replaces it, so one back swipe always closes
  const openSheet = (id: SheetId) => { history[history.state?.sheet ? 'replaceState' : 'pushState']({ sheet: id }, ''); setSheet({ id, open: true, instant: false }) }
  const closeSheet = () => { if (history.state?.sheet) history.back() }

  // each tab keeps its own scroll position
  useLayoutEffect(() => {
    localStorage.setItem('comeback.tab', tab)
    window.scrollTo({ top: scrolls.current[tab] ?? 0, behavior: 'instant' })
  }, [tab])
  const go = (next: Tab, then?: () => void) => {
    if (next === tab) return window.scrollTo({ top: 0, behavior: 'smooth' })
    scrolls.current[tab] = window.scrollY
    // a tap wins over a swipe that is still moving
    const el = track.current
    if (el) { el.getAnimations().forEach((a) => a.cancel()); el.style.transform = '' }
    const update = () => flushSync(() => { setPeek(null); setTab(next); then?.() })
    // a second tap starts a new transition, which ends the running one straight away
    if (document.startViewTransition) document.startViewTransition(update).finished.catch(() => {})
    else update()
  }
  const neighbour = (n: 1 | -1) => TABS[TABS.findIndex((x) => x.id === tab) + n]?.id
  usePager(track, {
    can: (n) => !!neighbour(n),
    peek: (n) => flushSync(() => { const t = n && neighbour(n); setPeek(t ? { tab: t, side: n!, top: window.scrollY - (scrolls.current[t] ?? 0) } : null) }),
    settle: (n) => { const t = neighbour(n); scrolls.current[tab] = window.scrollY; if (t) flushSync(() => { setPeek(null); setTab(t) }) },
  }, !!data && connected)

  const openDay = (x: string) => { scrolls.current.today = 0; go('today', () => setDate(x)) }

  if (callback && !ownCallback) return <CodePage code={callback.code} />
  if (!connected) return <Setup onDone={(d) => { setBase(d); markBestsSeen(d); setConnected(true) }} />

  const id = sheet?.id
  const [what, arg = '', when = ''] = id?.split(':') ?? []
  const page = (t: Tab, d: AppData) => ({
    today: () => <Today d={d} date={date} setDate={setDate} openSheet={openSheet} />,
    gym: () => <Gym d={d} openSheet={openSheet} />,
    swim: () => <Swim d={d} openSheet={openSheet} />,
    run: () => <Run d={d} openSheet={openSheet} />,
    body: () => <Body d={d} openSheet={openSheet} openDay={openDay} />,
  })[t]()
  const sheetTitle = { settings: 'Settings', strava: 'Strava', recap: 'Weekly recap', event: arg, program: 'Swim program', log: arg === 'gym' ? 'Log a session' : `Log a ${arg}`, rate: 'Rate the effort' }[what ?? ''] ?? ''
  return (
    <div className="mx-auto min-h-dvh max-w-[520px] pb-32">
      <div className={`statusbar ${scrolled ? 'on' : ''}`} />
      <div className="absolute inset-x-0 z-10 mx-auto flex max-w-[520px] justify-end px-3" style={{ top: 'calc(env(safe-area-inset-top) + 8px)' }}>
        <button onClick={() => openSheet('settings')} aria-label={err ? 'Settings, sync problem' : 'Settings'} className="relative grid size-11 place-items-center rounded-full">
          <svg viewBox="0 0 24 24" className={`size-6 ${syncing ? 'spin' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {syncing ? <path d="M20 12a8 8 0 1 1-2.500-5.800M20 3v4.500h-4.500" /> : <path d="M4 7h9M19 7h1M4 17h1M11 17h9M13 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M5 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0" />}
          </svg>
          {err && <span className="absolute top-1.5 right-1.5 size-3 rounded-full border-2 border-deep bg-red" />}
        </button>
      </div>

      {data ? (
        <main className="overflow-x-clip">
          <div ref={track} className="relative">
            {TABS.filter((x) => x.id === tab || x.id === peek?.tab).map((x) => {
              const here = x.id === tab
              return (
                <div key={x.id} inert={!here} className={here ? '' : 'absolute w-full'} style={here ? undefined : { left: `${peek!.side * 100}%`, top: peek!.top }}>
                  {page(x.id, data)}
                </div>
              )
            })}
          </div>
          {err && <p role="status" className="mx-6 mt-8 text-[15px] text-foam">{err} Showing what was synced last.</p>}
        </main>
      ) : <Loading err={syncing ? null : err} retry={refresh} />}

      <nav aria-label="Tabs" className="tabbar fixed inset-x-0 bottom-0 z-10 bg-deep">
        <div className="mx-auto grid max-w-[520px] grid-cols-5 px-2 pt-1.5">
          {TABS.map((x) => {
            const on = x.id === tab
            return (
              <button key={x.id} onClick={() => go(x.id)} aria-current={on ? 'page' : undefined} className={`flex min-h-13 flex-col items-center justify-center gap-0.5 text-[13px] ${on ? 'font-bold text-white' : 'font-medium text-[#8db4be]'}`}>
                <svg viewBox="0 0 24 24" className="size-[26px]" fill="none" stroke={on ? '#ffc93c' : 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={x.icon} /></svg>
                {x.label}
              </button>
            )
          })}
        </div>
      </nav>

      {data && (
        <Sheet open={!!sheet?.open} instant={!!sheet?.instant} onClose={closeSheet} title={sheetTitle}>
          {id === 'settings' && <SettingsSheet key={String(sheet?.open)} syncedAt={data.syncedAt} syncing={syncing} err={err} waiting={box.length} readOnly={readOnly} onSync={refresh} onStrava={() => openSheet('strava')} onDisconnect={() => { clearAll(); forgetStrava(); location.reload() }} />}
          {id === 'strava' && <StravaSheet onDone={() => { setStrava(cachedRuns()); refresh() }} close={closeSheet} />}
          {what === 'program' && <ProgramSheet key={id} d={data} start={arg} openSheet={openSheet} />}
          {what === 'log' && <LogSheet key={`${id}${sheet?.open}`} d={data} kind={arg as Kind} date={when} save={save} close={closeSheet} />}
          {what === 'rate' && <RateSheet key={`${id}${sheet?.open}`} d={data} kind={arg as Kind} date={when} save={save} close={closeSheet} openSheet={openSheet} />}
          {what === 'recap' && <RecapSheet key={id} d={data} start={arg} />}
          {what === 'event' && <EventSheet d={data} name={arg} />}
        </Sheet>
      )}
      {/* waits for an open sheet to close, so it never covers a message */}
      {best.length > 0 && !sheet?.open && <NewBest list={best} onClose={() => setBest([])} />}
    </div>
  )
}

/** First load only. After that the last synced data shows straight away. */
function Loading({ err, retry }: { err: string | null; retry: () => void }) {
  if (err)
    return (
      <div className="px-6 pt-[30vh]">
        <h1 className="title">Couldn't load your data</h1>
        <p className="mt-3 text-foam">{err}</p>
        <button onClick={retry} className="mt-6 min-h-12 w-full rounded-2xl bg-white font-bold text-deep">Try again</button>
      </div>
    )
  return (
    <div className="px-6" role="status" aria-label="Loading your data" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 150px)' }}>
      <div className="skeleton h-4 w-40" /><div className="skeleton mt-3 h-10 w-64" /><div className="skeleton mt-14 h-14 w-52" />
      <div className="skeleton mt-4 h-5" />
      <div className="mt-8 grid grid-cols-3 gap-4">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14" />)}</div>
      {[0, 1, 2].map((i) => <div key={i} className="skeleton mt-6 h-10" />)}
    </div>
  )
}
