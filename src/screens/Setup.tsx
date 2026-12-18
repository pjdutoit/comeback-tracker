import { useState } from 'react'
import { saveConfig, sync } from '../lib/github'
import type { AppData } from '../lib/types'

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
    <div className="safe-top flex min-h-dvh flex-col justify-center px-6 pb-10">
      <svg viewBox="0 0 512 512" className="mb-6 size-16">
        <circle cx="256" cy="256" r="150" fill="none" stroke="#1d2029" strokeWidth="44" />
        <circle cx="256" cy="256" r="150" fill="none" stroke="#c6f432" strokeWidth="44" strokeLinecap="round" strokeDasharray="700 943" transform="rotate(-90 256 256)" />
      </svg>
      <h1 className="num text-5xl leading-none font-extrabold uppercase">Comeback</h1>
      <p className="mt-3 text-sm text-mute">
        A private tracker. Connect it to your data repo with a read-only GitHub key. The key stays on this device.
      </p>

      <form onSubmit={connect} className="mt-8 space-y-4">
        <label className="block">
          <span className="label">Repository</span>
          <input
            value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="owner/repo" autoCapitalize="off" autoCorrect="off" spellCheck={false}
            className="mt-1.5 w-full rounded-2xl border border-line bg-panel px-4 py-3.5 text-base outline-none focus:border-fuel"
          />
        </label>
        <label className="block">
          <span className="label">Read-only key</span>
          <input
            value={token} onChange={(e) => setToken(e.target.value)} type="password" placeholder="github_pat_…" autoCapitalize="off" autoCorrect="off" spellCheck={false}
            className="mt-1.5 w-full rounded-2xl border border-line bg-panel px-4 py-3.5 text-base outline-none focus:border-fuel"
          />
        </label>
        {err && <div className="rounded-xl bg-[#2a1616] px-3 py-2 text-sm text-red-300">{err}</div>}
        <button
          disabled={busy || !repo || !token}
          className="w-full rounded-2xl bg-fuel py-4 text-base font-bold text-ink disabled:opacity-40"
        >
          {busy ? 'Connecting…' : 'Connect'}
        </button>
      </form>

      <details className="mt-6 text-xs text-mute">
        <summary className="cursor-pointer font-semibold text-soft">How to make the key</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-4">
          <li>GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token.</li>
          <li>Repository access: <b>Only select repositories</b>, then pick your data repo.</li>
          <li>Permissions → Repository → <b>Contents: Read-only</b>. Nothing else.</li>
          <li>Set an expiry, generate, and paste it here.</li>
        </ol>
      </details>
    </div>
  )
}
