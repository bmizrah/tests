import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Avatar, Empty, Section, Sheet, btnGhost, btnPrimary, inputCls } from '../components/ui'
import { bookmarklet, cartCode, cartLines, cartUrl, shufersalCode } from '../lib/shufersalCart'
import { api, useStore } from '../store'
import type { Deal, FamilyCoupon, FamilyDeal, Member, Product, ShoppingItem } from '../types'
import { byDept } from '../lib/aisles'

/**
 * Shufersal has no public ordering API. The whole list goes to the cart through a bookmarklet the parent
 * installs once (lib/shufersalCart.ts); each item also links to its product page as a fallback.
 * Prices and deals come from Shufersal's public price-transparency files for the ONLINE store, refreshed daily.
 *
 * The screen: a summary card (how many, how much, "order"), then three views –
 * 📝 the list (add + what's on it), 💡 ideas (basket, regulars, deals, coupons), 📊 history (parents).
 * Ordering is a two-step sheet: 1) send to Shufersal, 2) tick what really got into the cart → close the order.
 */
const shufersalProductUrl = (code: string) => `https://www.shufersal.co.il/online/he/p/${shufersalCode(code)}`
export const shufersalSearchUrl = (q: string) => `https://www.shufersal.co.il/online/he/search?text=${encodeURIComponent(q)}`

const money = (n: number) => `₪${n.toFixed(2).replace(/\.00$/, '')}`

/** "2 ב-₪25" or "₪9.90" */
const dealLabel = (d: Deal) => (d.minQty > 1 ? `${d.minQty} ב-${money(d.total)}` : money(d.total))
const shortDate = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7)

function Chip({ tone, children }: { tone: 'deal' | 'coupon' | 'out' | 'basket'; children: ReactNode }) {
  const cls = {
    deal: 'bg-rose-50 text-rose-700 border-rose-200',
    coupon: 'bg-violet-50 text-violet-700 border-violet-200',
    out: 'bg-amber-50 text-amber-800 border-amber-200',
    basket: 'bg-slate-50 text-slate-600 border-slate-200',
  }[tone]
  return <span className={`inline-flex items-center text-[11px] font-medium border rounded-full px-2 py-0.5 ${cls}`}>{children}</span>
}

interface CatalogStatus { count: number; syncedAt?: number; error?: string; syncing: boolean }
type View = 'list' | 'ideas' | 'history'

