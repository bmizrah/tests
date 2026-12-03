/**
 * Shufersal catalog from the chain's public price-transparency site (required by Israeli law),
 * for store 413 "שופרסל ONLINE" – i.e. the prices you pay when ordering on shufersal.co.il.
 *
 * Shufersal offers no public API for carts/orders, so we never log in or touch the shop itself:
 * the app links each product to its page on the Shufersal site, where you add it to the cart.
 */
import { gunzipSync } from 'node:zlib'
import type { Product } from '../src/types'
import { db, kvGet, kvSet } from './db'

export const STORE_ID = Number(process.env.SHUFERSAL_STORE_ID ?? 413)
const LISTING = `https://prices.shufersal.co.il/FileObject/UpdateCategory?catID=2&storeId=${STORE_ID}`

export interface CatalogStatus {
  storeId: number
  count: number
  fileName?: string
  syncedAt?: number
  error?: string
  syncing: boolean
}

let syncing = false
const status = (): CatalogStatus => ({
  storeId: STORE_ID,
  count: (db.prepare('SELECT COUNT(*) AS n FROM products').get() as { n: number }).n,
  syncing,
  ...(kvGet<Omit<CatalogStatus, 'count' | 'syncing' | 'storeId'>>('catalog') ?? {}),
})
export { status as catalogStatus }

const decode = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim()

const tag = (block: string, name: string) => {
  const m = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))
  return m ? decode(m[1]) : ''
}

export function parsePriceFile(xml: string): Product[] {
  const out: Product[] = []
  for (const m of xml.matchAll(/<Item>([\s\S]*?)<\/Item>/g)) {
    const b = m[1]
    const code = tag(b, 'ItemCode')
    const price = Number(tag(b, 'ItemPrice'))
    const name = tag(b, 'ItemName')
    if (!code || !name || !(price > 0)) continue
    out.push({
      code,
      name,
      manufacturer: tag(b, 'ManufactureName').replace(/^לא ידוע$/, ''),
      price,
      unit: tag(b, 'UnitOfMeasure'),
      weighted: tag(b, 'bIsWeighted') === '1',
    })
  }
  return out
}

export async function syncCatalog(): Promise<CatalogStatus> {
  if (syncing) return status()
  syncing = true
  try {
    const listing = await (await fetch(LISTING)).text()
    const links = [...listing.matchAll(/href="(https:\/\/[^"]*PriceFull[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'))
    if (!links.length) throw new Error('לא נמצא קובץ מחירים באתר השקיפות')
    // File names end with a timestamp – take the newest.
    const name = (u: string) => u.match(/PriceFull[\d-]+/)?.[0] ?? ''
    const url = links.sort((a, b) => name(b).localeCompare(name(a)))[0]
    const res = await fetch(url)
    if (!res.ok) throw new Error(`הורדת קובץ המחירים נכשלה (${res.status})`)
    const products = parsePriceFile(gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8'))
    if (products.length < 1000) throw new Error(`קובץ המחירים נראה חסר (${products.length} מוצרים)`)

    const insert = db.prepare('INSERT OR REPLACE INTO products (code, name, manufacturer, price, unit, weighted) VALUES (?, ?, ?, ?, ?, ?)')
    db.exec('BEGIN')
    try {
      db.exec('DELETE FROM products')
      for (const p of products) insert.run(p.code, p.name, p.manufacturer, p.price, p.unit, p.weighted ? 1 : 0)
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
    kvSet('catalog', { fileName: name(url), syncedAt: Date.now() })
    console.log(`[shufersal] ${products.length} מוצרים עודכנו (${name(url)})`)
  } catch (e) {
    const prev = kvGet<object>('catalog') ?? {}
    kvSet('catalog', { ...prev, error: e instanceof Error ? e.message : String(e) })
    console.error('[shufersal] sync failed:', e)
  } finally {
    syncing = false
  }
  return status()
}

/** Refresh on start if stale, then once a day after 05:00 (Shufersal publishes overnight). */
export function scheduleCatalogSync() {
  const due = () => {
    const s = status()
    if (!s.syncedAt || s.count === 0) return true
    const last = new Date(s.syncedAt)
    const now = new Date()
    return now.getHours() >= 5 && last.toDateString() !== now.toDateString()
  }
  if (due()) void syncCatalog()
  setInterval(() => due() && void syncCatalog(), 60 * 60 * 1000).unref()
}

type Row = { code: string; name: string; manufacturer: string; price: number; unit: string; weighted: number }

/**
 * Search by every word (in name or manufacturer). Ranking: things the family bought before,
 * then names that start with the first word, then shorter (more generic) names.
 */
export function searchProducts(q: string, boost: Map<string, number>, limit = 30): Product[] {
  const words = q.trim().split(/\s+/).filter(Boolean).slice(0, 5)
  if (!words.length) return []
  const where = words.map(() => "(name LIKE ? ESCAPE '\\' OR manufacturer LIKE ? ESCAPE '\\')").join(' AND ')
  const args = words.flatMap((w) => {
    const like = `%${w.replace(/[\\%_]/g, (c) => '\\' + c)}%`
    return [like, like]
  })
  const rows = db.prepare(`SELECT * FROM products WHERE ${where} LIMIT 400`).all(...args) as Row[]
  const first = words[0]
  const score = (r: Row) => (boost.get(r.code) ?? 0) * 100 + (r.name.startsWith(first) ? 50 : 0) - r.name.length
  return rows
    .sort((a, b) => score(b) - score(a))
    .slice(0, limit)
    .map((r) => ({ code: r.code, name: r.name, manufacturer: r.manufacturer, price: r.price, unit: r.unit, weighted: !!r.weighted }))
}
