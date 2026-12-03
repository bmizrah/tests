import { useEffect, useMemo, useState } from 'react'
import { Avatar, Empty, Section, btnPrimary, inputCls } from '../components/ui'
import { api, useStore } from '../store'
import type { Member, Product } from '../types'

/**
 * Shufersal has no public ordering API, so the cart itself is filled on their site:
 * each item links to its product page (by barcode), and a parent ticks it off here once it's in the cart.
 * Prices come from Shufersal's public price-transparency file for the ONLINE store, refreshed daily.
 */
/**
 * Shufersal's online product code is "P_" + barcode (verified: /online/he/p/P_7290004131074).
 * Older Israeli products whose barcode starts with 7290000 use a shortened code instead:
 * 7290000066318 (Bamba) → P_66318.
 */
export function shufersalCode(barcode: string): string {
  const m = barcode.match(/^7290000(\d+)$/)
  return `P_${m ? m[1].replace(/^0+/, '') : barcode}`
}
export const shufersalProductUrl = (code: string) => `https://www.shufersal.co.il/online/he/p/${shufersalCode(code)}`
export const shufersalSearchUrl = (q: string) => `https://www.shufersal.co.il/online/he/search?text=${encodeURIComponent(q)}`

const money = (n: number) => `₪${n.toFixed(2).replace(/\.00$/, '')}`

interface CatalogStatus { count: number; syncedAt?: number; error?: string; syncing: boolean }

