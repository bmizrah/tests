/**
 * Two locks:
 *  1. A family code, entered once per device → long-lived session cookie. Keeps strangers out of the site.
 *  2. A PIN per parent → "parent mode" for approving tasks, granting rewards, ordering. Keeps kids from approving themselves.
 *  3. Optional code per child (set by a parent) → the device is signed in as that child, so siblings can't act for each other.
 *     A parent's PIN also opens any child.
 */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { IncomingMessage } from 'node:http'
import { join } from 'node:path'
import { DATA_DIR, db } from './db'

const CONFIG = join(DATA_DIR, 'config.json')
export const COOKIE = 'bayit'
const SESSION_DAYS = 365
const PARENT_MODE_MS = 2 * 60 * 60 * 1000

interface Config {
  familyCode: string
  parentPins: Record<string, string>
  /** Children's codes (hashed), set by a parent in ⚙️ Settings. A child without one is open like before. */
  kidPins?: Record<string, string>
}

export function hashSecret(secret: string): string {
  const salt = randomBytes(16).toString('hex')
  return `scrypt$${salt}$${scryptSync(secret, salt, 32).toString('hex')}`
}

function verifySecret(secret: string, stored: string): boolean {
  const [, salt, hash] = stored.split('$')
  if (!salt || !hash) return false
  const a = Buffer.from(hash, 'hex')
  const b = scryptSync(secret, salt, 32)
  return a.length === b.length && timingSafeEqual(a, b)
}

export const isConfigured = () => existsSync(CONFIG)
const config = (): Config => JSON.parse(readFileSync(CONFIG, 'utf8'))

export function writeConfig(familyCode: string, pins: Record<string, string>) {
  const cfg: Config = {
    familyCode: hashSecret(familyCode),
    parentPins: Object.fromEntries(Object.entries(pins).map(([id, pin]) => [id, hashSecret(pin)])),
  }
  writeFileSync(CONFIG, JSON.stringify(cfg, null, 2), { mode: 0o600 })
  db.exec('DELETE FROM sessions') // changing the code signs every device out (children's codes are cleared too)
}

// ---------- brute-force protection ----------

const failures = new Map<string, number[]>()
let globalFailures: number[] = []
const WINDOW = 15 * 60 * 1000

export function clientIp(req: IncomingMessage): string {
  // Cloudflare sets cf-connecting-ip; other tunnels append the real address as the last X-Forwarded-For entry.
  const cf = req.headers['cf-connecting-ip']
  if (typeof cf === 'string') return cf
  const xff = req.headers['x-forwarded-for']
  if (typeof xff === 'string') return xff.split(',').pop()!.trim()
  return req.socket.remoteAddress ?? '?'
}

export function tooManyAttempts(ip: string): boolean {
  const now = Date.now()
  const mine = (failures.get(ip) ?? []).filter((t) => now - t < WINDOW)
  globalFailures = globalFailures.filter((t) => now - t < WINDOW)
  return mine.length >= 8 || globalFailures.length >= 60
}

function recordFailure(ip: string) {
  const now = Date.now()
  failures.set(ip, [...(failures.get(ip) ?? []).filter((t) => now - t < WINDOW), now])
  globalFailures.push(now)
}

// ---------- sessions ----------

const sha = (s: string) => createHash('sha256').update(s).digest('hex')

export interface Session {
  tokenHash: string
  parentId: string | null
  /** The child this device signed in as (with their code, or a parent's PIN). */
  memberId: string | null
}

export function readCookie(req: IncomingMessage, name = COOKIE): string | undefined {
  const raw = req.headers.cookie ?? ''
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return decodeURIComponent(v.join('='))
  }
}

export function getSession(req: IncomingMessage): Session | null {
  const token = readCookie(req)
  if (!token) return null
  const row = db.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(sha(token)) as
    | { token_hash: string; created: number; parent_id: string | null; parent_until: number | null; member_id?: string | null }
    | undefined
  if (!row || Date.now() - row.created > SESSION_DAYS * 864e5) return null
  const now = Date.now()
  db.prepare('UPDATE sessions SET last_seen = ? WHERE token_hash = ?').run(now, row.token_hash)
  const parentId = row.parent_id && (row.parent_until ?? 0) > now ? row.parent_id : null
  return { tokenHash: row.token_hash, parentId, memberId: row.member_id ?? null }
}

/** Returns a new cookie token, or null when the code is wrong. */
export function login(code: string, ip: string): string | null {
  if (!verifySecret(code, config().familyCode)) {
    recordFailure(ip)
    return null
  }
  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  db.prepare('INSERT INTO sessions (token_hash, created, last_seen) VALUES (?, ?, ?)').run(sha(token), now, now)
  return token
}

export function logout(s: Session) {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(s.tokenHash)
}

export function parentLogin(s: Session, memberId: string, pin: string, ip: string): boolean {
  const stored = config().parentPins[memberId]
  if (!stored || !verifySecret(pin, stored)) {
    recordFailure(ip)
    return false
  }
  db.prepare('UPDATE sessions SET parent_id = ?, parent_until = ? WHERE token_hash = ?').run(memberId, Date.now() + PARENT_MODE_MS, s.tokenHash)
  return true
}

/**
 * A parent changes their own PIN from the app: the current PIN is checked first (failures count like a wrong login).
 * Only that parent's PIN changes – the family code, the other parent and the devices stay signed in.
 */
export function changePin(parentId: string, current: string, next: string, ip: string): 'ok' | 'wrong' | 'invalid' {
  const cfg = config()
  const stored = cfg.parentPins[parentId]
  if (!stored || !verifySecret(current, stored)) {
    recordFailure(ip)
    return 'wrong'
  }
  if (!/^\d{4,8}$/.test(next)) return 'invalid'
  cfg.parentPins[parentId] = hashSecret(next)
  writeFileSync(CONFIG, JSON.stringify(cfg, null, 2), { mode: 0o600 })
  return 'ok'
}

// ---------- children's codes ----------

/** Children who have a code – only they need one to open. */
export const lockedKids = (): string[] => Object.keys(config().kidPins ?? {})

/** A parent sets (or removes, with null) a child's code. Devices signed in as that child must enter the new code. */
export function setKidPin(kidId: string, pin: string | null): 'ok' | 'invalid' {
  if (pin !== null && !/^\d{4,8}$/.test(pin)) return 'invalid'
  const cfg = config()
  const pins = { ...(cfg.kidPins ?? {}) }
  if (pin === null) delete pins[kidId]
  else pins[kidId] = hashSecret(pin)
  cfg.kidPins = pins
  writeFileSync(CONFIG, JSON.stringify(cfg, null, 2), { mode: 0o600 })
  db.prepare('UPDATE sessions SET member_id = NULL WHERE member_id = ?').run(kidId)
  return 'ok'
}

/** Opens a child on this device: their own code, or any parent's PIN. A child without a code opens freely. */
export function memberLogin(s: Session, memberId: string, pin: string, ip: string): boolean {
  const cfg = config()
  const stored = cfg.kidPins?.[memberId]
  if (stored && !(verifySecret(pin, stored) || Object.values(cfg.parentPins).some((p) => verifySecret(pin, p)))) {
    recordFailure(ip)
    return false
  }
  db.prepare('UPDATE sessions SET member_id = ? WHERE token_hash = ?').run(memberId, s.tokenHash)
  return true
}

export function parentLogout(s: Session) {
  db.prepare('UPDATE sessions SET parent_id = NULL, parent_until = NULL WHERE token_hash = ?').run(s.tokenHash)
}

export function sessionCookie(token: string, secure: boolean): string {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`
}