export function Shopping({ member, isParent }: { member: Member; isParent: boolean }) {
  const { state, dispatch } = useStore()
  const [view, setView] = useState<View>('list')
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Product[]>([])
  const [searching, setSearching] = useState(false)
  const [catalog, setCatalog] = useState<CatalogStatus | null>(null)
  const [deals, setDeals] = useState<FamilyDeal[]>([])
  const [ordering, setOrdering] = useState(false)
  const [flash, setFlash] = useState<string | null>(null)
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
  const codesKey = allItems.map((i) => i.code ?? '').join(',')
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
    return [...count.entries()].filter(([k]) => !onList.has(k)).sort((a, b) => b[1].n - a[1].n).map(([, v]) => v)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, allItems])
  const suggested = regulars.filter((r) => r.n > 1)
  const others = regulars.filter((r) => r.n === 1).slice(0, 12)

  const say = (t: string) => { setFlash(t); setTimeout(() => setFlash(null), 2200) }
  const add = (p: { name: string; code?: string; price?: number; unit?: string; qty?: number }, ranOut?: boolean) => {
    dispatch({ type: 'shopAdd', item: p, memberId: member.id, ranOut })
    setQ('')
    setResults([])
    say(isParent || ranOut ? `✓ ${p.name} נוסף לרשימה` : `🙋 ${p.name} נשלח להורים לאישור`)
  }

  const total = items.reduce((s, i) => s + (i.price ?? 0) * i.qty, 0)
  const unpriced = items.filter((i) => i.price === undefined).length
  const tabs: { id: View; label: string }[] = [
    { id: 'list', label: `📝 הרשימה${items.length ? ` (${items.length})` : ''}` },
    { id: 'ideas', label: '⚡ הוספה מהירה' },
    ...(isParent ? [{ id: 'history' as View, label: '📊 היסטוריה' }] : []),
  ]

  const row = (i: ShoppingItem) => {
    const by = byId(i.addedBy)
    const deal = i.code ? dealOf.get(i.code) : undefined
    const coupon = i.code ? couponOf.get(i.code) : undefined
    return (
      <div key={i.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="font-semibold leading-snug">{i.name}</div>
          <div className="text-xs text-slate-500 mt-0.5">
            {i.price !== undefined ? <>{money(i.price)}{i.qty > 1 && <> × {i.qty} = <b className="text-slate-700">{money(i.price * i.qty)}</b></>}</> : 'בלי מוצר ספציפי – יבחרו באתר'}
            {by && <span className="text-slate-400"> · {by.name}</span>}
          </div>
          {(deal || coupon || i.ranOut) && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {i.ranOut && <Chip tone="out">🔔 נגמר בבית</Chip>}
              {deal && <Chip tone="deal">🏷️ {dealLabel(deal)}{i.qty < deal.minQty ? ` – צריך ${deal.minQty}` : ''}</Chip>}
              {coupon && <Chip tone="coupon">🎟️ קופון{coupon.activated ? ' ✓' : ''}</Chip>}
            </div>
          )}
        </div>
        {isParent && (
          <button onClick={() => { dispatch({ type: 'basketToggle', item: { name: i.name, code: i.code, price: i.price, qty: i.qty } }); say(inBasket.has(key(i)) ? 'הוצא מהסל הקבוע' : '★ נכנס לסל הקבוע') }}
            className={`w-9 h-9 rounded-full text-lg shrink-0 ${inBasket.has(key(i)) ? 'text-amber-500 bg-amber-50' : 'text-slate-300'}`}
            aria-label={inBasket.has(key(i)) ? 'להוציא מהסל הקבוע' : 'להכניס לסל הקבוע'} title="הסל הקבוע">{inBasket.has(key(i)) ? '★' : '☆'}</button>
        )}
        <div className="flex items-center rounded-full bg-slate-100 shrink-0">
          <button onClick={() => dispatch({ type: 'shopQty', id: i.id, qty: i.qty - 1 })}
            className={`w-9 h-9 rounded-full ${i.qty === 1 ? 'text-rose-600' : ''}`} aria-label={i.qty === 1 ? 'להוריד מהרשימה' : 'פחות'}>{i.qty === 1 ? '🗑️' : '−'}</button>
          <span className="w-6 text-center font-bold">{i.qty}</span>
          <button onClick={() => dispatch({ type: 'shopQty', id: i.id, qty: i.qty + 1 })} className="w-9 h-9 rounded-full" aria-label="עוד אחד">+</button>
        </div>
      </div>
    )
  }

  return (
    <>
      {flash && <div className="fixed top-4 inset-x-4 z-40 mx-auto max-w-sm rounded-2xl bg-slate-900 text-white text-center text-sm py-2.5 shadow-lg">{flash}</div>}

      {/* Summary */}
      <div className="rounded-3xl bg-gradient-to-br from-rose-600 to-rose-500 text-white p-4 mb-4 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <div className="text-sm opacity-85">רשימת הקניות</div>
            <div className="text-2xl font-extrabold leading-tight">{items.length ? `${items.length} מוצרים` : 'ריקה'}</div>
            {items.length > 0 && <div className="text-sm opacity-90">בערך {money(total)}{unpriced ? ` + ${unpriced} בלי מחיר` : ''}</div>}
          </div>
          <span className="text-4xl">🛒</span>
        </div>
        {isParent && items.length > 0 && (
          <button onClick={() => setOrdering(true)} className="mt-3 w-full rounded-2xl bg-white text-rose-700 font-bold py-3 shadow-sm">
            להזמין בשופרסל ←
          </button>
        )}
        {requested.length > 0 && (
          <button onClick={() => setView('list')} className="mt-2 w-full text-right text-sm bg-white/15 rounded-xl px-3 py-2">
            🙋 {requested.length === 1 ? 'בקשה אחת מחכה' : `${requested.length} בקשות מחכות`} {isParent ? 'לאישור שלך' : 'לאישור ההורים'}
          </button>
        )}
      </div>

      {/* Views */}
      <div className="grid gap-1 mb-4 bg-slate-200/70 rounded-2xl p-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setView(t.id)}
            className={`rounded-xl py-2 text-sm font-semibold ${view === t.id ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>{t.label}</button>
        ))}
      </div>

      {view === 'list' && (
        <>
          {/* Add */}
          <div className="mb-4">
            <div className="relative">
              <input className={`${inputCls} text-lg pr-10`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="➕ להוסיף: חלב, במבה, עגבניות…" />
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
                      {p.deal && <div className="mt-1"><Chip tone="deal">🏷️ {dealLabel(p.deal)} · עד {shortDate(p.deal.ends)}</Chip></div>}
                    </div>
                    <span className="text-sm font-semibold text-slate-700">{money(p.price)}</span>
                    <span className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center text-lg">+</span>
                  </button>
                ))}
                {!searching && results.length === 0 && <div className="p-3 text-sm text-slate-400">לא נמצא בקטלוג של שופרסל</div>}
                <button onClick={() => add({ name: q.trim() })} className="w-full text-right p-3 text-sm text-indigo-700">
                  + להוסיף "{q.trim()}" כמו שזה (בלי מוצר ספציפי)
                </button>
              </div>
            )}
            {!isParent && !q && <p className="text-xs text-slate-500 mt-1.5 px-1">מה שמוסיפים כאן נשלח להורים לאישור. נגמר משהו שתמיד קונים? למטה ↓</p>}
          </div>

          {!q && !isParent && (basket.length ? missingFromBasket : regulars).length > 0 && (
            <Section title="🔔 נגמר משהו בבית?" aside="נכנס ישר לרשימה">
              <div className="flex flex-wrap gap-2">
                {(basket.length ? missingFromBasket : regulars.slice(0, 12)).map((r) => (
                  <button key={key(r)} onClick={() => add({ ...r, qty: r.qty || 1 }, true)} className="rounded-full bg-white border border-amber-300 px-3 py-1.5 text-sm">
                    🔔 {r.name}
                  </button>
                ))}
              </div>
            </Section>
          )}

          {!q && requested.length > 0 && (
            <Section title={isParent ? '🙋 בקשות של הילדים' : '🙋 מחכה לאישור ההורים'} aside={requested.length}>
              <div className="grid gap-2">
                {requested.map((i) => (
                  <div key={i.id} className="bg-amber-50 rounded-2xl border border-amber-200 p-3 flex items-center gap-3">
                    {byId(i.addedBy) && <Avatar member={byId(i.addedBy)!} size="sm" />}
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold leading-snug">{i.name}{i.qty > 1 ? ` ×${i.qty}` : ''}</div>
                      <div className="text-xs text-slate-500">{byId(i.addedBy)?.name}{i.price !== undefined ? ` · ${money(i.price * i.qty)}` : ''}</div>
                    </div>
                    {isParent ? (
                      <>
                        <button onClick={() => dispatch({ type: 'shopRemove', id: i.id })} className="h-9 rounded-full bg-white border border-slate-200 px-3 text-sm">לא</button>
                        <button onClick={() => dispatch({ type: 'shopApprove', id: i.id })} className="h-9 rounded-full bg-emerald-500 text-white px-3 text-sm font-semibold">✓ לרשימה</button>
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

          {!q && (
            <Section title="מה ברשימה" aside={items.length ? `${items.length}` : undefined}>
              {isParent && ranOutRecently.length > 0 && (
                <div className="mb-3 rounded-2xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
                  🔔 <b>נגמר בבית:</b> {ranOutRecently.map((i) => `${i.name} (${byId(i.addedBy)?.name ?? ''})`).join(', ')}
                </div>
              )}
              {items.length === 0 ? (
                <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-6 text-center">
                  <div className="text-4xl mb-2">🧺</div>
                  <div className="font-semibold">הרשימה ריקה</div>
                  <div className="text-sm text-slate-500 mb-4">מחפשים מוצר למעלה, או מתחילים ממה שקונים תמיד.</div>
                  {isParent && missingFromBasket.length > 0 && (
                    <button className={`${btnPrimary} w-full mb-2`} onClick={() => missingFromBasket.forEach((b) => add(b))}>🧺 להוסיף את הסל הקבוע ({missingFromBasket.length})</button>
                  )}
                  <button className={`${btnGhost} w-full`} onClick={() => setView('ideas')}>⚡ הוספה מהירה ומבצעים</button>
                </div>
              ) : (
                <div className="grid gap-2">
                  {byDept(items).map((g) => (
                    <Fragment key={g.dept.id}>
                      {items.length > 3 && <div className="text-xs font-bold text-slate-500 mt-2 first:mt-0 px-1">{g.dept.icon} {g.dept.label}</div>}
                      {g.items.map(row)}
                    </Fragment>
                  ))}
                  <p className="text-[11px] text-slate-400 px-1 mt-1">
                    + / − משנים כמות · 🗑️ מוריד מהרשימה{isParent ? ' · ☆ מכניס לסל הקבוע' : ''}
                  </p>
                </div>
              )}
            </Section>
          )}
        </>
      )}

      {view === 'ideas' && (
        <>
          <p className="text-sm text-slate-500 mb-4 px-1">מוצרים שאתם קונים בדרך כלל, מבצעים וקופונים – לחיצה על + מוסיפה לרשימה בלי לחפש.</p>
          {isParent && (
            <Section title="🧺 הסל הקבוע" aside={basket.length ? `${basket.length} מוצרים` : undefined}>
              {basket.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-3 text-sm text-slate-600">
                  מה קונים כל פעם? ברשימה לוחצים על ☆ ליד מוצר – והוא נכנס לכאן. אחר כך לחיצה אחת מוסיפה את כל מה שחסר.
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 p-3">
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {basket.map((b) => onList.has(key(b))
                      ? <span key={key(b)} className="rounded-full bg-emerald-50 text-emerald-800 px-3 py-1.5 text-sm">✓ {b.name}</span>
                      : <button key={key(b)} onClick={() => add(b)} className="rounded-full bg-slate-50 border border-slate-200 px-3 py-1.5 text-sm">+ {b.name}</button>)}
                  </div>
                  <button className={`${btnPrimary} w-full`} disabled={!missingFromBasket.length} onClick={() => missingFromBasket.forEach((b) => add(b))}>
                    {missingFromBasket.length ? `🧺 להוסיף את מה שחסר (${missingFromBasket.length})` : '✓ כל הסל כבר ברשימה'}
                  </button>
                </div>
              )}
            </Section>
          )}

          {suggested.length > 0 && (
            <Section title="💡 קונים כל פעם" aside="מהזמנות קודמות">
              <div className="bg-white rounded-2xl border border-slate-200 p-3">
                <div className="flex flex-wrap gap-2 mb-3">
                  {suggested.map((r) => (
                    <button key={key(r)} onClick={() => add(r)}
                      className={`rounded-full border px-3 py-1.5 text-sm ${r.code && dealOf.get(r.code) ? 'border-rose-300 bg-rose-50' : 'border-slate-200 bg-slate-50'}`}>
                      + {r.name}{r.qty > 1 ? ` ×${r.qty}` : ''}{r.code && dealOf.get(r.code) ? ' 🏷️' : ''}
                    </button>
                  ))}
                </div>
                {isParent && <button className={`${btnPrimary} w-full`} onClick={() => suggested.forEach((r) => add(r))}>להוסיף את כולם ({suggested.length})</button>}
              </div>
            </Section>
          )}

          {others.length > 0 && (
            <Section title="⭐ קנינו בעבר">
              <div className="flex flex-wrap gap-2">
                {others.map((r) => (
                  <button key={key(r)} onClick={() => add({ ...r, qty: 1 })} className="rounded-full bg-white border border-slate-200 px-3 py-1.5 text-sm">
                    + {r.name}{r.code && dealOf.get(r.code) ? ' 🏷️' : ''}
                  </button>
                ))}
              </div>
            </Section>
          )}

          {deals.length > 0 && (
            <Section title="🏷️ מבצעים על מה שאתם קונים" aside={`${deals.length}`}>
              <div className="grid gap-2">
                {deals.slice(0, 10).map((d) => (
                  <div key={d.code} className="bg-white rounded-2xl border border-rose-200 p-3 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="font-medium leading-snug">{d.name}</div>
                      <div className="text-xs text-rose-700 font-medium">{dealLabel(d)} · {money(d.unitPrice)} ליחידה במקום {money(d.price)} (חיסכון {d.savingPct}%)</div>
                      <div className="text-xs text-slate-400 truncate">עד {shortDate(d.ends)}</div>
                    </div>
                    {onList.has(d.code)
                      ? <span className="text-xs text-emerald-700 shrink-0">✓ ברשימה</span>
                      : <button onClick={() => add({ name: d.name, code: d.code, price: d.price, qty: d.minQty })}
                          className="shrink-0 rounded-xl bg-rose-600 text-white text-sm font-semibold px-3 py-2">+ {d.minQty > 1 ? d.minQty : ''}</button>}
                  </div>
                ))}
              </div>
            </Section>
          )}

          {isParent && coupons && (
            <Section title="🎟️ קופונים בחשבון שופרסל" aside={coupons.coupons.length ? `${coupons.coupons.length}` : undefined}>
              {coupons.syncedAt === null ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-3 text-sm text-slate-600">
                  עוד לא נבדק. בפעם הבאה שלוחצים על "הבית שלנו" באתר שופרסל, הקופונים מהחשבון שלכם יופיעו כאן – וקופון על מוצר שבעגלה מופעל לבד.
                </div>
              ) : (
                <div className="grid gap-2">
                  {ourCoupons.length === 0 && <div className="bg-white rounded-2xl border border-slate-200 p-3 text-sm text-slate-600">אין כרגע קופון על מוצרים שאתם קונים.</div>}
                  {(allCoupons ? coupons.coupons : ourCoupons).map((c) => (
                    <div key={c.id} className={`bg-white rounded-2xl border p-3 ${c.matches.length ? 'border-violet-300' : 'border-slate-200'}`}>
                      <div className="font-medium leading-snug">{c.title}</div>
                      <div className="text-xs text-slate-500">
                        {c.type}{c.expires ? ` · עד ${new Date(c.expires).toLocaleDateString('he-IL')}` : ''}
                        {c.activated ? <span className="text-emerald-700 font-medium"> · ✓ מופעל</span> : c.matches.length ? ' · יופעל לבד כשהמוצר בעגלה' : ''}
                      </div>
                      {c.matches.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {c.matches.map((m) => onList.has(m.code)
                            ? <span key={m.code} className="text-xs rounded-full bg-emerald-50 text-emerald-800 px-2 py-0.5">✓ {m.name}</span>
                            : <button key={m.code} onClick={() => add({ name: m.name, code: m.code })} className="text-xs rounded-full bg-violet-50 text-violet-800 border border-violet-200 px-2 py-0.5">+ {m.name}</button>)}
                        </div>
                      )}
                    </div>
                  ))}
                  {coupons.coupons.length > ourCoupons.length && (
                    <button className="text-xs text-indigo-600" onClick={() => setAllCoupons((v) => !v)}>
                      {allCoupons ? 'להציג רק מה שאתם קונים' : `לכל הקופונים בחשבון (${coupons.coupons.length})`}
                    </button>
                  )}
                  <div className="text-xs text-slate-400">עודכן {new Date(coupons.syncedAt).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })} · מתעדכן בכל לחיצה על "הבית שלנו" באתר שופרסל</div>
                </div>
              )}
            </Section>
          )}
          {!suggested.length && !others.length && !deals.length && !isParent && <Empty>עוד אין כאן כלום – זה מתמלא מההזמנות הקודמות</Empty>}
        </>
      )}

      {view === 'history' && isParent && (
        <>
          {orders.length > 0 ? <Spending orders={orders} /> : <Empty>עוד לא נסגרה הזמנה באפליקציה</Empty>}
          {orders.length > 0 && (
            <Section title="הזמנות קודמות">
              <div className="grid gap-2">
                {orders.slice(-8).reverse().map((o) => (
                  <details key={o.id} className="bg-white rounded-2xl border border-slate-200 p-3 text-sm">
                    <summary className="flex justify-between cursor-pointer list-none">
                      <span>{new Date(o.at).toLocaleDateString('he-IL')} · {o.items.length} מוצרים · {byId(o.by)?.name}</span>
                      <span className="font-semibold">{money(o.total)}</span>
                    </summary>
                    <div className="mt-2 text-slate-600 grid gap-0.5">
                      {o.items.map((i, n) => <div key={n}>{i.name}{i.qty > 1 ? ` ×${i.qty}` : ''}</div>)}
                    </div>
                  </details>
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
      )}

      {ordering && <OrderSheet items={items} member={member} onClose={() => setOrdering(false)} />}
    </>
  )
}

/**
 * Ordering in two steps:
 * 1) send the list to Shufersal (the "הבית שלנו" bookmark puts it in the cart),
 * 2) tick what really got into the cart → close the order; whatever isn't ticked stays on the list.
 */
function OrderSheet({ items, member, onClose }: { items: ShoppingItem[]; member: Member; onClose: () => void }) {
  const { dispatch } = useStore()
  const [step, setStep] = useState<1 | 2>(items.some((i) => i.inCart) ? 2 : 1)
  const [install, setInstall] = useState(false)
  // "Next" and "done" sit in the same place – a double tap must not close the order.
  const [stepAt, setStepAt] = useState(0)
  const noCode = items.filter((i) => !i.code)
  const got = items.filter((i) => i.inCart)
  const gotTotal = got.reduce((s, i) => s + (i.price ?? 0) * i.qty, 0)

  const send = async () => {
    const lines = cartLines(items)
    try { await navigator.clipboard.writeText(cartCode(lines)) } catch { /* the address still carries the list */ }
    window.open(cartUrl(lines), '_blank', 'noopener')
  }
  const toStep2 = () => {
    // The bookmark adds everything that has a product → start with those ticked; untick what didn't make it.
    if (!items.some((i) => i.inCart)) items.filter((i) => i.code).forEach((i) => dispatch({ type: 'shopToggleCart', id: i.id }))
    setStep(2)
    setStepAt(Date.now())
  }
  const finish = () => {
    if (Date.now() - stepAt < 800) return
    dispatch({ type: 'shopCheckout', memberId: member.id })
    onClose()
  }

  const Steps = (
    <div className="flex items-center gap-2 mb-4 text-sm">
      {[{ n: 1, t: 'שולחים לשופרסל' }, { n: 2, t: 'מסמנים מה נכנס' }].map((s, k) => (
        <Fragment key={s.n}>
          {k > 0 && <div className="flex-1 h-px bg-slate-200" />}
          <button onClick={() => (s.n === 1 ? setStep(1) : toStep2())} className={`flex items-center gap-1.5 ${step === s.n ? 'text-slate-900 font-bold' : 'text-slate-400'}`}>
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${step === s.n ? 'bg-rose-600 text-white' : step > s.n ? 'bg-emerald-500 text-white' : 'bg-slate-200'}`}>{step > s.n ? '✓' : s.n}</span>
            {s.t}
          </button>
        </Fragment>
      ))}
    </div>
  )

  if (install) return <InstallSheet onClose={() => setInstall(false)} />
  return (
    <Sheet open onClose={onClose} title="🛒 הזמנה בשופרסל">
      {Steps}
      {step === 1 ? (
        <>
          <div className="rounded-2xl bg-slate-50 p-4 mb-3">
            <ol className="grid gap-2 text-sm">
              <li><b>1.</b> לוחצים על הכפתור האדום – אתר שופרסל נפתח בלשונית חדשה.</li>
              <li><b>2.</b> מתחברים לחשבון (אם צריך), ולוחצים על המועדף <b>"🏡 הבית שלנו"</b>.</li>
              <li><b>3.</b> כל הרשימה נכנסת לעגלה, וקופונים מופעלים לבד. חוזרים לכאן.</li>
            </ol>
          </div>
          {noCode.length > 0 && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900 mb-3">
              ✋ את אלה צריך לבחור לבד באתר (אין מוצר ספציפי): {noCode.map((i) => i.name).join(', ')}
            </div>
          )}
          <button onClick={send} className="w-full rounded-2xl bg-rose-600 text-white font-bold py-3.5 mb-2">🛒 לפתוח את שופרסל עם הרשימה ({items.length})</button>
          <button onClick={toStep2} className={`${btnPrimary} w-full mb-3`}>זה בעגלה – לשלב הבא ←</button>
          <button onClick={() => setInstall(true)} className="w-full text-xs text-slate-500 underline">אין לכם עדיין את "הבית שלנו" במועדפים? כך מתקינים (פעם אחת)</button>
        </>
      ) : (
        <>
          <p className="text-sm text-slate-600 mb-3">
            מה <b>באמת</b> נכנס לעגלה? מורידים את הסימון ממה שחסר באתר. מה שלא מסומן נשאר ברשימה לפעם הבאה.
          </p>
          <div className="grid gap-1.5 mb-3 max-h-[45vh] overflow-y-auto">
            {items.map((i) => (
              <div key={i.id} className={`flex items-center gap-3 rounded-2xl border p-2.5 ${i.inCart ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-slate-200'}`}>
                <button onClick={() => dispatch({ type: 'shopToggleCart', id: i.id })} aria-label={i.inCart ? 'לא נכנס' : 'נכנס לעגלה'}
                  className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center font-bold ${i.inCart ? 'bg-emerald-500 text-white' : 'border-2 border-slate-300'}`}>{i.inCart ? '✓' : ''}</button>
                <div className="flex-1 min-w-0">
                  <div className={`text-sm font-medium leading-snug ${i.inCart ? '' : 'text-slate-500'}`}>{i.name}{i.qty > 1 ? ` ×${i.qty}` : ''}</div>
                  {!i.inCart && <div className="text-[11px] text-slate-400">יישאר ברשימה</div>}
                </div>
                {!i.inCart && (
                  <a href={i.code ? shufersalProductUrl(i.code) : shufersalSearchUrl(i.name)} target="_blank" rel="noopener noreferrer"
                    className="text-xs rounded-xl bg-rose-50 text-rose-700 px-2.5 py-1.5 shrink-0">להוסיף ידנית ↗</a>
                )}
              </div>
            ))}
          </div>
          <div className="flex justify-between text-sm mb-3 px-1">
            <span>נכנסו <b>{got.length}</b> מתוך {items.length}</span>
            <span className="font-semibold">{money(gotTotal)}</span>
          </div>
          <button onClick={finish} disabled={!got.length} className={`${btnPrimary} w-full mb-2`}>✅ סיימתי – לשמור את ההזמנה ({got.length})</button>
          <p className="text-[11px] text-slate-400 text-center">את התשלום והמשלוח עושים כרגיל באתר שופרסל.</p>
        </>
      )}
    </Sheet>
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