export function Shopping({ member, isParent }: { member: Member; isParent: boolean }) {
  const { state, dispatch } = useStore()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Product[]>([])
  const [searching, setSearching] = useState(false)
  const [catalog, setCatalog] = useState<CatalogStatus | null>(null)
  const [cartMode, setCartMode] = useState(false)
  const { items, orders } = state.shopping
  const byId = (id: string) => state.members.find((m) => m.id === id)

  useEffect(() => { api<CatalogStatus>('/api/products/status').then((r) => r.ok && setCatalog(r.data)) }, [])

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) { setResults([]); return }
    setSearching(true)
    const t = setTimeout(async () => {
      const r = await api<{ products: Product[] }>(`/api/products/search?q=${encodeURIComponent(term)}`).catch(() => null)
      setResults(r?.ok ? r.data.products : [])
      setSearching(false)
    }, 250)
    return () => clearTimeout(t)
  }, [q])

  /** The family's regulars: most frequently ordered products. */
  const regulars = useMemo(() => {
    const count = new Map<string, { name: string; code?: string; price?: number; n: number }>()
    for (const o of orders) for (const i of o.items) {
      const k = i.code ?? i.name
      const e = count.get(k)
      count.set(k, { name: i.name, code: i.code, price: i.price, n: (e?.n ?? 0) + 1 })
    }
    const onList = new Set(items.map((i) => i.code ?? i.name))
    return [...count.entries()].filter(([k]) => !onList.has(k)).sort((a, b) => b[1].n - a[1].n).slice(0, 12).map(([, v]) => v)
  }, [orders, items])

  const add = (p: { name: string; code?: string; price?: number; unit?: string }) => {
    dispatch({ type: 'shopAdd', item: p, memberId: member.id })
    setQ('')
    setResults([])
  }

  const total = items.reduce((s, i) => s + (i.price ?? 0) * i.qty, 0)
  const inCart = items.filter((i) => i.inCart)
  const unpriced = items.filter((i) => i.price === undefined).length

  return (
    <>
      {/* Search */}
      <div className="mb-5">
        <div className="relative">
          <input className={`${inputCls} text-lg pr-10`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="מה נגמר? למשל: חלב, במבה, עגבניות" />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
        </div>
        {q.trim().length >= 2 && (
          <div className="mt-2 bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 max-h-[60vh] overflow-y-auto shadow-sm">
            {results.map((p) => (
              <button key={p.code} onClick={() => add(p)} className="w-full text-right p-3 flex items-center gap-3 active:bg-slate-50">
                <div className="flex-1 min-w-0">
                  <div className="font-medium leading-snug">{p.name}</div>
                  {/* UnitOfMeasure in the price file is the comparison unit (e.g. "100 גרם"), not the pack size – so it is not shown. */}
                  {p.manufacturer && <div className="text-xs text-slate-500 truncate">{p.manufacturer}</div>}
                </div>
                <span className="text-sm font-semibold text-slate-700">{money(p.price)}</span>
                <span className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center text-lg">+</span>
              </button>
            ))}
            {!searching && results.length === 0 && <div className="p-3 text-sm text-slate-400">לא נמצא בקטלוג של שופרסל</div>}
            <button onClick={() => add({ name: q.trim() })} className="w-full text-right p-3 text-sm text-indigo-700">
              + להוסיף "{q.trim()}" כמו שזה, בלי מוצר ספציפי
            </button>
          </div>
        )}
      </div>

      {regulars.length > 0 && !q && (
        <Section title="⭐ הקבועים שלנו">
          <div className="flex flex-wrap gap-2">
            {regulars.map((r) => (
              <button key={r.code ?? r.name} onClick={() => add(r)} className="rounded-full bg-white border border-slate-200 px-3 py-1.5 text-sm">
                + {r.name}
              </button>
            ))}
          </div>
        </Section>
      )}

      <Section title="🛒 רשימת הקניות" aside={items.length ? `${items.length} פריטים · כ-${money(total)}${unpriced ? ' +' : ''}` : undefined}>
        {isParent && items.length > 0 && (
          <button onClick={() => setCartMode((v) => !v)}
            className={`w-full mb-3 rounded-2xl p-3 font-semibold ${cartMode ? 'bg-slate-900 text-white' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}`}>
            {cartMode ? `מצב הזמנה פעיל · ${inCart.length}/${items.length} בעגלה` : '🛍️ להתחיל הזמנה בשופרסל'}
          </button>
        )}
        <div className="grid gap-2">
          {items.length === 0 && <Empty>הרשימה ריקה. מה נגמר בבית?</Empty>}
          {items.map((i) => {
            const by = byId(i.addedBy)
            const url = i.code ? shufersalProductUrl(i.code) : shufersalSearchUrl(i.name)
            return (
              <div key={i.id} className={`bg-white rounded-2xl border p-3 flex items-center gap-3 ${i.inCart ? 'border-emerald-300 bg-emerald-50/50' : 'border-slate-200'}`}>
                {cartMode ? (
                  <button onClick={() => dispatch({ type: 'shopToggleCart', id: i.id })} aria-label="בעגלה"
                    className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center ${i.inCart ? 'bg-emerald-500 text-white' : 'border-2 border-slate-300'}`}>
                    {i.inCart ? '✓' : ''}
                  </button>
                ) : by && <Avatar member={by} size="sm" />}
                <div className="flex-1 min-w-0">
                  <div className={`font-medium leading-snug ${i.inCart ? 'line-through text-slate-400' : ''}`}>{i.name}</div>
                  <div className="text-xs text-slate-500">
                    {i.price !== undefined ? `${money(i.price)}${i.qty > 1 ? ` × ${i.qty} = ${money(i.price * i.qty)}` : ''}` : 'בלי מוצר ספציפי'}
                  </div>
                </div>
                {cartMode ? (
                  <div className="shrink-0 flex items-center gap-1">
                    <a href={url} target="_blank" rel="noopener noreferrer"
                      className="rounded-xl bg-rose-600 text-white text-sm font-semibold px-3 py-2">שופרסל ↗</a>
                    {i.code && (
                      <a href={shufersalSearchUrl(i.name)} target="_blank" rel="noopener noreferrer" title="לא נפתח? חיפוש בשופרסל"
                        aria-label="חיפוש בשופרסל" className="rounded-xl bg-rose-50 text-rose-700 text-sm px-2.5 py-2">🔍</a>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => dispatch({ type: 'shopQty', id: i.id, qty: i.qty - 1 })} className="w-8 h-8 rounded-full bg-slate-100" aria-label="פחות">−</button>
                    <span className="w-6 text-center font-semibold">{i.qty}</span>
                    <button onClick={() => dispatch({ type: 'shopQty', id: i.id, qty: i.qty + 1 })} className="w-8 h-8 rounded-full bg-slate-100" aria-label="עוד">+</button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {cartMode && (
          <>
            <p className="text-xs text-slate-500 mt-3 px-1">
              "שופרסל ↗" פותח את המוצר באתר (ואם לא נפתח, 🔍 מחפש אותו). מוסיפים לעגלה שם, ומסמנים ✓ כאן. כשמסיימים, ההזמנה נשמרת בהיסטוריה ומה שלא סומן נשאר ברשימה לפעם הבאה.
            </p>
            <button className={`${btnPrimary} w-full mt-3`} disabled={!inCart.length}
              onClick={() => { if (confirm(`לסגור הזמנה עם ${inCart.length} פריטים?`)) { dispatch({ type: 'shopCheckout', memberId: member.id }); setCartMode(false) } }}>
              ✅ סיימתי להזמין ({inCart.length})
            </button>
          </>
        )}
      </Section>

      {isParent && orders.length > 0 && (
        <Section title="הזמנות קודמות">
          <div className="grid gap-2">
            {orders.slice(-5).reverse().map((o) => (
              <div key={o.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex justify-between text-sm">
                <span>{new Date(o.at).toLocaleDateString('he-IL')} · {o.items.length} פריטים · {byId(o.by)?.name}</span>
                <span className="font-semibold">{money(o.total)}</span>
              </div>
            ))}
          </div>
        </Section>
      )}

      <CatalogLine catalog={catalog} isParent={isParent} onRefresh={async () => {
        setCatalog((c) => (c ? { ...c, syncing: true } : c))
        const r = await api<CatalogStatus>('/api/products/refresh', { method: 'POST' })
        if (r.ok) setCatalog(r.data)
      }} />
    </>
  )
}

function CatalogLine({ catalog, isParent, onRefresh }: { catalog: CatalogStatus | null; isParent: boolean; onRefresh: () => void }) {
  if (!catalog) return null
  const when = catalog.syncedAt ? new Date(catalog.syncedAt).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' }) : 'עוד לא'
  return (
    <div className="text-xs text-slate-400 text-center pb-4">
      מחירי שופרסל ONLINE · {catalog.count.toLocaleString('he-IL')} מוצרים · עודכן {when}
      {catalog.error && <div className="text-rose-500">שגיאה בעדכון האחרון: {catalog.error}</div>}
      {isParent && (
        <button onClick={onRefresh} disabled={catalog.syncing} className="block mx-auto mt-1 text-indigo-600 disabled:opacity-50">
          {catalog.syncing ? 'מעדכן…' : 'לעדכן עכשיו'}
        </button>
      )}
    </div>
  )
}
