/**
 * The family server. Runs on the home computer:
 *   - serves the app (built into ../dist)
 *   - keeps the family's state in SQLite and pushes every change to all open devices (Server-Sent Events)
 *   - keeps a daily copy of Shufersal ONLINE's public price file for product search
 *
 *   node dist-server/main.js          start the server
 *   node dist-server/main.js setup    set the family code and the parents' PINs
 */
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { syncClock } from '../src/lib/clock'
import { extname, join, normalize, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { ACTION_TYPES, actorOf, completeProblem, migrate, reducer, requiresParent, type Action } from '../src/logic/reducer'
import { createSeed } from '../src/seed'
import { dayOf, parseFredCsv } from '../src/lib/market'
import { shufersalCode } from '../src/lib/shufersalCart'
import type { AgendaItem, AppState, FamilyCoupon } from '../src/types'
import { DATE, TIME } from '../src/lib/schedule'
import {
  clientIp, getSession, isConfigured, login, logout, changePin, parentLogin, parentLogout, sessionCookie, tooManyAttempts, writeConfig,
  lockedKids, memberLogin, setKidPin,
  type Session,
} from './auth'
import { DATA_DIR, kvGet, kvSet } from './db'
import { PUSH_KINDS, afterAction, findSub, publicKey, sendTest, startPushTimers, subscribe, unsubscribe, type PushKind } from './push'
import { backupWhere, listBackups, makeBackup, readBackup, scheduleBackups } from './backup'
import { PHOTO_ID } from '../src/lib/photoId'
import { catalogStatus, dealsFor, scheduleCatalogSync, searchProducts, syncCatalog, toDeal } from './shufersal'

const PORT = Number(process.env.PORT ?? 8787)
const HOST = process.env.HOST ?? '0.0.0.0'
const DIST = resolve(fileURLToPath(new URL('../dist', import.meta.url)))
const PARENTS = createSeed().members.filter((m) => m.role === 'parent')

// ---------- setup ----------

async function setup() {
  const env = process.env
  const ask = createInterface({ input: process.stdin, output: process.stdout })
  const prompt = async (q: string, fallback?: string) => fallback ?? (await ask.question(q)).trim()
  console.log('\n🏡 הגדרת "הבית שלנו"\n')
  let code = await prompt('קוד משפחתי (לפחות 8 תווים, נכנסים איתו פעם אחת בכל מכשיר): ', env.SETUP_FAMILY_CODE)
  while (code.length < 8) code = await prompt('קצר מדי – לפחות 8 תווים: ')
  const pins: Record<string, string> = {}
  for (const p of PARENTS) {
    let pin = await prompt(`קוד PIN של ${p.name} (4–8 ספרות): `, env[`SETUP_PIN_${p.id.toUpperCase()}`])
    while (!/^\d{4,8}$/.test(pin)) pin = await prompt('4–8 ספרות בלבד: ')
    pins[p.id] = pin
  }
  ask.close()
  writeConfig(code, pins)
  console.log('\n✅ נשמר. הפעילו: npm start\n')
}

// ---------- state ----------

let state: AppState = migrate(kvGet<AppState>('state') ?? createSeed())
syncClock(state)
let rev = kvGet<number>('rev') ?? 0
const clients = new Set<ServerResponse>()

function commit(next: AppState) {
  state = next
  syncClock(state)
  rev++
  kvSet('state', state)
  kvSet('rev', rev)
  const msg = `event: state\ndata: ${JSON.stringify({ rev, state })}\n\n`
  for (const c of clients) c.write(msg)
}

// ---------- S&P 500 (kids' savings) ----------
// Daily closes from FRED (the St. Louis Fed's public data). Kept in the shared state so browser and server value
// savings the same way: the last year, or from the oldest open investment if that's earlier.

async function syncMarket() {
  try {
    const oldest = Math.min(Date.now() - 400 * 864e5, ...state.deposits.filter((d) => d.status === 'open').map((d) => d.start - 10 * 864e5))
    const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=SP500&cosd=${dayOf(oldest)}`
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const spx = parseFredCsv(await res.text())
    if (spx.length < 20) throw new Error(`too few rows (${spx.length})`)
    const last = state.market?.spx.at(-1)
    if (last && last[0] === spx.at(-1)![0] && last[1] === spx.at(-1)![1] && state.market!.spx.length === spx.length) return
    commit({ ...state, market: { spx, updatedAt: Date.now() } })
    console.log(`[market] S&P 500: ${spx.at(-1)![1]} (${spx.at(-1)![0]})`)
  } catch (e) {
    console.error('[market] sync failed:', e)
  }
}

/** Pocket money by itself on the 1st of the month, when the parents switched it on in Settings. */
function autoAllowance() {
  if (!state.settings.wallet.autoAllowance || state.sandbox) return
  const d = new Date()
  const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  const next = reducer(state, { type: 'payAllowance', month, by: 'auto' })
  if (next !== state) { commit(next); console.log(`[wallet] דמי כיס זוכו אוטומטית ל-${month}`) }
}

/** How often the family bought each product – bought-before items rank first in search. */
function purchaseCounts() {
  const m = new Map<string, number>()
  for (const o of state.shopping.orders) for (const i of o.items) if (i.code) m.set(i.code, (m.get(i.code) ?? 0) + 1)
  return m
}

// ---------- Shufersal coupons ----------
// The bookmarklet runs on shufersal.co.il in the parent's logged-in session, reads the account's personal coupons
// and posts them here. It can't carry the family's login cookie (another site), so it carries this key instead –
// a key that can only replace the stored coupon list, nothing else. No Shufersal password is ever stored.

interface StoredCoupon { p: string; t: string; ty: string; e?: number; a: boolean; c: string[] }

function couponToken(): string {
  let t = kvGet<string>('couponToken')
  if (!t) { t = randomBytes(24).toString('base64url'); kvSet('couponToken', t) }
  return t
}

const sameKey = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

async function receiveCoupons(req: IncomingMessage, res: ServerResponse) {
  const cors = {
    'Access-Control-Allow-Origin': 'https://www.shufersal.co.il',
    'Access-Control-Allow-Methods': 'POST',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Private-Network': 'true',
  }
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end() }
  const { t, c } = await readJson(req, 1_000_000)
  if (typeof t !== 'string' || !sameKey(t, couponToken()) || !Array.isArray(c)) return send(res, 403, { error: 'forbidden' }, cors)
  storeCoupons(c)
  return send(res, 200, { ok: true }, cors)
}

/** Validate and keep the coupon list the bookmarklet read from the account. */
function storeCoupons(c: unknown[]) {
  const list: StoredCoupon[] = (c as Record<string, unknown>[]).slice(0, 500).map((x) => ({
    p: str(x?.p, 20),
    t: str(x?.t, 200).replace(/^₪\s*/, '').replace(/''/g, '"'),
    ty: str(x?.ty, 40),
    e: typeof x?.e === 'number' ? x.e : undefined,
    a: x?.a === true,
    c: Array.isArray(x?.c) ? (x.c as unknown[]).filter((k): k is string => typeof k === 'string' && /^P_\d{1,20}$/.test(k)).slice(0, 300) : [],
  })).filter((x) => x.p && x.t)
  kvSet('coupons', { at: Date.now(), list })
  console.log('[shufersal] ' + list.length + ' קופונים התקבלו מהחשבון')
  return list.length
}

/** The stored coupons, each with the family's products it covers (matched by Shufersal online code). */
function familyCoupons() {
  const stored = kvGet<{ at: number; list: StoredCoupon[] }>('coupons')
  if (!stored) return { syncedAt: null, coupons: [] as FamilyCoupon[] }
  const ours = new Map<string, { code: string; name: string }>()
  for (const o of state.shopping.orders) for (const i of o.items) if (i.code) ours.set(shufersalCode(i.code), { code: i.code, name: i.name })
  for (const i of state.shopping.items) if (i.code) ours.set(shufersalCode(i.code), { code: i.code, name: i.name })
  const now = Date.now()
  const coupons: FamilyCoupon[] = stored.list
    .filter((x) => !x.e || x.e > now)
    .map((x) => ({
      id: x.p, title: x.t, type: x.ty, expires: x.e, activated: x.a,
      matches: x.c.map((k) => ours.get(k)).filter((m): m is { code: string; name: string } => !!m),
    }))
    .sort((a, b) => b.matches.length - a.matches.length)
  return { syncedAt: stored.at, coupons }
}

// ---------- http helpers ----------

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers })
  res.end(JSON.stringify(body))
}

async function readJson(req: IncomingMessage, max = 100_000): Promise<Record<string, unknown>> {
  let size = 0
  const chunks: Buffer[] = []
  for await (const c of req) {
    size += (c as Buffer).length
    if (size > max) throw new Error('too large')
    chunks.push(c as Buffer)
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}
}

async function readBody(req: IncomingMessage, max: number): Promise<Buffer> {
  let size = 0
  const chunks: Buffer[] = []
  for await (const c of req) {
    size += (c as Buffer).length
    if (size > max) throw new Error('too large')
    chunks.push(c as Buffer)
  }
  return Buffer.concat(chunks)
}

// ---------- proof photos (📸 chores) ----------
// Kept in data/photos, never in the shared state; only the family (signed in) can see them; gone after 14 days.
const PHOTOS = join(DATA_DIR, 'photos')
mkdirSync(PHOTOS, { recursive: true })
const PHOTO_DAYS = 14

function cleanPhotos() {
  const old = Date.now() - PHOTO_DAYS * 864e5
  for (const f of readdirSync(PHOTOS)) {
    try { if (statSync(join(PHOTOS, f)).mtimeMs < old) unlinkSync(join(PHOTOS, f)) } catch { /* already gone */ }
  }
}

async function savePhoto(req: IncomingMessage, res: ServerResponse) {
  const body = await readBody(req, 3_000_000)
  // JPEG only (the app shrinks every photo to a JPEG before sending it).
  if (body.length < 100 || body[0] !== 0xff || body[1] !== 0xd8) return send(res, 400, { error: 'תמונה לא תקינה' })
  const id = randomBytes(12).toString('hex')
  writeFileSync(join(PHOTOS, `${id}.jpg`), body)
  return send(res, 200, { id })
}

function servePhoto(res: ServerResponse, id: string) {
  const file = join(PHOTOS, `${id}.jpg`)
  if (!PHOTO_ID.test(id) || !existsSync(file)) return send(res, 404, { error: 'התמונה כבר נמחקה' })
  res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' })
  createReadStream(file).pipe(res)
}

// ---------- 💑 the parents' own board ----------
// Stored apart from the family state (which goes to every device), and served only to a signed-in parent.

const agenda = () => kvGet<AgendaItem[]>('agenda') ?? []

function cleanAgendaItem(x: unknown, by: string): AgendaItem | null {
  if (!x || typeof x !== 'object') return null
  const v = x as Record<string, unknown>
  const str = (s: unknown, max: number) => (typeof s === 'string' ? s.trim().slice(0, max) : '')
  const title = str(v.title, 60)
  const date = typeof v.date === 'string' && DATE.test(v.date) ? v.date : undefined
  const days = Array.isArray(v.days) ? [...new Set(v.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() as number[] : []
  if (!title || (!date && !days.length)) return null
  const time = TIME.test(str(v.time, 5)) ? str(v.time, 5) : undefined
  const end = TIME.test(str(v.end, 5)) && time && str(v.end, 5) > time ? str(v.end, 5) : undefined
  return {
    id: typeof v.id === 'string' && /^[a-f0-9]{12,24}$/.test(v.id) ? v.id : randomBytes(8).toString('hex'),
    title, icon: str(v.icon, 8) || '💑', days: date ? [] : days, date, time, end,
    note: str(v.note, 120) || undefined, by, createdAt: Date.now(),
  }
}

const isHttps = (req: IncomingMessage) => req.headers['x-forwarded-proto'] === 'https'

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon',
}

function serveStatic(req: IncomingMessage, res: ServerResponse) {
  const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
  let file = normalize(join(DIST, path))
  if (!file.startsWith(DIST)) return send(res, 403, { error: 'forbidden' })
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html') // SPA fallback
  if (!existsSync(file)) return send(res, 500, { error: 'האפליקציה לא נבנתה – הריצו npm run build' })
  const hashed = file.includes(`${join(DIST, 'assets')}`)
  res.writeHead(200, {
    'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  createReadStream(file).pipe(res)
}

// ---------- routes ----------

async function api(req: IncomingMessage, res: ServerResponse, path: string) {
  const ip = clientIp(req)
  const method = req.method ?? 'GET'

  if (path === '/api/health') return send(res, 200, { ok: true })

  if (path === '/api/login' && method === 'POST') {
    if (tooManyAttempts(ip)) return send(res, 429, { error: 'יותר מדי ניסיונות. נסו שוב בעוד רבע שעה' })
    const { code } = await readJson(req)
    const token = typeof code === 'string' ? login(code, ip) : null
    if (!token) return send(res, 401, { error: 'קוד שגוי' })
    return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(token, isHttps(req)) })
  }

  if (path === '/api/coupons' && (method === 'POST' || method === 'OPTIONS')) return receiveCoupons(req, res)

  const session = getSession(req)
  if (!session) return send(res, 401, { error: 'unauthorized' })

  if (path === '/api/photo' && method === 'POST') return savePhoto(req, res)
  if (path.startsWith('/api/photo/') && method === 'GET') return servePhoto(res, path.slice('/api/photo/'.length))

  switch (`${method} ${path}`) {
    case 'GET /api/me':
      return send(res, 200, { parentId: session.parentId, memberId: session.memberId, locked: lockedKids() })
    case 'POST /api/member': {
      // A child opens their screen on this device: their code, or a parent's PIN (a parent may look at any child).
      if (tooManyAttempts(ip)) return send(res, 429, { error: 'יותר מדי ניסיונות. נסו שוב בעוד רבע שעה' })
      const { memberId, pin } = await readJson(req)
      if (!state.members.some((m) => m.id === memberId && m.role !== 'parent')) return send(res, 400, { error: 'בקשה לא תקינה' })
      if (!memberLogin(session, memberId as string, typeof pin === 'string' ? pin : '', ip)) return send(res, 401, { error: 'קוד שגוי' })
      return send(res, 200, { memberId })
    }
    case 'POST /api/kidpin': {
      if (!session.parentId) return send(res, 403, { error: 'רק הורה' })
      const { memberId, pin } = await readJson(req)
      if (!state.members.some((m) => m.id === memberId && m.role !== 'parent')) return send(res, 400, { error: 'בקשה לא תקינה' })
      if (setKidPin(memberId as string, typeof pin === 'string' ? pin : null) === 'invalid') return send(res, 400, { error: 'קוד: 4–8 ספרות' })
      return send(res, 200, { locked: lockedKids() })
    }
    case 'POST /api/logout':
      logout(session)
      return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', isHttps(req)).replace(/Max-Age=\d+/, 'Max-Age=0') })
    case 'POST /api/parent': {
      if (tooManyAttempts(ip)) return send(res, 429, { error: 'יותר מדי ניסיונות. נסו שוב בעוד רבע שעה' })
      const { memberId, pin } = await readJson(req)
      if (typeof memberId !== 'string' || typeof pin !== 'string' || !parentLogin(session, memberId, pin, ip))
        return send(res, 401, { error: 'קוד שגוי' })
      return send(res, 200, { parentId: memberId })
    }
    case 'POST /api/parent/pin': {
      if (!session.parentId) return send(res, 403, { error: 'רק הורה' })
      if (tooManyAttempts(ip)) return send(res, 429, { error: 'יותר מדי ניסיונות. נסו שוב בעוד רבע שעה' })
      const { current, next } = await readJson(req)
      if (typeof current !== 'string' || typeof next !== 'string') return send(res, 400, { error: 'בקשה לא תקינה' })
      const r = changePin(session.parentId, current, next, ip)
      if (r === 'wrong') return send(res, 401, { error: 'הקוד הנוכחי לא נכון' })
      if (r === 'invalid') return send(res, 400, { error: 'קוד חדש: 4–8 ספרות' })
      return send(res, 200, { ok: true })
    }
    case 'DELETE /api/parent':
      parentLogout(session)
      return send(res, 200, { parentId: null })
    case 'GET /api/state':
      return send(res, 200, { rev, state })
    case 'POST /api/action':
      return handleAction(res, session, (await readJson(req)).action as Action)
    case 'GET /api/events':
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
      res.write(`event: state\ndata: ${JSON.stringify({ rev, state })}\n\n`)
      clients.add(res)
      req.on('close', () => clients.delete(res))
      return
    case 'GET /api/products/search': {
      const q = new URL(req.url ?? '', 'http://x').searchParams.get('q') ?? ''
      return send(res, 200, { products: searchProducts(q.slice(0, 80), purchaseCounts()) })
    }
    case 'GET /api/products/status':
      return send(res, 200, catalogStatus())
    case 'GET /api/products/deals': {
      // Deals on what the family actually buys: ordered before, or on the list now.
      const codes = new Set<string>(purchaseCounts().keys())
      for (const i of state.shopping.items) if (i.code) codes.add(i.code)
      const deals = [...dealsFor([...codes]).values()].map((r) => {
        const d = toDeal(r)
        return { ...d, code: r.code, name: r.name, price: r.price, savingPct: Math.round((1 - d.unitPrice / r.price) * 100) }
      })
      return send(res, 200, { deals: deals.sort((a, b) => b.savingPct - a.savingPct) })
    }
    case 'GET /api/coupons':
      return send(res, 200, familyCoupons())
    case 'POST /api/coupons/import': {
      // Fallback when the bookmarklet can't post directly: it opens the app with the coupons in the address.
      const { c } = await readJson(req, 1_000_000)
      if (!Array.isArray(c)) return send(res, 400, { error: 'פעולה לא תקינה' })
      return send(res, 200, { count: storeCoupons(c) })
    }
    case 'GET /api/backups':
      if (!session.parentId) return send(res, 403, { error: 'רק הורה' })
      return send(res, 200, { ...backupWhere(), list: listBackups() })
    case 'POST /api/backups': {
      if (!session.parentId) return send(res, 403, { error: 'רק הורה' })
      const { action, name } = await readJson(req)
      if (action === 'now') return send(res, 200, { made: makeBackup('manual'), list: listBackups() })
      if (action === 'restore' && typeof name === 'string') {
        const b = readBackup(name)
        if (!b) return send(res, 404, { error: 'הגיבוי לא נמצא' })
        makeBackup('before') // so a wrong restore can be undone
        if (b.kv.agenda) kvSet('agenda', b.kv.agenda)
        if (b.kv.coupons) kvSet('coupons', b.kv.coupons)
        commit({ ...migrate(b.kv.state as AppState), sandbox: state.sandbox })
        console.log(`[backup] שוחזר מ-${name}`)
        return send(res, 200, { ok: true, list: listBackups() })
      }
      return send(res, 400, { error: 'פעולה לא תקינה' })
    }
    case 'GET /api/push':
      return send(res, 200, { key: publicKey(), kinds: PUSH_KINDS })
    case 'POST /api/push': {
      // 🔔 this phone: turn on (who uses it + which kinds), change, test, or turn off
      const body = await readJson(req)
      const { action, memberId, off } = body
      const sub = (body.sub ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
      const endpoint = typeof sub.endpoint === 'string' && sub.endpoint.startsWith('https://') && sub.endpoint.length < 1000 ? sub.endpoint : null
      if (!endpoint) return send(res, 400, { error: 'מנוי לא תקין' })
      if (action === 'off') { unsubscribe(endpoint); return send(res, 200, { ok: true }) }
      if (action === 'test') return send(res, 200, { ok: await sendTest(endpoint).catch((e) => { console.error('[push] test', e); return false }) })
      if (action === 'get') { const s = findSub(endpoint); return send(res, 200, s ? { memberId: s.memberId, off: s.off } : {}) }
      const m = state.members.find((x) => x.id === memberId)
      if (!m || typeof sub.keys?.p256dh !== 'string' || typeof sub.keys?.auth !== 'string') return send(res, 400, { error: 'מנוי לא תקין' })
      // A parent's phone gets the parents' notifications only when that parent is signed in on it.
      if (m.role === 'parent' && session.parentId !== m.id) return send(res, 403, { error: 'צריך להיכנס כהורה' })
      const allowed = PUSH_KINDS[m.role === 'parent' ? 'parent' : 'child']
      subscribe({ endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, memberId: m.id, off: (Array.isArray(off) ? off : []).filter((k): k is PushKind => allowed.includes(k as PushKind)) })
      return send(res, 200, { ok: true })
    }
    case 'GET /api/agenda':
      if (!session.parentId) return send(res, 403, { error: 'רק הורה' })
      return send(res, 200, { items: agenda() })
    case 'POST /api/agenda': {
      if (!session.parentId) return send(res, 403, { error: 'רק הורה' })
      const { item, remove } = await readJson(req)
      let items = agenda()
      if (typeof remove === 'string') items = items.filter((i) => i.id !== remove)
      else {
        const clean = cleanAgendaItem(item, session.parentId)
        if (!clean) return send(res, 400, { error: 'חסר שם, או יום' })
        const old = items.find((i) => i.id === clean.id)
        items = old ? items.map((i) => (i.id === clean.id ? { ...clean, by: old.by, createdAt: old.createdAt } : i)) : [...items, clean]
      }
      // Old one-time items fall off after a month.
      const monthAgo = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)
      items = items.filter((i) => !i.date || i.date >= monthAgo).slice(-300)
      kvSet('agenda', items)
      return send(res, 200, { items })
    }
    case 'GET /api/coupons/token':
      if (!session.parentId) return send(res, 403, { error: 'רק הורה' })
      return send(res, 200, { token: couponToken() })
    case 'POST /api/sandbox': {
      // Test mode: start = snapshot the real state; end = return to the snapshot (or keep what happened).
      if (!session.parentId) return send(res, 403, { error: 'רק הורה' })
      const { action, restore } = await readJson(req)
      if (action === 'start' && !state.sandbox) {
        kvSet('snapshot', state)
        commit({ ...state, sandbox: { startedAt: Date.now(), by: session.parentId, daysAdvanced: 0 } })
      } else if (action === 'end' && state.sandbox) {
        const snap = kvGet<AppState>('snapshot')
        const { sandbox: _drop, ...current } = state
        void _drop
        // After jumping ahead in time the test data is "from the future" – it can't become the real data.
        if (restore === false && state.sandbox.daysAdvanced > 0) return send(res, 400, { error: 'אחרי קפיצה בזמן אפשר רק לחזור למצב שלפני' })
        commit(restore !== false && snap ? migrate(snap) : current)
      } else return send(res, 400, { error: 'פעולה לא תקינה' })
      return send(res, 200, { ok: true })
    }
    case 'POST /api/products/refresh':
      if (!session.parentId) return send(res, 403, { error: 'רק הורה' })
      return send(res, 200, await syncCatalog())
  }
  return send(res, 404, { error: 'not found' })
}

function handleAction(res: ServerResponse, session: Session, action: Action) {
  if (!action || typeof action !== 'object' || !ACTION_TYPES.has(action.type)) return send(res, 400, { error: 'פעולה לא מוכרת' })
  if (requiresParent(action) && !session.parentId) return send(res, 403, { error: 'צריך אישור הורה (PIN)' })
  // 🔑 A child with a code: only the device signed in as them (or a parent) acts for them.
  const actor = actorOf(state, action)
  if (actor && !session.parentId && session.memberId !== actor && lockedKids().includes(actor)) {
    const name = state.members.find((m) => m.id === actor)?.name ?? ''
    return send(res, 403, { error: `צריך להיכנס עם הקוד של ${name}`, code: 'member' })
  }
  // Parent actions are recorded under the parent who is actually signed in.
  if (action.type === 'shopCheckout') action.memberId = session.parentId!
  if (['payAllowance', 'payout', 'nudge', 'adjust', 'resolveMoneyRequest', 'giveExtra', 'announce', 'review', 'mentorGrant'].includes(action.type)) (action as { by: string }).by = session.parentId!
  try {
    const prev = state
    const next = reducer(state, action)
    if (next === state && action.type === 'complete') {
      const why = completeProblem(state, action) ?? 'לא הצלחנו לסמן – נסו שוב'
      console.log(`[complete] ${new Date().toLocaleString('he-IL')} refused ${action.memberId} ${action.taskId}${action.photo ? ' (photo)' : ''}: ${why}`)
      return send(res, 409, { error: why })
    }
    if (next !== state) {
      commit(next)
      try { afterAction(prev, next) } catch (e) { console.error('[push]', e) }
    }
    return send(res, 200, { rev })
  } catch (e) {
    console.error('[action] rejected', action.type, e)
    return send(res, 400, { error: 'פעולה לא תקינה' })
  }
}

function start() {
  if (!isConfigured()) {
    console.error('\n⚠️  עוד לא הוגדר קוד משפחתי. הריצו קודם: npm run setup\n')
    process.exit(1)
  }
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Frame-Options', 'DENY')
    const path = new URL(req.url ?? '/', 'http://x').pathname
    try {
      if (path.startsWith('/api/')) await api(req, res, path)
      else serveStatic(req, res)
    } catch (e) {
      console.error(e)
      if (!res.headersSent) send(res, 400, { error: 'בקשה לא תקינה' })
    }
  })
  // Keep SSE connections alive through tunnels/proxies.
  setInterval(() => { for (const c of clients) c.write(': ping\n\n') }, 25_000).unref()
  server.on('error', (e: NodeJS.ErrnoException) => {
    if (e.code === 'EADDRINUSE') {
      console.error(`\n⚠️  השרת כבר רץ (פורט ${PORT} תפוס) – כנראה ברקע.\n   לעצירה: scripts\\windows\\stop.cmd   |   למצב: scripts\\windows\\status.cmd\n`)
      process.exit(1)
    }
    throw e
  })
  server.listen(PORT, HOST, () => {
    console.log(`\n🏡 הבית שלנו פועל: http://localhost:${PORT}\n`)
    scheduleCatalogSync()
    void syncMarket()
    scheduleBackups()
    startPushTimers(() => state)
    cleanPhotos()
    setInterval(cleanPhotos, 6 * 3600_000).unref()
    autoAllowance()
    setInterval(autoAllowance, 3600_000).unref()
    setInterval(() => void syncMarket(), 3 * 3600_000).unref()
  })
}

if (process.argv[2] === 'setup') void setup()
else start()
