// Logging from the app. An entry is first kept on the phone, then saved to the data repo as one commit
// that updates both the JSON the app reads and the log.md the Claude projects read.
// Every entry has an id, so sending it twice (bad signal, lost reply) never logs it twice.

import type { AppData, GymExercise } from './types'
import type { Config } from './github'
import { isTimed, today } from './calc'

export type Kind = 'swim' | 'gym' | 'run'
export type Entry = { id: string; date: string; effort?: number; note?: string } & (
  | { kind: 'swim'; km: number; session: string }
  | { kind: 'gym'; name: string; exercises: GymExercise[] }
  | { kind: 'run'; km: number; timeSec: number; long?: boolean }
  | { kind: 'effort'; of: Kind; name: string }
)

export const EFFORT = ['', 'Effortless', 'Extremely easy', 'Very easy', 'Easy', 'Somewhat easy', 'Somewhat hard', 'Hard', 'Very hard', 'Extremely hard', 'Max effort']

export const newId = () => `app-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

type Files = Pick<AppData, 'swim' | 'gym' | 'run'>

/** What identifies a logged session when its effort is rated later. */
export const nameOf = {
  swim: (s: { session: string }) => s.session,
  gym: (s: { name: string }) => s.name,
  run: (r: { km: number }) => `${r.km} km run`,
}

/** Adds an entry to the data. Returns the same object when it is already in there. */
export function apply<T extends Files>(d: T, e: Entry): T {
  const extra = { ...(e.effort ? { effort: e.effort } : {}), id: e.id }
  const byDate = <R extends { date: string }>(list: R[]) => [...list].sort((a, b) => a.date.localeCompare(b.date))
  if (e.kind === 'swim') {
    if (d.swim.swims.some((s) => s.id === e.id)) return d
    const row = { date: e.date, km: e.km, session: e.session, ...(e.note ? { note: e.note } : {}), ...extra }
    return { ...d, swim: { ...d.swim, swims: byDate([...d.swim.swims, row]) } }
  }
  if (e.kind === 'gym') {
    if (d.gym.sessions.some((s) => s.id === e.id)) return d
    const row = { date: e.date, name: e.name, ...(e.note ? { note: e.note } : {}), ...extra, exercises: e.exercises }
    return { ...d, gym: { ...d.gym, sessions: byDate([...d.gym.sessions, row]) } }
  }
  if (e.kind === 'run') {
    if (d.run.runs.some((r) => r.id === e.id)) return d
    const row = { date: e.date, km: e.km, timeSec: e.timeSec, ...(e.note ? { feel: e.note } : {}), ...(e.long ? { long: true } : {}), ...extra }
    return { ...d, run: { ...d.run, runs: byDate([...d.run.runs, row]) } }
  }
  let hit = false
  const rate = <R extends { date: string; effort?: number }>(list: R[], name: (r: R) => string) =>
    list.map((r) => { if (hit || r.date !== e.date || name(r) !== e.name || r.effort === e.effort) return r; hit = true; return { ...r, effort: e.effort } })
  const next =
    e.of === 'swim' ? { ...d, swim: { ...d.swim, swims: rate(d.swim.swims, nameOf.swim) } }
    : e.of === 'gym' ? { ...d, gym: { ...d.gym, sessions: rate(d.gym.sessions, nameOf.gym) } }
    : { ...d, run: { ...d.run, runs: rate(d.run.runs, nameOf.run) } }
  return hit ? next : d
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

export function setsText(ex: GymExercise): string {
  return ex.sets.map((s) => `${s.x ? `${s.x}x ` : ''}${s.kg != null ? `${s.kg} kg x` : ''}${s.reps}${isTimed(ex.name) ? ' s' : ''}`).join(', ')
}

/** The lines added to the sport's log.md, in the format the data repo's README asks for. */
export function logText(e: Entry): string {
  const effort = e.effort ? `Effort ${e.effort}/10 (${EFFORT[e.effort].toLowerCase()})` : ''
  const tail = [effort, e.note].filter(Boolean).map((x) => `- ${x}`)
  const main =
    e.kind === 'swim' ? [`- ${e.session}, ${e.km} km`]
    : e.kind === 'run' ? [`- ${e.km} km in ${clock(e.timeSec)} (${clock(e.timeSec / e.km)} /km)${e.long ? ', long run' : ''}`]
    : e.kind === 'gym' ? [`- ${e.name}`, ...e.exercises.map((x) => `  - ${x.name}: ${setsText(x)}`)]
    : [`- ${e.name}: effort ${e.effort}/10 (${EFFORT[e.effort!].toLowerCase()})`]
  return [`### ${e.date}`, ...main, ...(e.kind === 'effort' ? [] : tail), '- Logged in the app'].join('\n')
}

