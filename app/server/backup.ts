/**
 * 💾 Backups of the family data (tasks, money, shopping, board…): a small JSON file, once a day by itself,
 * plus "back up now" and "restore" for the parents. Kept in data/backups and – when OneDrive is on this
 * computer (or BACKUP_DIR is set) – also in a cloud-synced folder, so a broken laptop doesn't lose the family's data.
 * Not backed up: the family code / PIN hashes (config.json – set them again with `npm run setup`), sessions,
 * proof photos (deleted after two weeks anyway) and the Shufersal catalog (downloaded again daily).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DATA_DIR, kvGet } from './db'

const LOCAL = join(DATA_DIR, 'backups')
const CLOUD = process.env.BACKUP_DIR || (process.env.OneDrive ? join(process.env.OneDrive, 'BayitBackups') : '')
const KEEP = 30
const NAME = /^bayit-\d{4}-\d{2}-\d{2}-\d{4}(-[a-z]+)?\.json$/
/** What goes into a backup (kv keys). */
const KEYS = ['state', 'agenda', 'coupons'] as const

export interface BackupFile { app: 'bayit'; version: 1; at: number; reason: string; kv: Record<string, unknown> }
export interface BackupInfo { name: string; at: number; size: number; cloud: boolean; reason: string }

const pad = (n: number) => String(n).padStart(2, '0')
const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`

function dirs(): string[] {
  mkdirSync(LOCAL, { recursive: true })
  const out = [LOCAL]
  if (CLOUD) {
    try { mkdirSync(CLOUD, { recursive: true }); out.push(CLOUD) } catch (e) { console.error('[backup] cloud folder', e) }
  }
  return out
}

function prune(dir: string) {
  const files = readdirSync(dir).filter((f) => NAME.test(f)).sort()
  for (const f of files.slice(0, Math.max(0, files.length - KEEP))) {
    try { unlinkSync(join(dir, f)) } catch { /* already gone */ }
  }
}

export function makeBackup(reason: 'auto' | 'manual' | 'before' = 'auto'): BackupInfo {
  const at = Date.now()
  const kv: Record<string, unknown> = {}
  for (const k of KEYS) { const v = kvGet<unknown>(k); if (v !== undefined) kv[k] = v }
  const body = JSON.stringify({ app: 'bayit', version: 1, at, reason, kv } satisfies BackupFile)
  const name = `bayit-${stamp(new Date(at))}${reason === 'auto' ? '' : `-${reason}`}.json`
  let cloud = false
  for (const dir of dirs()) {
    try {
      writeFileSync(join(dir, name), body)
      prune(dir)
      if (dir !== LOCAL) cloud = true
    } catch (e) { console.error('[backup] write failed', dir, e) }
  }
  console.log(`[backup] ${name}${cloud ? ' (+ ענן)' : ''}`)
  return { name, at, size: body.length, cloud, reason }
}

export function listBackups(): BackupInfo[] {
  const cloudNames = new Set<string>()
  if (CLOUD && existsSync(CLOUD)) for (const f of readdirSync(CLOUD)) if (NAME.test(f)) cloudNames.add(f)
  const names = new Set<string>([...(existsSync(LOCAL) ? readdirSync(LOCAL).filter((f) => NAME.test(f)) : []), ...cloudNames])
  return [...names].sort().reverse().map((name) => {
    const file = existsSync(join(LOCAL, name)) ? join(LOCAL, name) : join(CLOUD, name)
    const st = statSync(file)
    const m = name.match(/^bayit-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(?:-([a-z]+))?/)!
    return {
      name, size: st.size, cloud: cloudNames.has(name), reason: m[6] ?? 'auto',
      at: new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime(),
    }
  })
}

export function readBackup(name: string): BackupFile | null {
  if (!NAME.test(name)) return null
  for (const dir of [LOCAL, CLOUD].filter(Boolean)) {
    const file = join(dir, name)
    if (!existsSync(file)) continue
    try {
      const b = JSON.parse(readFileSync(file, 'utf8')) as BackupFile
      if (b.app === 'bayit' && b.kv && typeof b.kv.state === 'object') return b
    } catch { /* try the other copy */ }
  }
  return null
}

export const backupWhere = () => ({ local: LOCAL, cloud: CLOUD || null })

/** Once a day by itself (checked every hour, and when the server starts). */
export function scheduleBackups() {
  const check = () => {
    const last = listBackups().find((b) => b.reason === 'auto')
    if (!last || Date.now() - last.at > 23 * 3600_000) {
      try { makeBackup('auto') } catch (e) { console.error('[backup]', e) }
    }
  }
  check()
  setInterval(check, 3600_000).unref()
}
