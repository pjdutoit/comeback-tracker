import type { AppData, FoodDay } from './types'

// Everything personal lives in the private repo. The app only stores the read-only
// token + repo name on this device, so the public site shows nothing without them.

const CFG_KEY = 'comeback.config'
const CACHE_KEY = 'comeback.cache'
const FOOD_DAYS = 60

export type Config = { token: string; repo: string }

export function getConfig(): Config | null {
  try {
    const c = JSON.parse(localStorage.getItem(CFG_KEY) || 'null')
    return c?.token && c?.repo ? c : null
  } catch {
    return null
  }
}

export function saveConfig(c: Config) {
  localStorage.setItem(CFG_KEY, JSON.stringify(c))
}

export function clearAll() {
  localStorage.removeItem(CFG_KEY)
  localStorage.removeItem(CACHE_KEY)
  localStorage.removeItem('comeback.outbox')
}

export function getCached(): AppData | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null')
  } catch {
    return null
  }
}

export const saveCache = (d: AppData) => localStorage.setItem(CACHE_KEY, JSON.stringify(d))

async function gh(cfg: Config, path: string, raw = true) {
  const res = await fetch(`https://api.github.com/repos/${cfg.repo}/contents/${path}`, {
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    cache: 'no-store',
  })
  if (res.status === 401) throw new Error('The key was rejected. Check it has read access to the repo.')
  if (res.status === 404) throw new Error(`Not found: ${path}. Check the repo name and the key's repo access.`)
  if (!res.ok) throw new Error(`GitHub error ${res.status} on ${path}`)
  return raw ? res.text() : res.json()
}

async function ghJson<T>(cfg: Config, path: string): Promise<T> {
  const text = await gh(cfg, path)
  try {
    return JSON.parse(text as string)
  } catch {
    throw new Error(`${path} is not valid JSON. Ask Claude to fix it.`)
  }
}

export async function sync(cfg: Config): Promise<AppData> {
  const [targets, schedule, body, gym, swim, run, foodList, swimPlan] = await Promise.all([
    ghJson<AppData['targets']>(cfg, 'data/targets.json'),
    ghJson<AppData['schedule']>(cfg, 'data/schedule.json'),
    ghJson<AppData['body']>(cfg, 'data/body.json'),
    ghJson<AppData['gym']>(cfg, 'data/gym.json'),
    ghJson<AppData['swim']>(cfg, 'data/swim.json'),
    ghJson<AppData['run']>(cfg, 'data/run.json'),
    gh(cfg, 'data/food', false).catch(() => []) as Promise<{ name: string }[]>,
    // the swim sessions; the app still works without them
    gh(cfg, 'swimming/plan.md').catch(() => undefined) as Promise<string | undefined>,
  ])

  const names = foodList
    .map((f) => f.name)
    .filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n))
    .sort()
    .slice(-FOOD_DAYS)

  const days = await Promise.all(
    names.map((n) => ghJson<FoodDay>(cfg, `data/food/${n}`).catch(() => null))
  )
  const food: Record<string, FoodDay> = {}
  days.forEach((d, i) => {
    if (d) food[d.date || names[i].slice(0, 10)] = { ...d, meals: d.meals || [] }
  })

  const data: AppData = { targets, schedule, body, gym, swim, run, food, swimPlan, syncedAt: new Date().toISOString() }
  saveCache(data)
  return data
}