// ---------- waiting to be saved ----------

const BOX = 'comeback.outbox'
export function getOutbox(): Entry[] {
  try { return JSON.parse(localStorage.getItem(BOX) || '[]') } catch { return [] }
}
const setOutbox = (list: Entry[]) => localStorage.setItem(BOX, JSON.stringify(list))
export const queue = (e: Entry) => setOutbox([...getOutbox(), e])
export const unqueue = (id: string) => setOutbox(getOutbox().filter((e) => e.id !== id))

/** The key can read but not save. */
export class ReadOnlyKey extends Error {}

const FOLDER: Record<Kind, string> = { swim: 'swimming', gym: 'gym', run: 'running' }

/** Saves everything that is waiting in one commit. Returns what was saved. */
export async function flush(cfg: Config): Promise<Entry[]> {
  const list = getOutbox()
  if (!list.length) return []

  const call = async (method: string, path: string, body?: unknown, raw = false) => {
    const res = await fetch(`https://api.github.com/repos/${cfg.repo}${path}`, {
      method, cache: 'no-store', body: body ? JSON.stringify(body) : undefined,
      headers: { Authorization: `Bearer ${cfg.token}`, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    })
    if (method !== 'GET' && (res.status === 403 || res.status === 404)) throw new ReadOnlyKey('Your key can read but not save.')
    return res
  }
  const get = async (path: string) => {
    const res = await call('GET', path)
    if (!res.ok) throw new Error(`GitHub error ${res.status}`)
    return res.json()
  }

  const branch = (await get('')).default_branch as string
  const kinds = [...new Set(list.map((e) => (e.kind === 'effort' ? e.of : e.kind)))]
  for (let attempt = 0; attempt < 4; attempt++) {
    // everything is read at one exact commit, so nothing another project saved can be overwritten
    const head = (await get(`/git/ref/heads/${branch}`)).object.sha as string
    const base = (await get(`/git/commits/${head}`)).tree.sha as string
    const read = async (path: string) => {
      const res = await call('GET', `/contents/${path}?ref=${head}`, undefined, true)
      if (!res.ok) throw new Error(`Couldn't read ${path} (${res.status})`)
      return res.text()
    }
    const files = Object.fromEntries(await Promise.all(kinds.map(async (k) => [k, JSON.parse(await read(`data/${k}.json`))]))) as unknown as Files
    const logs = Object.fromEntries(await Promise.all(kinds.map(async (k) => [k, await read(`${FOLDER[k]}/log.md`)])))

    let next = files
    for (const e of list) {
      const after = apply(next, e)
      if (after === next) continue // already saved earlier
      const k = e.kind === 'effort' ? e.of : e.kind
      logs[k] = `${logs[k].trimEnd()}\n\n${logText(e)}\n`
      next = after
    }
    if (next !== files) {
      const changed = kinds.filter((k) => next[k] !== files[k])
      const tree = changed.flatMap((k) => [
        { path: `data/${k}.json`, content: JSON.stringify({ ...next[k], updated: today() }, null, 2) + '\n' },
        { path: `${FOLDER[k]}/log.md`, content: logs[k] },
      ]).map((f) => ({ ...f, mode: '100644', type: 'blob' }))
      const post = async (path: string, body: unknown) => {
        const res = await call('POST', path, body)
        if (!res.ok) throw new Error(`GitHub error ${res.status} while saving`)
        return (await res.json()).sha as string
      }
      const treeSha = await post('/git/trees', { base_tree: base, tree })
      const what = list.map((e) => `${e.kind === 'effort' ? `${e.of} effort` : e.kind} ${e.date}`).join(', ')
      const sha = await post('/git/commits', { message: `app: log ${what}`, tree: treeSha, parents: [head] })
      const moved = await call('PATCH', `/git/refs/heads/${branch}`, { sha, force: false })
      if (moved.status === 409 || moved.status === 422) continue // someone else saved in between: read again and retry
      if (!moved.ok) throw new Error(`GitHub error ${moved.status} while saving`)
    }
    const done = new Set(list.map((e) => e.id))
    setOutbox(getOutbox().filter((e) => !done.has(e.id)))
    return list
  }
  throw new Error('The data repo is busy. This will be sent on the next sync.')
}
