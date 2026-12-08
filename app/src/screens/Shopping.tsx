import { Fragment, useEffect, useMemo, useState } from 'react'
import { Avatar, Empty, Section, Sheet, btnGhost, btnPrimary, inputCls } from '../components/ui'
import { bookmarklet, cartCode, cartLines, cartUrl, shufersalCode } from '../lib/shufersalCart'
import { api, useStore } from '../store'
import type { Deal, FamilyCoupon, FamilyDeal, Member, Product, ShoppingItem } from '../types'
import { byDept } from '../lib/aisles'

/**
 * Shufersal has no public ordering API. The whole list goes to the cart through a bookmarklet the parent
 * installs once (lib/shufersalCart.ts); each item also links to its product page as a fallback.
 * Prices and deals come from Shufersal's public price-transparency files for the ONLINE store, refreshed daily.
 */
const shufersalProductUrl = (code: string) => `https://www.shufersal.co.il/online/he/p/${shufersalCode(code)}`
export const shufersalSearchUrl = (q: string) => `https://www.shufersal.co.il/online/he/search?text=${encodeURIComponent(q)}`

const money = (n: number) => `₪${n.toFixed(2).replace(/\.00$/, '')}`

/** "2 ב-₪25" or "₪9.90" */
const dealLabel = (d: Deal) => (d.minQty > 1 ? `${d.minQty} ב-${money(d.total)}` : money(d.total))
const shortDate = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7)

function DealTag({ deal, qty }: { deal: Deal; qty?: number }) {
  return (
    <div className="text-xs text-rose-700 font-medium">
      🏷️ מבצע: {dealLabel(deal)} · עד {shortDate(deal.ends)}
      {qty !== undefined && qty < deal.minQty && <span className="text-slate-500 font-normal"> (צריך {deal.minQty} כדי לקבל אותו)</span>}
    </div>
  )
}

interface CatalogStatus { count: number; syncedAt?: number; error?: string; syncing: boolean }

