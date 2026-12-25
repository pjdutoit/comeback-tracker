import { useState } from 'react'
import { saveConfig, sync } from '../lib/github'
import type { AppData } from '../lib/types'
import { Rope } from '../components/ui'

const field = 'mt-1.5 w-full rounded-2xl border-2 border-line bg-basin px-4 py-3.5 text-base outline-none placeholder:text-tile focus:border-yellow'

export default function Setup({ onDone }: { onDone: (d: AppData) => void }) {
  const [repo, setRepo] = useState('')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function connect(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    const cfg = { repo: repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, ''), token: token.trim() }
    try {
      const data = await sync(cfg)
      saveConfig(cfg)
      onDone(data)
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-[520px] flex-col justify-center px-6 py-12">
      <div className="mb-8"><Rope value={0.8} max={1} n={16} end={4} label="Comeback" /></div>
      <h1 className="title">Comeback</h1>
      <p className="mt-3 text-foam">
        A private tracker. Connect it to your data repo with a GitHub key. The key stays on this device.
      </p>

      <form onSubmit={connect} className="mt-8 space-y-4">
        <label className="block">
          <span className="font-semibold">Repository</span>
          <input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="owner/repo" autoCapitalize="off" autoCorrect="off" spellCheck={false} className={field} />
        </label>
        <label className="block">
          <span className="font-semibold">GitHub key</span>
          <input value={token} onChange={(e) => setToken(e.target.value)} type="password" placeholder="github_pat_…" autoCapitalize="off" autoCorrect="off" spellCheck={false} className={field} />
        </label>
        {err && <div role="alert" className="rounded-2xl bg-red px-4 py-3 font-medium text-deep">{err}</div>}
        <button disabled={busy || !repo || !token} className="min-h-13 w-full rounded-2xl bg-white font-bold text-deep disabled:opacity-40">
          {busy ? 'Connecting' : 'Connect'}
        </button>
      </form>

      <details className="mt-6 text-[15px] text-tile">
        <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-white">How to make the key</summary>
        <ol className="mt-1 list-decimal space-y-1.5 pl-5">
          <li>On GitHub, open Settings, Developer settings, Fine-grained tokens, then Generate new token.</li>
          <li>Under Repository access, choose <b>Only select repositories</b> and pick your data repo.</li>
          <li>Under Repository permissions, set <b>Contents</b> to <b>Read and write</b> to log from the app, or Read-only to just look. Nothing else.</li>
          <li>Set an expiry, generate it, and paste it here.</li>
        </ol>
      </details>
    </div>
  )
}
