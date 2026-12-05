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

/** Download the newest file of a kind (PriceFull / PromoFull) for our store from the transparency site. */
async function newestFile(catId: number, kind: string): Promise<{ name: string; xml: string }> {
  const listing = await (await fetch(LISTING.replace('catID=2', `catID=${catId}`))).text()
  const links = [...listing.matchAll(new RegExp(`href="(https://[^"]*${kind}[^"]*)"`, 'g'))].map((m) => m[1].replace(/&amp;/g, '&'))
  if (!links.length) throw new Error(`לא נמצא קובץ ${kind} באתר השקיפות`)
  // File names end with a timestamp – take the newest.
  const name = (u: string) => u.match(new RegExp(`${kind}[\\d-]+`))?.[0] ?? ''
  const url = links.sort((a, b) => name(b).localeCompare(name(a)))[0]
  const res = await fetch(url)
  if (!res.ok) throw new Error(`הורדת ${kind} נכשלה (${res.status})`)
  return { name: name(url), xml: gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8') }
}

interface PromoRow { code: string; promoId: string; description: string; minQty: number; total: number; ends: string }

/**
 * Deals for everyone: no club card, no coupon, no minimum basket, active now, with a real price.
 * DiscountedPrice is the price for MinQty units ("2ב25" → MinQty 2, DiscountedPrice 25).
 */
export function parsePromoFile(xml: string, now = new Date()): PromoRow[] {
  const iso = now.toISOString().slice(0, 19)
  const out: PromoRow[] = []
  for (const m of xml.matchAll(/<Promotion>([\s\S]*?)<\/Promotion>/g)) {
    const p = m[1]
    if (!tag(p, 'ClubID').startsWith('0') || tag(p, 'AdditionalIsCoupon') === '1') continue
    if (Number(tag(p, 'MinPurchaseAmount')) > 0) continue
    const start = tag(p, 'PromotionStartDateTime'), end = tag(p, 'PromotionEndDateTime')
    if (start > iso || end < iso) continue
    const description = tag(p, 'PromotionDescription').replace(/-?ישי?ר?$/, '').replace(/^(ב\.|בי)\s+/, '').trim()
    for (const it of p.matchAll(/<PromotionItem>([\s\S]*?)<\/PromotionItem>/g)) {
      const code = tag(it[1], 'ItemCode')
      const minQty = Number(tag(it[1], 'MinQty')) || 1
      const total = Number(tag(it[1], 'DiscountedPrice'))
      if (!code || !(total > 0)) continue
      out.push({ code, promoId: tag(p, 'PromotionID'), description, minQty, total, ends: end.slice(0, 10) })
    }
  }
  return out
}

async function syncPromos() {
  try {
    const { name, xml } = await newestFile(4, 'PromoFull')
    const rows = parsePromoFile(xml)
    if (rows.length < 100) throw new Error(`קובץ המבצעים נראה חסר (${rows.length})`)
    const insert = db.prepare('INSERT OR REPLACE INTO promos (code, promo_id, description, min_qty, total, ends) VALUES (?, ?, ?, ?, ?, ?)')
    db.exec('BEGIN')
    try {
      db.exec('DELETE FROM promos')
      for (const r of rows) insert.run(r.code, r.promoId, r.description, r.minQty, r.total, r.ends)
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
    kvSet('promos', { fileName: name, syncedAt: Date.now(), count: rows.length })
    console.log(`[shufersal] ${rows.length} מבצעים עודכנו (${name})`)
  } catch (e) {
    console.error('[shufersal] promo sync failed:', e)
  }
}

type DealRow = { code: string; description: string; min_qty: number; total: number; ends: string; price: number; name: string }

/** Best deal per product (lowest price per unit), only when it is really cheaper than the regular price. */
export function dealsFor(codes: string[]): Map<string, DealRow> {
  const out = new Map<string, DealRow>()
  if (!codes.length) return out
  const today = new Date().toISOString().slice(0, 10)
  const rows = db.prepare(
    `SELECT pr.code, pr.description, pr.min_qty, pr.total, pr.ends, p.price, p.name
     FROM promos pr JOIN products p ON p.code = pr.code
     WHERE pr.code IN (${codes.map(() => '?').join(',')}) AND pr.ends >= ?`,
  ).all(...codes, today) as DealRow[]
  for (const r of rows) {
    if (r.total / r.min_qty >= r.price * 0.98) continue
    const best = out.get(r.code)
    if (!best || r.total / r.min_qty < best.total / best.min_qty) out.set(r.code, r)
  }
  return out
}

export const toDeal = (r: DealRow) => ({
  description: r.description, minQty: r.min_qty, total: r.total, unitPrice: Math.round((r.total / r.min_qty) * 100) / 100, ends: r.ends,
})

export async function syncCatalog(): Promise<CatalogStatus> {
  if (syncing) return status()
  syncing = true
  try {
    const { name: fileName, xml } = await newestFile(2, 'PriceFull')
    const products = parsePriceFile(xml)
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
    kvSet('catalog', { fileName, syncedAt: Date.now() })
    console.log(`[shufersal] ${products.length} מוצרים עודכנו (${fileName})`)
    await syncPromos()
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
  else if (!kvGet('promos')) void syncPromos() // catalog is fresh but deals were never loaded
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
  const top = rows.sort((a, b) => score(b) - score(a)).slice(0, limit)
  const deals = dealsFor(top.map((r) => r.code))
  return top.map((r) => {
    const d = deals.get(r.code)
    return { code: r.code, name: r.name, manufacturer: r.manufacturer, price: r.price, unit: r.unit, weighted: !!r.weighted, ...(d ? { deal: toDeal(d) } : {}) }
  })
}