export function Shopping({ member, isParent }: { member: Member; isParent: boolean }) {
  const { state, dispatch } = useStore()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Product[]>([])
  const [searching, setSearching] = useState(false)
  const [catalog, setCatalog] = useState<CatalogStatus | null>(null)
  const [cartMode, setCartMode] = useState(false)
  const [deals, setDeals] = useState<FamilyDeal[]>([])
  const [install, setInstall] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const { items: allItems, orders } = state.shopping
  const basket = state.shopping.basket ?? []
  // Children's requests wait for a parent before they count as the list.
  const items = allItems.filter((i) => !i.pending)
  const requested = allItems.filter((i) => i.pending)
  const byId = (id: string) => state.members.find((m) => m.id === id)
  const key = (x: { code?: string; name: string }) => x.code ?? x.name
  const inBasket = new Set(basket.map(key))
  const onList = new Set(allItems.map(key))
  const missingFromBasket = basket.filter((b) => !onList.has(key(b)))
  const ranOutRecently = items.filter((i) => i.ranOut && i.addedAt > Date.now() - 2 * 864e5)

  useEffect(() => { api<CatalogStatus>('/api/products/status').then((r) => r.ok && setCatalog(r.data)) }, [])
  // Deals on what we buy – refreshed when the list changes (a new product may have a deal).
  const codesKey = items.map((i) => i.code ?? '').join(',')
  useEffect(() => { api<{ deals: FamilyDeal[] }>('/api/products/deals').then((r) => r.ok && setDeals(r.data.deals)).catch(() => {}) }, [codesKey])
  const dealOf = useMemo(() => new Map(deals.map((d) => [d.code, d])), [deals])
  // Personal coupons from the parent's Shufersal account (sent by the bookmarklet when it runs there).
  const [coupons, setCoupons] = useState<{ syncedAt: number | null; coupons: FamilyCoupon[] } | null>(null)
  const [allCoupons, setAllCoupons] = useState(false)
  useEffect(() => { if (isParent) api<{ syncedAt: number | null; coupons: FamilyCoupon[] }>('/api/coupons').then((r) => r.ok && setCoupons(r.data)).catch(() => {}) }, [codesKey, isParent])
  const couponOf = useMemo(() => {
    const m = new Map<string, FamilyCoupon>()
    for (const c of coupons?.coupons ?? []) for (const x of c.matches) if (!m.has(x.code)) m.set(x.code, c)
    return m
  }, [coupons])
  const ourCoupons = (coupons?.coupons ?? []).filter((c) => c.matches.length)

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

  /** Everything ordered before and not on the list now, most frequent first (qty = last time's qty). */
  const regulars = useMemo(() => {
    const count = new Map<string, { name: string; code?: string; price?: number; qty: number; n: number }>()
    for (const o of orders) for (const i of o.items) {
      const k = i.code ?? i.name
      const e = count.get(k)
      count.set(k, { name: i.name, code: i.code, price: i.price, qty: i.qty, n: (e?.n ?? 0) + 1 })
    }
    const onList = new Set(items.map((i) => i.code ?? i.name))
    return [...count.entries()].filter(([k]) => !onList.has(k)).sort((a, b) => b[1].n - a[1].n).map(([, v]) => v)
  }, [orders, items])
  /** Bought in more than one order → suggested for this order. */
  const suggested = regulars.filter((r) => r.n > 1)
  const others = regulars.filter((r) => r.n === 1).slice(0, 12)

  const add = (p: { name: string; code?: string; price?: number; unit?: string; qty?: number }, ranOut?: boolean) => {
    dispatch({ type: 'shopAdd', item: p, memberId: member.id, ranOut })
    setQ('')
    setResults([])
  }

  const total = items.reduce((s, i) => s + (i.price ?? 0) * i.qty, 0)
  const inCart = items.filter((i) => i.inCart)
  const unpriced = items.filter((i) => i.price === undefined).length
  const onListCodes = new Set(items.map((i) => i.code))

  /** Open Shufersal with the list in the address (and on the clipboard), for the bookmarklet to add. */
  const toCart = async () => {
    const todo = items.filter((i) => !i.inCart)
    const lines = cartLines(todo)
    const noCode = todo.filter((i) => !i.code).map((i) => i.name)
    try { await navigator.clipboard.writeText(cartCode(lines)) } catch { /* the address still carries the list */ }
    window.open(cartUrl(lines), '_blank', 'noopener')
    setCartMode(true)
    setSent(noCode.length ? `שימו לב: ${noCode.join(', ')} – בלי מוצר ספציפי, צריך להוסיף ידנית.` : '')
  }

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
                  {p.deal && <DealTag deal={p.deal} />}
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

      {!q && !isParent && (basket.length > 0 || regulars.length > 0) && (
        <Section title="🔔 נגמר משהו?" aside="לחיצה = נכנס לרשימה">
          <div className="flex flex-wrap gap-2">
            {(basket.length ? missingFromBasket : regulars.slice(0, 12)).map((r) => (
              <button key={key(r)} onClick={() => add({ ...r, qty: r.qty || 1 }, true)} className="rounded-full bg-white border border-amber-300 px-3 py-1.5 text-sm">
                🔔 {r.name}
              </button>
            ))}
            {basket.length > 0 && missingFromBasket.length === 0 && <span className="text-sm text-slate-500">הכול כבר ברשימה 👍</span>}
          </div>
          <p className="text-xs text-slate-400 mt-2">משהו אחר? מחפשים למעלה – וזה נשלח להורים לאישור.</p>
        </Section>
      )}

      {!q && requested.length > 0 && (
        <Section title={isParent ? '🙋 בקשות של הילדים' : '🙋 מחכה לאישור של ההורים'} aside={requested.length}>
          <div className="grid gap-2">
            {requested.map((i) => (
              <div key={i.id} className="bg-amber-50 rounded-2xl border border-amber-200 p-3 flex items-center gap-3">
                {byId(i.addedBy) && <Avatar member={byId(i.addedBy)!} size="sm" />}
                <div className="flex-1 min-w-0">
                  <div className="font-medium leading-snug">{i.name}{i.qty > 1 ? ` ×${i.qty}` : ''}</div>
                  <div className="text-xs text-slate-500">{byId(i.addedBy)?.name}{i.price !== undefined ? ` · ${money(i.price * i.qty)}` : ''}</div>
                </div>
                {isParent ? (
                  <>
                    <button onClick={() => dispatch({ type: 'shopRemove', id: i.id })} className="w-10 h-10 rounded-full bg-white border border-slate-200" aria-label="לא הפעם">✕</button>
                    <button onClick={() => dispatch({ type: 'shopApprove', id: i.id })} className="w-10 h-10 rounded-full bg-emerald-500 text-white" aria-label="לאשר">✓</button>
                  </>
                ) : i.addedBy === member.id && (
                  <button onClick={() => dispatch({ type: 'shopRemove', id: i.id })} className="text-xs text-slate-500 px-2">ביטול</button>
                )}
              </div>
            ))}
          </div>
          {isParent && requested.length > 1 && (
            <button onClick={() => requested.forEach((i) => dispatch({ type: 'shopApprove', id: i.id }))} className="w-full mt-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold py-2.5">
              ✓ לאשר הכול ({requested.length})
            </button>
          )}
        </Section>
      )}

      {isParent && !q && (
        <Section title="🧺 הסל הקבוע" aside={basket.length ? `${basket.length} מוצרים` : undefined}>
          {basket.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-3 text-sm text-slate-600">
              מה קונים כל פעם? לוחצים על ☆ ליד מוצר ברשימה – והוא נכנס לסל הקבוע. אחר כך לחיצה אחת מוסיפה את כל מה שחסר.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-3">
              <div className="flex flex-wrap gap-1.5 mb-3">
                {basket.map((b) => onList.has(key(b))
                  ? <span key={key(b)} className="rounded-full bg-emerald-50 text-emerald-800 px-3 py-1.5 text-sm">✓ {b.name}</span>
                  : <button key={key(b)} onClick={() => add(b)} className="rounded-full bg-slate-50 border border-slate-200 px-3 py-1.5 text-sm">+ {b.name}{b.qty > 1 ? ` ×${b.qty}` : ''}</button>)}
              </div>
              <button className={`${btnPrimary} w-full`} disabled={!missingFromBasket.length} onClick={() => missingFromBasket.forEach((b) => add(b))}>
                {missingFromBasket.length ? `🧺 להוסיף את מה שחסר (${missingFromBasket.length})` : '✓ כל הסל כבר ברשימה'}
              </button>
            </div>
          )}
        </Section>
      )}

      {suggested.length > 0 && !q && (
        <Section title="💡 מומלץ להזמנה" aside="קניתם כמה פעמים">
          <div className="bg-white rounded-2xl border border-slate-200 p-3">
            <div className="flex flex-wrap gap-2 mb-3">
              {suggested.map((r) => {
                const d = r.code ? dealOf.get(r.code) : undefined
                return (
                  <button key={r.code ?? r.name} onClick={() => add(r)}
                    className={`rounded-full border px-3 py-1.5 text-sm ${d ? 'border-rose-300 bg-rose-50' : 'border-slate-200 bg-slate-50'}`}>
                    + {r.name}{r.qty > 1 ? ` ×${r.qty}` : ''}{d ? ' 🏷️' : ''}
                  </button>
                )
              })}
            </div>
            <button className={`${btnPrimary} w-full`} onClick={() => suggested.forEach((r) => add(r))}>
              להוסיף את כולם לרשימה ({suggested.length})
            </button>
          </div>
        </Section>
      )}

      {others.length > 0 && !q && (
        <Section title="⭐ קנינו בעבר">
          <div className="flex flex-wrap gap-2">
            {others.map((r) => (
              <button key={r.code ?? r.name} onClick={() => add({ ...r, qty: 1 })} className="rounded-full bg-white border border-slate-200 px-3 py-1.5 text-sm">
                + {r.name}{r.code && dealOf.get(r.code) ? ' 🏷️' : ''}
              </button>
            ))}
          </div>
        </Section>
      )}

      {deals.length > 0 && !q && (
        <Section title="🏷️ מבצעים על מה שאתם קונים" aside={`${deals.length}`}>
          <div className="grid gap-2">
            {deals.slice(0, 8).map((d) => (
              <div key={d.code} className="bg-white rounded-2xl border border-rose-200 p-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="font-medium leading-snug">{d.name}</div>
                  <div className="text-xs text-rose-700 font-medium">
                    {dealLabel(d)} · {money(d.unitPrice)} ליחידה במקום {money(d.price)} (חיסכון {d.savingPct}%)
                  </div>
                  <div className="text-xs text-slate-400 truncate">{d.description} · עד {shortDate(d.ends)}</div>
                </div>
                {onListCodes.has(d.code)
                  ? <span className="text-xs text-emerald-700 shrink-0">✓ ברשימה</span>
                  : <button onClick={() => add({ name: d.name, code: d.code, price: d.price, qty: d.minQty })}
                      className="shrink-0 rounded-xl bg-rose-600 text-white text-sm font-semibold px-3 py-2">+ {d.minQty > 1 ? d.minQty : ''}</button>}
              </div>
            ))}
          </div>
        </Section>
      )}

      {isParent && coupons && !q && (
        <Section title="🎟️ קופונים בחשבון שופרסל שלכם" aside={coupons.coupons.length ? `${coupons.coupons.length}` : undefined}>
          {coupons.syncedAt === null ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-3 text-sm text-slate-600">
              עוד לא נבדק. בפעם הבאה שלוחצים על "הבית שלנו" באתר שופרסל, הקופונים מהחשבון שלכם יופיעו כאן –
              וקופון על מוצר שבעגלה מופעל לבד.
            </div>
          ) : (
            <div className="grid gap-2">
              {ourCoupons.length === 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 p-3 text-sm text-slate-600">אין כרגע קופון על מוצרים שאתם קונים.</div>
              )}
              {(allCoupons ? coupons.coupons : ourCoupons).map((c) => (
                <div key={c.id} className={`bg-white rounded-2xl border p-3 ${c.matches.length ? 'border-violet-300' : 'border-slate-200'}`}>
                  <div className="font-medium leading-snug">{c.title}</div>
                  <div className="text-xs text-slate-500">
                    {c.type}{c.expires ? ` · עד ${new Date(c.expires).toLocaleDateString('he-IL')}` : ''}
                    {c.activated ? <span className="text-emerald-700 font-medium"> · ✓ מופעל</span> : c.matches.length ? ' · יופעל לבד כשהמוצר בעגלה' : ''}
                  </div>
                  {c.matches.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {c.matches.map((m) => onListCodes.has(m.code)
                        ? <span key={m.code} className="text-xs rounded-full bg-emerald-50 text-emerald-800 px-2 py-0.5">✓ {m.name}</span>
                        : <button key={m.code} onClick={() => add({ name: m.name, code: m.code })}
                            className="text-xs rounded-full bg-violet-50 text-violet-800 border border-violet-200 px-2 py-0.5">+ {m.name}</button>)}
                    </div>
                  )}
                </div>
              ))}
              {coupons.coupons.length > ourCoupons.length && (
                <button className="text-xs text-indigo-600" onClick={() => setAllCoupons((v) => !v)}>
                  {allCoupons ? 'להציג רק מה שאתם קונים' : `לכל הקופונים בחשבון (${coupons.coupons.length})`}
                </button>
              )}
              <div className="text-xs text-slate-400">
                עודכן {new Date(coupons.syncedAt).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })} · מתעדכן בכל לחיצה על "הבית שלנו" באתר שופרסל
              </div>
            </div>
          )}
        </Section>
      )}

      <Section title="🛒 רשימת הקניות" aside={items.length ? `${items.length} פריטים · כ-${money(total)}${unpriced ? ' +' : ''}` : undefined}>
        {isParent && items.length > 0 && (
          <div className="mb-3 grid gap-2">
            <button onClick={toCart} className="w-full rounded-2xl p-3 font-bold bg-rose-600 text-white">
              🛒 להוסיף הכול לעגלה בשופרסל
            </button>
            <button onClick={() => setInstall(true)} className="text-xs text-slate-500 underline">
              פעם ראשונה? כך מתקינים את כפתור "הבית שלנו" בדפדפן
            </button>
            {sent !== null && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-sm text-emerald-900">
                שופרסל נפתח בלשונית חדשה. שם לוחצים על הכפתור "הבית שלנו" שבמועדפים, והכול נכנס לעגלה.
                אם מבקשים קוד – הוא כבר הועתק, רק להדביק.
                {sent && <div className="mt-1 text-amber-800">{sent}</div>}
                <button className="block mt-2 font-semibold text-emerald-800 underline"
                  onClick={() => { items.filter((i) => !i.inCart && i.code).forEach((i) => dispatch({ type: 'shopToggleCart', id: i.id })); setSent(null) }}>
                  ✓ זה נכנס לעגלה – לסמן הכול
                </button>
              </div>
            )}
            <button onClick={() => setCartMode((v) => !v)}
              className={`w-full rounded-2xl p-3 font-semibold ${cartMode ? 'bg-slate-900 text-white' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}`}>
              {cartMode ? `מצב הזמנה פעיל · ${inCart.length}/${items.length} בעגלה` : '🛍️ להוסיף מוצר-מוצר וסימון ✓'}
            </button>
          </div>
        )}
        {isParent && ranOutRecently.length > 0 && (
          <div className="mb-3 rounded-2xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
            🔔 <b>נגמר בבית:</b> {ranOutRecently.map((i) => `${i.name} (${byId(i.addedBy)?.name ?? ''})`).join(', ')}
          </div>
        )}
        <div className="grid gap-2">
          {items.length === 0 && <Empty>הרשימה ריקה. מה נגמר בבית?</Empty>}
          {byDept(items).map((g) => (<Fragment key={g.dept.id}>
          {items.length > 3 && <div className="text-xs font-semibold text-slate-500 mt-1 px-1">{g.dept.icon} {g.dept.label}</div>}
          {g.items.map((i: ShoppingItem) => {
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
                  {i.ranOut && <div className="text-xs text-amber-700">🔔 {by?.name} סימן/ה שנגמר</div>}
                  <div className="text-xs text-slate-500">
                    {i.price !== undefined ? `${money(i.price)}${i.qty > 1 ? ` × ${i.qty} = ${money(i.price * i.qty)}` : ''}` : 'בלי מוצר ספציפי'}
                  </div>
                  {i.code && dealOf.get(i.code) && <DealTag deal={dealOf.get(i.code)!} qty={i.qty} />}
                  {i.code && couponOf.get(i.code) && (
                    <div className="text-xs text-violet-700 font-medium">🎟️ קופון: {couponOf.get(i.code)!.title}{couponOf.get(i.code)!.activated ? ' ✓' : ''}</div>
                  )}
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
                    {isParent && (
                      <button onClick={() => dispatch({ type: 'basketToggle', item: { name: i.name, code: i.code, price: i.price, qty: i.qty } })}
                        className={`w-8 h-8 rounded-full ${inBasket.has(key(i)) ? 'text-amber-500' : 'text-slate-300'}`} aria-label={inBasket.has(key(i)) ? 'להוציא מהסל הקבוע' : 'להכניס לסל הקבוע'}
                        title="הסל הקבוע">{inBasket.has(key(i)) ? '★' : '☆'}</button>
                    )}
                    <button onClick={() => dispatch({ type: 'shopQty', id: i.id, qty: i.qty - 1 })} className="w-8 h-8 rounded-full bg-slate-100" aria-label="פחות">−</button>
                    <span className="w-6 text-center font-semibold">{i.qty}</span>
                    <button onClick={() => dispatch({ type: 'shopQty', id: i.id, qty: i.qty + 1 })} className="w-8 h-8 rounded-full bg-slate-100" aria-label="עוד">+</button>
                  </div>
                )}
              </div>
            )
          })}
          </Fragment>))}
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

      {isParent && orders.length > 0 && <Spending orders={orders} />}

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

      {install && <InstallSheet onClose={() => setInstall(false)} />}

      <CatalogLine catalog={catalog} isParent={isParent} onRefresh={async () => {
        setCatalog((c) => (c ? { ...c, syncing: true } : c))
        const r = await api<CatalogStatus>('/api/products/refresh', { method: 'POST' })
        if (r.ok) setCatalog(r.data)
      }} />
    </>
  )
}

