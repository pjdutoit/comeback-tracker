import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppData } from './lib/types'
import { clearAll, getCached, getConfig, sync } from './lib/github'
import { Header } from './components/ui'
import Setup from './screens/Setup'
import Today from './screens/Today'
import Gym from './screens/Gym'
import Swim from './screens/Swim'
import Run from './screens/Run'
import Progress from './screens/Progress'

type Tab = 'today' | 'gym' | 'swim' | 'run' | 'progress'

const TABS: { id: Tab; label: string; kicker: string; title: string; color: string; icon: string }[] = [
  { id: 'today', label: 'Fuel', kicker: 'Nutrition', title: 'Fuel', color: '#c6f432', icon: 'M12 2c3 4 6 7 6 11a6 6 0 1 1-12 0c0-2 1-4 2-5 0 2 1 3 2 3 0-3 1-6 2-9z' },
  { id: 'gym', label: 'Gym', kicker: 'Strength', title: 'Gym', color: '#ff5a36', icon: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12' },
  { id: 'swim', label: 'Swim', kicker: 'Swimming', title: 'Swim', color: '#22d3ee', icon: 'M2 16c2 0 2-1.5 4-1.5S8 16 10 16s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5M2 20c2 0 2-1.5 4-1.5S8 20 10 20s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5M9 11l3-5 4 3' },
  { id: 'run', label: 'Run', kicker: 'Running', title: 'Run', color: '#ffb020', icon: 'M13 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0M5 21l4-6 3 2 1-5 4 3h3M9 9l3-2 3 3' },
  { id: 'progress', label: 'Progress', kicker: 'Body', title: 'Progress', color: '#a78bfa', icon: 'M3 20h18M6 16l4-5 3 3 5-7' },
]

export default function App() {
  const [data, setData] = useState<AppData | null>(() => (getConfig() ? getCached() : null))
  const [connected, setConnected] = useState(() => !!getConfig())
  const [tab, setTab] = useState<Tab>(() => (localStorage.getItem('comeback.tab') as Tab) || 'today')
  const [syncing, setSyncing] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  const refresh = useCallback(async () => {
    const cfg = getConfig()
    if (!cfg) return
    setSyncing(true)
    setErr(null)
    try {
      setData(await sync(cfg))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setSyncing(false)
    }
  }, [])

  // sync on open and whenever the app comes back to the foreground
  useEffect(() => {
    if (!connected) return
    refresh()
    const onVis = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [connected, refresh])

  useEffect(() => {
    localStorage.setItem('comeback.tab', tab)
    window.scrollTo({ top: 0 })
  }, [tab])

  if (!connected) return <Setup onDone={(d) => { setData(d); setConnected(true) }} />

  const t = TABS.find((x) => x.id === tab)!
  const synced = data ? new Date(data.syncedAt) : null

  return (
    <div ref={scroller} className="mx-auto min-h-dvh max-w-[520px] pb-28">
      <Header
        kicker={t.kicker} title={t.title} accent={t.color}
        right={
          <button onClick={refresh} onDoubleClick={() => { if (confirm('Disconnect and forget the key on this device?')) { clearAll(); location.reload() } }}
            className="flex items-center gap-1.5 rounded-full bg-panel-2 px-3 py-1.5 text-[11px] font-semibold text-mute">
            <span className={`size-1.5 rounded-full ${err ? 'bg-red-400' : syncing ? 'animate-pulse bg-fuel' : 'bg-fuel'}`} />
            {syncing ? 'Syncing' : err ? 'Offline' : synced ? synced.toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' }) : 'Sync'}
          </button>
        }
      />

      {err && <div className="mx-4 mb-3 rounded-xl bg-[#2a1616] px-3 py-2 text-xs text-red-300">{err}{data && ' Showing the last synced data.'}</div>}

      {data ? (
        <main key={tab}>
          {tab === 'today' && <Today d={data} />}
          {tab === 'gym' && <Gym d={data} />}
          {tab === 'swim' && <Swim d={data} />}
          {tab === 'run' && <Run d={data} />}
          {tab === 'progress' && <Progress d={data} />}
        </main>
      ) : (
        <div className="px-4 pt-20 text-center text-sm text-mute">{syncing ? 'Loading your data…' : 'No data yet.'}</div>
      )}

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-10 border-t border-line bg-ink/85 backdrop-blur-xl">
        <div className="mx-auto grid max-w-[520px] grid-cols-5 px-2 pt-2">
          {TABS.map((x) => {
            const on = x.id === tab
            return (
              <button key={x.id} onClick={() => setTab(x.id)} className="flex flex-col items-center gap-1 py-1">
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke={on ? x.color : '#5d6475'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                  style={on ? { filter: `drop-shadow(0 0 6px ${x.color})` } : undefined}>
                  <path d={x.icon} />
                </svg>
                <span className="text-[10px] font-bold tracking-wide" style={{ color: on ? x.color : '#5d6475' }}>{x.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
