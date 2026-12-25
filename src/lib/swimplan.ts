// Reads the day-by-day swim sessions out of swimming/plan.md: the tables under each "Week N" heading.
// The Swimming project keeps writing its plan the way it always has; the app follows.

import type { AppData } from './types'
import { addDays, fmtDate } from './calc'

export type SwimSession = { date: string; title: string; km: number | null; sets: string[]; off: boolean }
export type SwimPlan = { days: Record<string, SwimSession>; warmup: string | null }

const plain = (s: string) => s.replace(/\*\*/g, '').replace(/(\d)\s?x\s?(?=[\d(])/g, '$1 × ').replace(/(\d)×(?=[\d(])/g, '$1 × ').trim()

/** One line per set. Full stops inside brackets don't split: "(~1,200 m incl. 4x12.5 m fast)". */
function splitSets(text: string): string[] {
  const out: string[] = []
  let from = 0, depth = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++
    else if (text[i] === ')') depth--
    else if (text[i] === '.' && depth <= 0 && /^\.\s+[\dA-Z(]/.test(text.slice(i, i + 4))) { out.push(text.slice(from, i)); from = i + 1 }
  }
  out.push(text.slice(from).replace(/\.$/, ''))
  return out.map((s) => s.trim()).filter(Boolean)
}

export function parseSwimPlan(md: string | undefined, weeks: AppData['swim']['program']['weeks']): SwimPlan {
  const days: SwimPlan['days'] = {}
  if (!md) return { days, warmup: null }
  let week: (typeof weeks)[0] | undefined
  let head: string[] | null = null
  for (const line of md.split(/\r?\n/)) {
    if (line.startsWith('#')) {
      const n = line.match(/\bweek (\d+)\b/i)
      week = n ? weeks.find((w) => w.wk === Number(n[1])) : undefined
      head = null
      continue
    }
    if (!line.trim().startsWith('|')) { head = null; continue }
    if (!week) continue
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
    if (!head) { head = cells.map((c) => c.toLowerCase()); continue }
    const at = (name: RegExp) => { const i = head!.findIndex((h) => name.test(h)); return i < 0 ? '' : plain(cells[i] ?? '') }
    // "Mon 28" or "Fri 1 Jan": the week tells which month
    const d = cells.map((c) => plain(c).match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w* (\d{1,2})\b/)).find((m) => m)
    if (!d) continue
    let date: string | null = null
    for (let x = week.start; x <= week.end; x = addDays(x, 1))
      if (fmtDate(x, { weekday: 'short' }) === d[1] && Number(x.slice(8)) === Number(d[2])) date = x
    if (!date) continue
    const session = at(/session/)
    const km = (at(/total/) || session).match(/([\d.]+)\s*km/)
    days[date] = {
      date, km: km ? Number(km[1]) : null, off: /^off\b/i.test(session),
      title: session.replace(/\s*\((?:~)?[\d.]+ km[^)]*\)/, '').replace(/\.?\s*Session not set yet/i, '').trim(),
      sets: splitSets(at(/main/)),
    }
  }
  const warm = md.match(/^Every session starts with (.+)$/m)
  return { days, warmup: warm ? plain(warm[1]).replace(/^\w/, (c) => c.toUpperCase()) : null }
}