/** How much the family ordered each month (only orders closed in the app). */
function Spending({ orders }: { orders: { total: number; at: number; items: { name: string; qty: number; price?: number }[] }[] }) {
  const month = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
  const now = new Date()
  const months = Array.from({ length: 6 }, (_, k) => month(new Date(now.getFullYear(), now.getMonth() - 5 + k, 1).getTime()))
  const totals = months.map((m) => orders.filter((o) => month(o.at) === m).reduce((s, o) => s + o.total, 0))
  const max = Math.max(...totals, 1)
  const thisMonth = totals[5]
  const past = totals.slice(0, 5).filter((t) => t > 0)
  const avg = past.length ? past.reduce((s, t) => s + t, 0) / past.length : 0
  // What cost the most this month.
  const top = new Map<string, number>()
  for (const o of orders.filter((x) => month(x.at) === months[5])) for (const i of o.items) top.set(i.name, (top.get(i.name) ?? 0) + (i.price ?? 0) * i.qty)
  const topList = [...top.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3)
  const HE_MONTHS = ['ינו׳', 'פבר׳', 'מרץ', 'אפר׳', 'מאי', 'יוני', 'יולי', 'אוג׳', 'ספט׳', 'אוק׳', 'נוב׳', 'דצמ׳']
  return (
    <Section title="💰 כמה הזמנו" aside="לפי ההזמנות שנסגרו כאן">
      <div className="bg-white rounded-2xl border border-slate-200 p-3">
        <div className="flex items-baseline justify-between mb-3">
          <div><div className="text-xs text-slate-500">החודש</div><div className="text-2xl font-extrabold">{money(Math.round(thisMonth))}</div></div>
          {avg > 0 && (
            <div className="text-left text-sm">
              <div className="text-xs text-slate-500">ממוצע בחודשים הקודמים</div>
              <div className="font-semibold">{money(Math.round(avg))}</div>
            </div>
          )}
        </div>
        <div className="grid grid-cols-6 gap-2 items-end h-24 mb-1">
          {totals.map((t, k) => (
            <div key={months[k]} className="flex flex-col items-center justify-end h-full">
              <div className="text-[10px] text-slate-500 mb-0.5">{t ? Math.round(t) : ''}</div>
              <div className={`w-full rounded-t-md ${k === 5 ? 'bg-indigo-500' : 'bg-indigo-200'}`} style={{ height: `${Math.max(t ? 4 : 0, (t / max) * 64)}px` }} />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-6 gap-2 text-[11px] text-slate-500 text-center">
          {months.map((m) => <div key={m}>{HE_MONTHS[Number(m.slice(5)) - 1]}</div>)}
        </div>
        {topList.length > 0 && (
          <div className="text-xs text-slate-500 mt-3">הכי הרבה החודש: {topList.map(([n, v]) => `${n} (${money(Math.round(v))})`).join(' · ')}</div>
        )}
      </div>
    </Section>
  )
}

/** One-time setup: save the "הבית שלנו" bookmarklet in the browser used for Shufersal. */
function InstallSheet({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const [code, setCode] = useState<string | null>(null)
  // The bookmarklet carries this app's address and a key that only lets it send coupons back here.
  useEffect(() => {
    api<{ token: string }>('/api/coupons/token').then((r) => setCode(bookmarklet(r.ok ? window.location.origin : '', r.ok ? r.data.token : '')))
      .catch(() => setCode(bookmarklet('', '')))
  }, [])
  // React refuses javascript: links in JSX, so the draggable link gets its address directly.
  const link = (el: HTMLAnchorElement | null) => { if (el && code) el.setAttribute('href', code) }
  const copy = async () => {
    if (!code) return
    try { await navigator.clipboard.writeText(code); setCopied(true) } catch { prompt('העתיקו את הטקסט הזה:', code) }
  }
  const copyBtn = (
    <button onClick={copy} disabled={!code} className="rounded-lg bg-indigo-600 text-white px-2 py-0.5 disabled:opacity-50">{copied ? '✓ הועתק' : 'להעתיק את הכפתור'}</button>
  )
  return (
    <Sheet open onClose={onClose} title="כפתור לשופרסל (פעם אחת)">
      <p className="text-sm text-slate-600 mb-3">
        שומרים בדפדפן "מועדף" אחד בשם <b>הבית שלנו</b>. אחר כך, כשאתר שופרסל פתוח ואתם מחוברים, לוחצים עליו – כל הרשימה נכנסת לעגלה,
        קופונים על מה שבעגלה מופעלים, ורשימת הקופונים שלכם מגיעה לאפליקציה. בלי לשמור סיסמה בשום מקום.
      </p>
      <p className="text-xs text-amber-800 bg-amber-50 rounded-xl p-2 mb-3">כבר התקנתם פעם? מוחקים את המועדף הישן ומתקינים מחדש – יש גרסה חדשה.</p>
      <div className="bg-slate-50 rounded-2xl p-3 mb-3">
        <div className="font-semibold mb-2">💻 במחשב (Chrome) – הדרך הכי בטוחה</div>
        <ol className="list-decimal pr-5 grid gap-1 text-sm">
          <li>לוחצים כאן: {copyBtn}</li>
          <li>בכרום לוחצים <b>Ctrl+Shift+O</b> – נפתח "מנהל הסימניות".</li>
          <li>למעלה מימין (או שמאל) יש <b>⋮</b> ← <b>הוספת סימניה חדשה</b>.</li>
          <li>שם: <b>הבית שלנו</b>. בכתובת (URL): מדביקים (Ctrl+V). שומרים.</li>
          <li>לוחצים <b>Ctrl+Shift+B</b> כדי לראות את סרגל הסימניות – "הבית שלנו" יופיע שם.</li>
        </ol>
        <div className="text-xs text-slate-500 mt-2">או: גוררים את הכפתור הזה אל סרגל הסימניות –
          <a ref={link} onClick={(e) => { e.preventDefault(); alert('לא לוחצים כאן – גוררים את הכפתור לסרגל המועדפים, או משתמשים בהעתקה למעלה.') }}
            className="inline-block mx-1 rounded-lg bg-rose-600 text-white font-bold px-2 py-0.5 cursor-grab">🏡 הבית שלנו</a>
        </div>
      </div>
      <div className="bg-slate-50 rounded-2xl p-3 mb-3">
        <div className="font-semibold mb-2">📱 בטלפון (Chrome)</div>
        <ol className="list-decimal pr-5 grid gap-1 text-sm">
          <li>לוחצים כאן: {copyBtn}</li>
          <li>בכרום: ⋮ ← ☆ (מוסיפים את הדף הזה למועדפים), ואז "עריכה".</li>
          <li>שם: <b>הבית שלנו</b>. בכתובת: מוחקים הכול ומדביקים. שומרים.</li>
          <li>כשאתר שופרסל פתוח: כותבים בשורת הכתובת <b>הבית שלנו</b> ובוחרים את המועדף (זה שעם הכוכב).</li>
        </ol>
        <div className="text-xs text-slate-500 mt-2">באייפון (ספארי) זה עובד אותו דבר: מועדף חדש, עורכים את הכתובת ומדביקים, ופותחים אותו מתפריט המועדפים כשאתר שופרסל פתוח.</div>
      </div>
      <p className="text-xs text-slate-500 mb-3">
        הכפתור עובד רק בתוך אתר שופרסל, בחשבון שלכם, ורק מוסיף לעגלה – את ההזמנה והתשלום עושים כרגיל באתר.
      </p>
      <button className={`${btnGhost} w-full`} onClick={onClose}>סגירה</button>
    </Sheet>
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
