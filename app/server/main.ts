/**
 * The family server. Runs on the home computer:
 *   - serves the app (built into ../dist)
 *   - keeps the family's state in SQLite and pushes every change to all open devices (Server-Sent Events)
 *   - keeps a daily copy of Shufersal ONLINE's public price file for product search
 *
 *   node dist-server/main.js          start the server
 *   node dist-server/main.js setup    set the family code and the parents' PINs
 */
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { ACTION_TYPES, migrate, reducer, requiresParent, type Action } from '../src/logic/reducer'
import { createSeed } from '../src/seed'
import type { AppState } from '../src/types'
import {
  clientIp, getSession, isConfigured, login, logout, parentLogin, parentLogout, sessionCookie, tooManyAttempts, writeConfig,
  type Session,
} from './auth'
import { kvGet, kvSet } from './db'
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
let rev = kvGet<number>('rev') ?? 0
const clients = new Set<ServerResponse>()

function commit(next: AppState) {
  state = next
  rev++
  kvSet('state', state)
  kvSet('rev', rev)
  const msg = `event: state\ndata: ${JSON.stringify({ rev, state })}\n\n`
  for (const c of clients) c.write(msg)
}

/** How often the family bought each product – bought-before items rank first in search. */
function purchaseCounts() {
  const m = new Map<string, number>()
  for (const o of state.shopping.orders) for (const i of o.items) if (i.code) m.set(i.code, (m.get(i.code) ?? 0) + 1)
  return m
}

// ---------- http helpers ----------

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers })
  res.end(JSON.stringify(body))
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let size = 0
  const chunks: Buffer[] = []
  for await (const c of req) {
    size += (c as Buffer).length
    if (size > 100_000) throw new Error('too large')
    chunks.push(c as Buffer)
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}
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

  const session = getSession(req)
  if (!session) return send(res, 401, { error: 'unauthorized' })

  switch (`${method} ${path}`) {
    case 'GET /api/me':
      return send(res, 200, { parentId: session.parentId })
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
  // Parent actions are recorded under the parent who is actually signed in.
  if (action.type === 'shopCheckout') action.memberId = session.parentId!
  if (action.type === 'payAllowance' || action.type === 'payout') action.by = session.parentId!
  try {
    const next = reducer(state, action)
    if (next !== state) commit(next)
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
  })
}

if (process.argv[2] === 'setup') void setup()
else start()
