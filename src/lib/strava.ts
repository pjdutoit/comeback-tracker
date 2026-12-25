// Runs straight from Strava. The phone talks to Strava itself: the client id, secret and tokens are
// typed in on the phone and stay there. They are never in this repo or in the data repo.
// Strava announced a new API address for June 2027: change API below when it's published.

const API = 'https://www.strava.com/api/v3'
const CFG = 'comeback.strava'
const RUNS = 'comeback.strava.runs'

export type StravaConfig = { clientId: string; clientSecret: string; state?: string; refresh?: string; access?: string; expires?: number }

/** One run. `efforts` maps a distance in metres to the fastest time in seconds. */
export type StravaRun = {
  id: number; date: string; name: string; km: number; moving: number; elapsed: number; climb: number
  efforts?: Record<string, number>
}

const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch { return null } }
export const getStrava = () => read<StravaConfig>(CFG)
export const stravaReady = () => !!getStrava()?.refresh
const save = (c: StravaConfig) => localStorage.setItem(CFG, JSON.stringify(c))
export const cachedRuns = () => read<StravaRun[]>(RUNS) ?? []
export function forgetStrava() { localStorage.removeItem(CFG); localStorage.removeItem(RUNS) }

// ---------- connecting ----------

export const callbackDomain = () => location.hostname

/** Address of Strava's "allow access" page. */
export function authUrl(clientId: string, clientSecret: string): string {
  const state = crypto.randomUUID()
  save({ clientId, clientSecret, state })
  const q = new URLSearchParams({
    client_id: clientId, response_type: 'code', redirect_uri: location.origin + location.pathname, approval_prompt: 'auto', scope: 'read,activity:read_all', state,
  })
  return `https://www.strava.com/oauth/authorize?${q}`
}

/** Strava sends the browser back here with ?code=. Returns it and tidies the address. */
export function takeCallback(): { code: string | null; state: string | null; error: string | null } | null {
  const q = new URLSearchParams(location.search)
  if (!q.has('state') || !(q.has('code') || q.has('error'))) return null
  history.replaceState(null, '', location.pathname)
  return { code: q.get('code'), state: q.get('state'), error: q.get('error') }
}

async function token(c: StravaConfig, grant: Record<string, string>) {
  const res = await fetch(`${API}/oauth/token`, { method: 'POST', body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, ...grant }) })
  if (res.status === 400 || res.status === 401) throw new Error("Strava didn't accept that. Check the client ID and secret, then connect again.")
  if (!res.ok) throw new Error(`Strava error ${res.status}`)
  const t = await res.json()
  const next: StravaConfig = { clientId: c.clientId, clientSecret: c.clientSecret, refresh: t.refresh_token, access: t.access_token, expires: t.expires_at }
  save(next)
  return next
}

/** Finishes connecting. Accepts the bare code or the whole address Strava sent back. */
export async function finishConnect(input: string) {
  const c = getStrava()
  if (!c) throw new Error('Fill in the client ID and secret first.')
  const code = input.match(/[?&]code=([^&\s]+)/)?.[1] ?? input.trim()
  await token(c, { grant_type: 'authorization_code', code })
}

// ---------- fetching ----------

type Activity = { id: number; name: string; sport_type: string; start_date_local: string; distance: number; moving_time: number; elapsed_time: number; total_elevation_gain: number }

/** Fastest stretch of `metres` in a run, from its second-by-second distance. */
export function fastest(time: number[], dist: number[], metres: number): number | null {
  let best = Infinity
  let a = 0
  for (let b = 1; b < dist.length; b++) {
    while (a + 1 < b && dist[b] - dist[a + 1] >= metres) a++
    const d = dist[b] - dist[a]
    if (d < metres) continue
    // cut off the bit beyond the exact distance
    const over = (d - metres) / Math.max(0.1, dist[a + 1] - dist[a])
    best = Math.min(best, time[b] - time[a] - over * (time[a + 1] - time[a]))
  }
  return best === Infinity ? null : Math.round(best)
}

/** Gets new runs, and the best efforts of any run that doesn't have them yet. */
export async function syncStrava(): Promise<StravaRun[]> {
  let c = getStrava()
  if (!c?.refresh) return []
  if ((c.expires ?? 0) * 1000 < Date.now() + 120_000) c = await token(c, { grant_type: 'refresh_token', refresh_token: c.refresh })
  const get = async (path: string) => {
    const res = await fetch(API + path, { headers: { Authorization: `Bearer ${c!.access}` } })
    if (res.status === 401 || res.status === 403) throw new Error('Strava access has ended. Connect it again in Settings.')
    if (res.status === 429) throw new Error('Strava is limiting requests. It will catch up later.')
    if (!res.ok) throw new Error(`Strava error ${res.status}`)
    return res.json()
  }

  const known = new Map(cachedRuns().map((r) => [r.id, r]))
  const found: Activity[] = []
  for (let page = 1; page <= 5; page++) {
    const list: Activity[] = await get(`/athlete/activities?per_page=100&page=${page}`)
    found.push(...list)
    if (list.length < 100) break
  }
  const runs = found
    .filter((a) => /run$/i.test(a.sport_type) && a.distance >= 400)
    .map((a): StravaRun => {
      const old = known.get(a.id)
      const same = old && old.moving === a.moving_time // an edited run gets its efforts again
      return {
        id: a.id, date: a.start_date_local.slice(0, 10), name: a.name, km: Math.floor(a.distance / 10) / 100,
        moving: a.moving_time, elapsed: a.elapsed_time, climb: Math.round(a.total_elevation_gain), efforts: same ? old.efforts : undefined,
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
  const store = () => localStorage.setItem(RUNS, JSON.stringify(runs))
  store()

  // newest first, and never more than Strava's limit allows; the rest follows on the next sync
  for (const r of runs.filter((x) => !x.efforts).reverse().slice(0, 30)) {
    const efforts: Record<string, number> = {}
    const full: { best_efforts?: { distance: number; elapsed_time: number }[] } = await get(`/activities/${r.id}`)
    for (const e of full.best_efforts ?? []) efforts[Math.round(e.distance)] = e.elapsed_time
    // Strava has no 2 km or 3 km best, so work those out
    if (r.km >= 2) {
      const s: { time?: { data: number[] }; distance?: { data: number[] } } = await get(`/activities/${r.id}/streams?keys=time,distance&key_by_type=true`)
      if (s.time && s.distance)
        for (const m of [2000, 3000]) { const t = fastest(s.time.data, s.distance.data, m); if (t) efforts[m] = t }
    }
    r.efforts = efforts
    store()
  }
  return runs
}
