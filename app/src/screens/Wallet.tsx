import { useState } from 'react'
import { Avatar, Bar, Empty, Field, Section, Sheet, btnGhost, btnPrimary, inputCls } from '../components/ui'
import { children, coinsOf } from '../lib/game'
import { closesSince, indexAt, lastDayChange, latestClose } from '../lib/market'
import {
  addMonths, allowancePaid, breakdown, convertedInMonth, daysLeft, depositValue, giftAmount, giftDue, giftFor, giftLeftThisMonth, giftWaiting, hebrewMonth, monthKey,
  monthSummary, openDeposits, pct, previousMonth, round2, savingsInvested, savingsTotal, shekel, advanceLimit, walletBalance, whatIfWithdraw, withdrawn,
} from '../lib/wallet'
import { useStore } from '../store'
import type { Deposit, LedgerEntry, MarketData, Member } from '../types'
import { clockNow } from '../lib/clock'

const fmtDate = (ms: number) => new Date(ms).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' })
const fmtDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

const KIND: Record<LedgerEntry['kind'], { label: string; icon: string }> = {
  allowance: { label: 'דמי כיס', icon: '💵' },
  convert: { label: 'המרת מטבעות', icon: '🪙' },
  deposit: { label: 'השקעה ב-S&P 500', icon: '📈' },
  withdraw: { label: 'משיכה מההשקעה', icon: '↩️' },
  matured: { label: 'פיקדון הבשיל', icon: '🎉' },
  payout: { label: 'קיבלתי כסף', icon: '👛' },
  adjust: { label: 'מתנה / קנס מההורים', icon: '🎁' },
}

const parseAmount = (v: string) => Math.max(0, Math.round(Number(v.replace(/[^\d.]/g, '')) * 100) / 100 || 0)
const upDown = (n: number) => (n > 0.004 ? 'text-emerald-600' : n < -0.004 ? 'text-rose-600' : 'text-slate-500')
const signed = (n: number) => `\u2066${n >= 0 ? '+' : '−'}${shekel(Math.abs(n))}\u2069`

/** The S&P 500 since `from` – a small line, green if up, red if down. */
function Sparkline({ market, from }: { market: MarketData | undefined; from: number }) {
  const rows = closesSince(market, from)
  if (rows.length < 2) return null
  const vals = rows.map((r) => r[1])
  const min = Math.min(...vals), max = Math.max(...vals)
  const W = 300, H = 56
  const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * W},${H - 4 - ((v - min) / (max - min || 1)) * (H - 8)}`).join(' ')
  const up = vals[vals.length - 1] >= vals[0]
  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-14" preserveAspectRatio="none" aria-label="גרף המדד">
        <polyline points={pts} fill="none" stroke={up ? '#059669' : '#e11d48'} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="flex justify-between text-[11px] text-slate-400" dir="ltr">
        <span>{fmtDay(rows[0][0])}</span>
        <span>S&amp;P 500 · {pct(vals[vals.length - 1] / vals[0] - 1)}</span>
        <span>{fmtDay(rows[rows.length - 1][0])}</span>
      </div>
    </div>
  )
}

// ======================= child =======================

export function KidMoney({ member }: { member: Member }) {
  const { state } = useStore()
  const w = state.settings.wallet
  const mine = w.members[member.id]
  const balance = walletBalance(state, member.id)
  const value = savingsTotal(state, member.id)
  const deposits = openDeposits(state, member.id)
  const all = state.deposits.filter((d) => d.memberId === member.id)
  const b = breakdown(deposits, state.market)
  const today = lastDayChange(state.market)
  const close = latestClose(state.market)
  const goal = state.savingsGoals?.[member.id]
  const [convertOpen, setConvertOpen] = useState(false)
  const [requestOpen, setRequestOpen] = useState(false)
  // Money requests: open ones, and ones answered in the last 3 days.
  const requests = (state.moneyRequests ?? []).filter((r) => r.memberId === member.id && (r.status === 'requested' || (r.resolvedAt ?? 0) > clockNow() - 3 * 864e5)).slice(-4)
  const [depositOpen, setDepositOpen] = useState(false)
  const [goalOpen, setGoalOpen] = useState(false)
  const [withdrawFrom, setWithdrawFrom] = useState<Deposit | null>(null)
  const history = state.ledger.filter((e) => e.memberId === member.id).slice(-8).reverse()
  const chartFrom = deposits.length ? Math.min(...deposits.map((d) => d.start)) : clockNow() - 90 * 864e5

  if (!mine) return <Empty>עוד לא הוגדרו לך דמי כיס</Empty>

  return (
    <>
      <div className="rounded-3xl p-5 mb-5 text-white bg-gradient-to-br from-emerald-500 to-teal-700 shadow-lg">
        <div className="text-sm opacity-90">👛 בארנק שלי</div>
        <div className={`text-4xl font-extrabold my-1 ${balance < 0 ? 'text-rose-100' : ''}`}>{balance < 0 ? `-${shekel(-balance)}` : shekel(balance)}</div>
        {balance < 0 && (
          <div className="text-sm bg-white/15 rounded-xl px-3 py-2 my-2">
            📌 קיבלת {shekel(-balance)} מראש (מקדמה). זה יורד מדמי הכיס הבאים – ועד אז אי אפשר להשקיע או לבקש כסף.
            מטבעות שהופכים לכסף מקטינים את זה.
          </div>
        )}
        <div className="text-sm opacity-90">📈 בהשקעה: {shekel(value)}{deposits.length ? ` (${pct(b.marketPct)} מהבורסה)` : ''}</div>
        <div className="grid grid-cols-3 gap-2 mt-4">
          <button onClick={() => setConvertOpen(true)} className="rounded-2xl bg-white/20 py-2.5 font-semibold text-sm">🪙 להמיר</button>
          <button onClick={() => setRequestOpen(true)} disabled={balance <= 0} className="rounded-2xl bg-white/20 py-2.5 font-semibold text-sm disabled:opacity-50">💸 לבקש כסף</button>
          <button onClick={() => setDepositOpen(true)} disabled={balance <= 0} className="rounded-2xl bg-white text-emerald-800 py-2.5 font-semibold text-sm disabled:opacity-50">📈 להשקיע</button>
        </div>
      </div>
      {requests.length > 0 && (
        <div className="grid gap-2 mb-5">
          {requests.map((r) => (
            <div key={r.id} className={`rounded-2xl border p-3 text-sm ${r.status === 'requested' ? 'bg-amber-50 border-amber-200' : r.status === 'paid' ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'}`}>
              💸 {shekel(r.amount)} – {r.reason}: {r.status === 'requested' ? 'מחכה להורים ⏳' : r.status === 'paid' ? 'קיבלת ✓' : 'ההורים לא אישרו הפעם'}
            </div>
          ))}
        </div>
      )}
      <div className="mb-5"><MonthCard memberId={member.id} month={monthKey()} /></div>

      {/* Goal */}
      <Section title="🎯 המטרה שלי" aside={<button className="text-indigo-600" onClick={() => setGoalOpen(true)}>{goal ? 'לשנות' : '+ לבחור מטרה'}</button>}>
        {goal ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="flex items-baseline justify-between mb-2">
              <div className="font-bold text-lg">{goal.name}</div>
              <div className="text-sm text-slate-500">{shekel(value)} מתוך {shekel(goal.amount)}</div>
            </div>
            <Bar value={Math.min(1, value / goal.amount)} className="bg-indigo-500" h="h-3" />
            <div className="text-sm text-slate-600 mt-2">
              {value >= goal.amount ? '🎉 הגעת למטרה! אפשר למשוך ולקנות – או להמשיך לחסוך למשהו גדול יותר.'
                : `עוד ${shekel(goal.amount - value)}`}
              {value < goal.amount && b.giftPending > 0 && ` · עם המתנה של אבא (🎁 ${shekel(b.giftPending)}) תגיע ל-${shekel(value + b.giftPending)}`}
            </div>
          </div>
        ) : <Empty>על מה את/ה חוסך/ת? למשל אוזניות, אופניים או משחק 🎧</Empty>}
      </Section>

      {/* Portfolio */}
      <Section title="📈 תיק ההשקעות שלי" aside="צמוד ל-S&P 500">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-3">
          {!close ? <div className="text-sm text-slate-500">נתוני הבורסה עוד נטענים…</div> : (
            <>
              <div className="flex items-baseline justify-between">
                <div className="text-3xl font-extrabold">{shekel(value)}</div>
                {today !== undefined && <div className={`text-sm font-semibold ${upDown(today)}`}>יום מסחר אחרון: {pct(today)}</div>}
              </div>
              {deposits.length > 0 ? (
                <div className="mt-3 grid gap-1 text-sm">
                  <div className="flex justify-between"><span>💰 הכסף שלי שהשקעתי</span><span>{shekel(b.principal - b.withdrawn)}</span></div>
                  <div className="flex justify-between"><span>📊 הבורסה (S&amp;P 500)</span><span className={`font-semibold ${upDown(b.market)}`}>{signed(b.market)} ({pct(b.marketPct)})</span></div>
                  <div className="flex justify-between"><span>🎁 מתנה מאבא</span><span className="text-violet-700 font-semibold">{shekel(b.gift)}</span></div>
                  {b.giftPending > 0 && <div className="text-xs text-violet-700">ועוד 🎁 {shekel(b.giftPending)} מאבא שמחכים לך – אם לא תמשוך לפני התאריך</div>}
                </div>
              ) : <div className="text-sm text-slate-500 mt-1">עוד לא השקעת. אפשר להתחיל גם מ-₪10 🌱</div>}
              <Sparkline market={state.market} from={chartFrom} />
            </>
          )}
        </div>
        <div className="grid gap-2">
          {deposits.map((d) => <DepositCard key={d.id} d={d} market={state.market} onWithdraw={() => setWithdrawFrom(d)} />)}
        </div>
        <Explainer giftMonths={mine.termMonths} />
        {all.length > deposits.length && (
          <div className="text-xs text-slate-400 mt-2 px-1">השקעות שנסגרו: {all.length - deposits.length}</div>
        )}
      </Section>

      {history.length > 0 && (
        <Section title="מה קרה בארנק">
          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
            {history.map((e) => (
              <div key={e.id} className="flex items-center gap-3 p-3 text-sm">
                <span className="text-xl">{KIND[e.kind].icon}</span>
                <span className="flex-1">{KIND[e.kind].label}{e.note ? ` · ${e.note}` : ''}{e.month ? ` · ${hebrewMonth(e.month)}` : ''}</span>
                <span className={`font-semibold ${e.amount >= 0 ? 'text-emerald-600' : 'text-slate-500'}`}>{e.amount >= 0 ? '+' : '−'}{shekel(Math.abs(e.amount))}</span>
              </div>
            ))}
          </div>
        </Section>
      )}

      {requestOpen && <RequestSheet member={member} balance={balance} onClose={() => setRequestOpen(false)} />}
      <ConvertSheet open={convertOpen} onClose={() => setConvertOpen(false)} member={member} />
      <DepositSheet open={depositOpen} onClose={() => setDepositOpen(false)} member={member} balance={balance} />
      {goalOpen && <GoalSheet open onClose={() => setGoalOpen(false)} member={member} />}
      <WithdrawSheet d={withdrawFrom} onClose={() => setWithdrawFrom(null)} />
    </>
  )
}

function Explainer({ giftMonths }: { giftMonths: number }) {
  return (
    <details className="mt-3 bg-indigo-50 rounded-2xl p-3 text-sm text-indigo-950 leading-relaxed">
      <summary className="font-semibold cursor-pointer">💡 מה זה S&amp;P 500 ואיך זה עובד?</summary>
      <div className="mt-2 grid gap-2">
        <p><b>S&amp;P 500</b> הוא מדד של 500 החברות הגדולות בארה"ב – כמו אפל, מיקרוסופט, אמזון וגוגל. כשהחברות מצליחות המדד עולה, וכשקשה להן הוא יורד.</p>
        <p>הכסף שלך <b>צמוד למדד האמיתי</b>: אם המדד עלה 2% מאז שהשקעת – גם הכסף שלך עלה 2%. אם ירד – גם הכסף שלך ירד. זה משתנה כל יום שיש מסחר.</p>
        <p>לאורך הרבה שנים המדד עלה בממוצע בערך <b>10% בשנה</b>. אבל זה ממוצע, לא הבטחה: היו שנים שהוא עלה 25% ושנים שהוא ירד 20%. מי שמחכה בסבלנות – בדרך כלל מרוויח יותר.</p>
        <p>🎁 <b>המתנה מאבא היא לא מהבורסה.</b> אם לא תמשוך {giftMonths} חודשים, אבא מוסיף סכום כמו שהשקעת – וגם הוא מושקע במדד מאותו יום.</p>
        <p className="text-xs text-indigo-800">המדד נמדד בדולרים ובלי דיבידנדים – פשוט כדי לראות איך הבורסה זזה.</p>
      </div>
    </details>
  )
}

function DepositCard({ d, market, onWithdraw }: { d: Deposit; market: MarketData | undefined; onWithdraw: () => void }) {
  const value = depositValue(d, market)
  const due = giftDue(d)
  const gift = giftAmount(d)
  const cost = d.principal - withdrawn(d)
  // Change vs everything that went in: my money still inside + dad's gift once it arrived.
  const basis = Math.max(0, cost) + (due ? gift : 0)
  const change = basis > 0 ? value / basis - 1 : 0
  const progress = Math.min(1, (clockNow() - d.start) / (d.end - d.start))
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4">
      <div className="flex items-baseline justify-between">
        <div><span className="font-bold text-lg">{shekel(value)}</span> <span className="text-xs text-slate-500">· השקעתי {shekel(d.principal)} ב-{fmtDate(d.start)}</span></div>
        <div className={`text-sm font-semibold ${upDown(change)}`}>{pct(change)}</div>
      </div>
      {!due ? (
        <>
          <Bar value={progress} className="bg-violet-500" h="h-2" />
          <div className="text-sm text-slate-600 mt-2">
            {gift > 0 ? <>🎁 עוד {daysLeft(d)} ימים אבא מוסיף <b className="text-violet-700">{shekel(gift)}</b> (ב-{fmtDate(d.end)})</>
              : 'בלי מתנה מאבא על ההשקעה הזאת'}
            {gift > 0 && gift < d.gift && <span className="text-slate-400"> – קטנה יותר בגלל משיכה</span>}
          </div>
        </>
      ) : (
        <div className="text-sm text-slate-600 mt-2">
          {gift > 0 ? <>🎁 קיבלת <b className="text-violet-700">{shekel(gift)}</b> מאבא ב-{fmtDate(d.end)} – והם מושקעים יחד עם הכסף שלך</> : 'תקופת המתנה עברה'}
        </div>
      )}
      {cost > 0 && <div className="text-xs text-slate-400 mt-1">הכסף שלי בפנים: {shekel(cost)}</div>}
      <button onClick={onWithdraw} className="text-sm text-slate-500 mt-2 underline">למשוך כסף</button>
    </div>
  )
}

function ConvertSheet({ open, onClose, member }: { open: boolean; onClose: () => void; member: Member }) {
  const { state, dispatch } = useStore()
  const w = state.settings.wallet
  const coins = coinsOf(state, member.id)
  const capLeft = round2((w.members[member.id]?.bonusCap ?? 0) - convertedInMonth(state, member.id))
  // Whole shekels only: round down to a multiple of the rate so the slider lands on exact amounts.
  const maxCoins = Math.max(0, Math.floor(Math.min(coins, capLeft * w.coinsPerShekel) / w.coinsPerShekel) * w.coinsPerShekel)
  const [n, setN] = useState(0)
  const amount = round2(n / w.coinsPerShekel)
  return (
    <Sheet open={open} onClose={onClose} title="🪙 המרת מטבעות לכסף">
      <p className="text-sm text-slate-600 mb-3">
        {w.coinsPerShekel} {state.settings.currencyName} = ₪1. יש לך 🪙 {coins}. החודש אפשר להמיר עוד עד {shekel(Math.max(0, capLeft))}.
      </p>
      <p className="text-xs text-slate-400 mb-4">💡 מטבעות שהופכים לכסף כבר לא קונים פרסים בחנות – תבחרו בחוכמה.</p>
      {maxCoins < w.coinsPerShekel ? <Empty>{capLeft <= 0 ? 'הגעת לתקרה של החודש 🙌' : 'אין מספיק מטבעות להמרה'}</Empty> : (
        <>
          <input type="range" min={0} max={maxCoins} step={w.coinsPerShekel} value={n} onChange={(e) => setN(Number(e.target.value))} className="w-full accent-amber-500" />
          <div className="text-center my-3 text-lg">🪙 {n} ← <b>{shekel(amount)}</b></div>
          <button className={`${btnPrimary} w-full`} disabled={n <= 0} onClick={() => { dispatch({ type: 'convertCoins', memberId: member.id, coins: n }); setN(0); onClose() }}>להמיר</button>
        </>
      )}
    </Sheet>
  )
}

function DepositSheet({ open, onClose, member, balance }: { open: boolean; onClose: () => void; member: Member; balance: number }) {
  const { state, dispatch } = useStore()
  const w = state.settings.wallet
  const term = w.members[member.id]?.termMonths ?? 6
  const invested = savingsInvested(state, member.id)
  const max = round2(Math.max(0, Math.min(balance, w.depositCap - invested)))
  const [v, setV] = useState('')
  const amount = Math.min(parseAmount(v), max)
  const gift = giftFor(state, member.id, amount)
  const monthLeft = giftLeftThisMonth(state, member.id)
  const capLeft = round2(Math.max(0, w.giftCap - giftWaiting(state, member.id)))
  const room = Math.min(monthLeft, capLeft)
  const idx = indexAt(state.market, clockNow())
  return (
    <Sheet open={open} onClose={onClose} title="📈 להשקיע ב-S&P 500">
      {!idx ? <Empty>נתוני הבורסה עוד נטענים – נסו שוב עוד מעט</Empty>
        : max <= 0 ? <Empty>{balance <= 0 ? 'אין כסף בארנק כרגע' : `הגעת לתקרת ההשקעה (${shekel(w.depositCap)})`}</Empty> : (
        <>
          <div className={`rounded-2xl p-3 mb-3 text-sm ${room > 0 ? 'bg-violet-50 border border-violet-200 text-violet-950' : 'bg-slate-50 border border-slate-200 text-slate-600'}`}>
            {room > 0
              ? <>🎁 נשארו לך החודש <b>{shekel(room)}</b> שאבא יכפיל</>
              : monthLeft <= 0
                ? <>🎁 את ההכפלה של החודש כבר קיבלת. מ-1 בחודש הבא אבא שוב יכפיל עד {shekel(w.members[member.id]?.base ?? 0)}.</>
                : <>🎁 כבר מחכות לך {shekel(giftWaiting(state, member.id))} מתנות מאבא (זו התקרה). כשהן יגיעו – אפשר שוב לקבל הכפלה.</>}
            <div className="text-xs opacity-75 mt-0.5">כל חודש אבא מכפיל עד {shekel(w.members[member.id]?.base ?? 0)} שמשקיעים (כמו דמי הכיס). מה שמעל – מושקע בבורסה בלי מתנה.</div>
          </div>
          <Field label={`כמה להשקיע? (עד ${shekel(max)})`}>
            <input className={`${inputCls} text-2xl text-center`} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="₪" autoFocus />
          </Field>
          {amount > 0 && (
            <div className="grid gap-2 mb-4">
              <div className="rounded-2xl bg-violet-50 border border-violet-200 p-3 text-violet-950 text-sm">
                {gift > 0
                  ? <>🎁 אם לא תמשוך עד <b>{fmtDate(addMonths(clockNow(), term))}</b> – אבא יוסיף לך <b>{shekel(gift)}</b>{gift < amount ? <> (על {shekel(gift)} מתוך {shekel(amount)} – זה מה שנשאר להכפלה החודש)</> : ''}. זה מאבא, לא מהבורסה.</>
                  : 'על ההשקעה הזאת אין מתנה, אבל היא עדיין צמודה למדד – עולה ויורדת עם הבורסה.'}
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 text-sm text-slate-700">
                <div className="font-semibold mb-1">📊 ומה הבורסה יכולה לעשות?</div>
                <div>אם המדד יעלה 10% ← ההשקעה תהיה <b className="text-emerald-700">{shekel(amount * 1.1)}</b></div>
                <div>אם המדד ירד 10% ← ההשקעה תהיה <b className="text-rose-700">{shekel(amount * 0.9)}</b></div>
                <div className="text-xs text-slate-500 mt-1">אף אחד לא יודע מראש. אפשר למשוך מתי שרוצים – לפי השווי של אותו יום.</div>
              </div>
            </div>
          )}
          <div className="flex gap-2">
            <button className={`${btnPrimary} flex-1`} disabled={amount <= 0} onClick={() => { dispatch({ type: 'deposit', memberId: member.id, amount }); setV(''); onClose() }}>להשקיע {amount > 0 ? shekel(amount) : ''}</button>
            <button className={btnGhost} onClick={onClose}>ביטול</button>
          </div>
        </>
      )}
    </Sheet>
  )
}

function GoalSheet({ open, onClose, member }: { open: boolean; onClose: () => void; member: Member }) {
  const { state, dispatch } = useStore()
  const cur = state.savingsGoals?.[member.id]
  const [name, setName] = useState(cur?.name ?? '')
  const [v, setV] = useState(cur ? String(cur.amount) : '')
  const amount = parseAmount(v)
  const save = (n: string, a: number) => { dispatch({ type: 'setSavingsGoal', memberId: member.id, name: n, amount: a }); onClose() }
  return (
    <Sheet open={open} onClose={onClose} title="🎯 על מה אני חוסך/ת?">
      <Field label="מה רוצים לקנות?">
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="למשל: AirPods" autoFocus />
      </Field>
      <Field label="כמה זה עולה?">
        <input className={`${inputCls} text-xl text-center`} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="₪" />
      </Field>
      <div className="flex gap-2">
        <button className={`${btnPrimary} flex-1`} disabled={!name.trim() || amount <= 0} onClick={() => save(name, amount)}>שמירה</button>
        {cur && <button className={btnGhost} onClick={() => save('', 0)}>למחוק מטרה</button>}
      </div>
    </Sheet>
  )
}

function WithdrawSheet({ d, onClose }: { d: Deposit | null; onClose: () => void }) {
  const { state, dispatch } = useStore()
  const [v, setV] = useState('')
  if (!d) return null
  const value = depositValue(d, state.market)
  const amount = Math.min(parseAmount(v), value)
  const r = amount > 0 ? whatIfWithdraw(d, amount, state.market) : null
  const close = () => { setV(''); onClose() }
  return (
    <Sheet open onClose={close} title="↩️ משיכה מההשקעה">
      <Field label={`כמה למשוך? (שווה היום ${shekel(value)})`}>
        <input className={`${inputCls} text-2xl text-center`} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="₪" autoFocus />
      </Field>
      <button className="text-xs text-indigo-600 -mt-2 mb-3" onClick={() => setV(String(value))}>הכול ({shekel(value)})</button>
      {r && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 mb-4 text-amber-950 text-sm leading-relaxed grid gap-1">
          <div className="font-bold">💭 מה יקרה אם תמשוך {shekel(amount)} עכשיו?</div>
          <div>{shekel(amount)} ייכנסו לארנק{r.closes ? ' וההשקעה הזאת תיסגר' : ''}.</div>
          {r.giftLost > 0 && <div className="text-rose-700 font-semibold">🎁 תפסיד {shekel(r.giftLost)} מהמתנה של אבא (נשארו רק {daysLeft(d)} ימים).</div>}
          {r.marketNow < 0 && <div>📉 כרגע ההשקעה בירידה של {shekel(-r.marketNow)}. אם תמשוך עכשיו – הירידה הופכת להפסד אמיתי. לאורך השנים, אחרי ירידות המדד חזר לעלות – לפעמים אחרי חודשים, לפעמים אחרי שנים.</div>}
          {r.marketNow > 0 && <div>📈 הבורסה הרוויחה לך {shekel(r.marketNow)} – אם תמשוך, הרווח הזה שלך.</div>}
        </div>
      )}
      <div className="flex gap-2">
        <button className={`${btnGhost} flex-1`} onClick={close}>אני מחכה 💪</button>
        <button className="rounded-xl bg-amber-500 text-white font-semibold px-4 py-2.5 disabled:opacity-40" disabled={!r}
          onClick={() => { dispatch({ type: 'depositWithdraw', depositId: d.id, amount }); close() }}>למשוך</button>
      </div>
    </Sheet>
  )
}

// ======================= month picture (kid + parent) =======================

/** "Everything that came to me this month" – pocket money, coins, extras, dad's gifts. */
function MonthCard({ memberId, month, title }: { memberId: string; month: string; title?: string }) {
  const { state } = useStore()
  const m = monthSummary(state, memberId, month)
  const prev = monthSummary(state, memberId, previousMonth(month))
  const row = (label: string, v: number) => v !== 0 && (
    <div className="flex justify-between"><span>{label}</span><span className={v < 0 ? 'text-rose-600' : ''}>{v < 0 ? '−' : ''}{shekel(Math.abs(v))}</span></div>
  )
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 text-sm">
      <div className="font-semibold mb-2">{title ?? `📅 מה קיבלת ב${hebrewMonth(month)}`}</div>
      <div className="grid gap-1">
        {row('💵 דמי כיס', m.allowance)}
        {row('🪙 מטבעות שהפכו לכסף', m.converted)}
        {row('🎁 מתנות / קנסות מההורים', m.adjusted)}
        {row('🎁 מתנה מאבא בהשקעה', m.gifts)}
        {row('🛍️ כסף מחוץ לדמי הכיס', m.extras)}
        {m.total === 0 && <div className="text-slate-400">עוד לא נכנס כסף החודש</div>}
      </div>
      {m.extrasList.length > 0 && (
        <div className="mt-2 rounded-xl bg-slate-50 p-2 text-xs text-slate-600 grid gap-0.5">
          {m.extrasList.map((x) => <div key={x.id}>🛍️ {shekel(x.amount)} – {x.note} ({new Date(x.at).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })})</div>)}
        </div>
      )}
      <div className="flex justify-between font-bold border-t border-slate-100 mt-2 pt-2">
        <span>בסך הכול{title ? "" : " הגיע אליך"}</span><span>{shekel(m.total)}</span>
      </div>
      {prev.total > 0 && <div className="text-xs text-slate-400 mt-1">ב{hebrewMonth(previousMonth(month))}: {shekel(prev.total)}</div>}
    </div>
  )
}

/** Child asks for money from the wallet – goes to the parents' approvals. */
function RequestSheet({ member, balance, onClose }: { member: Member; balance: number; onClose: () => void }) {
  const { state, dispatch } = useStore()
  const open = (state.moneyRequests ?? []).filter((r) => r.memberId === member.id && r.status === 'requested')
  const left = round2(balance - open.reduce((s, r) => s + r.amount, 0))
  const [v, setV] = useState('')
  const [reason, setReason] = useState('')
  const amount = Math.min(parseAmount(v), left)
  return (
    <Sheet open onClose={onClose} title="💸 לבקש כסף מהארנק">
      <p className="text-sm text-slate-600 mb-3">הבקשה מגיעה להורים. כשהם נותנים לך את הכסף (מזומן / ביט) – הוא יוצא מהארנק.</p>
      {left <= 0 ? <Empty>{balance <= 0 ? 'אין כסף בארנק כרגע' : 'כבר ביקשת את כל מה שיש בארנק'}</Empty> : (
        <>
          <Field label={`כמה? (אפשר עד ${shekel(left)})`}>
            <input className={`${inputCls} text-2xl text-center`} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="₪" autoFocus />
          </Field>
          <Field label="בשביל מה?">
            <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="למשל: סרט עם חברים" maxLength={80} />
          </Field>
          <button className={`${btnPrimary} w-full`} disabled={amount <= 0 || !reason.trim()}
            onClick={() => { dispatch({ type: 'requestMoney', memberId: member.id, amount, reason }); onClose() }}>לשלוח בקשה{amount > 0 ? ` – ${shekel(amount)}` : ''}</button>
        </>
      )}
      {open.length > 0 && <div className="text-xs text-slate-500 mt-3">מחכות לאישור: {open.map((r) => `${shekel(r.amount)} (${r.reason})`).join(', ')}</div>}
    </Sheet>
  )
}

// ======================= parent =======================

export function ParentWallets() {
  const { state, dispatch } = useStore()
  const w = state.settings.wallet
  const kids = children(state)
  const month = monthKey()
  const due = kids.filter((k) => (w.members[k.id]?.base ?? 0) > 0 && !allowancePaid(state, k.id, month))
  const [detail, setDetail] = useState<Member | null>(null)
  const open = state.deposits.filter((d) => d.status === 'open')
  const inWallets = round2(kids.reduce((s, k) => s + walletBalance(state, k.id), 0))
  const inInvest = round2(kids.reduce((s, k) => s + savingsTotal(state, k.id), 0))
  const pendingGifts = round2(open.filter((d) => !giftDue(d)).reduce((s, d) => s + giftAmount(d), 0))
  const today = lastDayChange(state.market)
  const sums = kids.map((k) => ({ k, m: monthSummary(state, k.id, month) }))
  const monthTotal = round2(sums.reduce((s, x) => s + x.m.total, 0))

  return (
    <>
      <button className={`${btnPrimary} w-full mb-2`} disabled={!due.length} onClick={() => dispatch({ type: 'payAllowance', month, by: '' })}>
        {due.length ? `💵 לזכות דמי כיס ל${hebrewMonth(month)} (${due.map((k) => k.name).join(', ')})` : `✓ דמי הכיס ל${hebrewMonth(month)} זוכו`}
      </button>
      <label className="flex items-center gap-2 mb-1 px-1 text-sm">
        <input type="checkbox" className="w-5 h-5 accent-indigo-600" checked={!!w.autoAllowance}
          onChange={(e) => dispatch({ type: 'setSettings', wallet: { ...w, autoAllowance: e.target.checked } })} />
        לזכות דמי כיס לבד ב-1 לכל חודש
      </label>
      <p className="text-xs text-slate-400 mb-5 px-1">הזיכוי נרשם בארנק. כשנותנים כסף ביד או בביט – לוחצים על הילד ← "💵 נתתי כסף".</p>

      <Section title='🏦 "הבנק של אבא"' aside={shekel(inWallets + inInvest + pendingGifts)}>
        <div className="bg-white rounded-2xl border border-slate-200 p-3 grid grid-cols-3 text-center text-sm">
          <div><div className="text-slate-500 text-xs">👛 בארנקים</div><div className="font-bold">{shekel(inWallets)}</div></div>
          <div><div className="text-slate-500 text-xs">📈 בהשקעות</div><div className="font-bold">{shekel(inInvest)}</div></div>
          <div><div className="text-slate-500 text-xs">🎁 מתנות שהבטחת</div><div className="font-bold text-violet-700">{shekel(pendingGifts)}</div></div>
        </div>
        <p className="text-xs text-slate-400 mt-1 px-1">זה הכסף שהילדים יכולים לבקש ממך – כדאי שיהיה זמין.</p>
      </Section>

      <Section title="הילדים" aside="לוחצים לפירוט">
        <div className="grid gap-2">
          {kids.map((k) => {
            const b = breakdown(openDeposits(state, k.id), state.market)
            const cap = w.members[k.id]?.bonusCap ?? 0
            const req = (state.moneyRequests ?? []).filter((r) => r.memberId === k.id && r.status === 'requested').length
            return (
              <button key={k.id} onClick={() => setDetail(k)} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3 text-right">
                <Avatar member={k} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold">{k.name}{req > 0 && <span className="text-xs text-amber-700 font-normal"> · 💸 {req} בקשות</span>}</div>
                  <div className="text-sm text-slate-500">
                    {walletBalance(state, k.id) < 0
                      ? <span className="text-rose-600 font-semibold">📌 מקדמה {shekel(-walletBalance(state, k.id))}</span>
                      : <>👛 {shekel(walletBalance(state, k.id))}</>} · 📈 {shekel(b.value)}
                    {b.principal > 0 && <span className={upDown(b.market)}> ({pct(b.marketPct)})</span>}
                  </div>
                  <div className="text-xs text-slate-400">🪙 המרות החודש: {shekel(convertedInMonth(state, k.id))} מתוך {shekel(cap)}</div>
                  {state.savingsGoals?.[k.id] && <div className="text-xs text-indigo-600">🎯 {state.savingsGoals[k.id].name} – {shekel(b.value)} / {shekel(state.savingsGoals[k.id].amount)}</div>}
                </div>
                <span className="text-slate-300">‹</span>
              </button>
            )
          })}
        </div>
      </Section>

      <Section title={`📅 ${hebrewMonth(month)} – כמה הגיע לילדים`} aside={shekel(monthTotal)}>
        <div className="bg-white rounded-2xl border border-slate-200 p-3 text-sm grid gap-1">
          <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-x-3 text-xs text-slate-500">
            <span /><span>💵 דמי כיס</span><span>🪙 המרות</span><span>💸 נוסף</span><span>סה"כ</span>
          </div>
          {sums.map(({ k, m }) => (
            <div key={k.id} className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-x-3 items-center">
              <span>{k.name}</span><span>{shekel(m.allowance)}</span><span>{shekel(m.converted)}</span><span>{shekel(m.extras)}</span><span className="font-semibold">{shekel(m.total)}</span>
            </div>
          ))}
          <div className="text-xs text-slate-400 mt-1">"סה"כ" כולל גם תוספות/הורדות ומתנות בהשקעה.</div>
        </div>
      </Section>

      {open.length > 0 && (
        <Section title="📈 ההשקעות של הילדים" aside={pendingGifts > 0 ? `🎁 מתנות שתוסיף: ${shekel(pendingGifts)}` : undefined}>
          <div className="grid gap-2">
            {[...open].sort((a, b) => a.end - b.end).map((d) => {
              const g = giftAmount(d)
              return (
                <div key={d.id} className="bg-white rounded-2xl border border-slate-200 p-3 text-sm flex justify-between gap-2">
                  <span>{state.members.find((m) => m.id === d.memberId)?.name} · השקיע {shekel(d.principal)} · שווה {shekel(depositValue(d, state.market))}</span>
                  <span className="text-violet-700 shrink-0">{giftDue(d) ? (g ? `🎁 ${shekel(g)} ✓` : '') : g ? `🎁 ${shekel(g)} ב-${new Date(d.end).toLocaleDateString('he-IL')}` : ''}</span>
                </div>
              )
            })}
          </div>
          {today !== undefined && <p className="text-xs text-slate-400 mt-2 px-1">S&amp;P 500 ביום המסחר האחרון: {pct(today)} · המתנה נכנסת לבד להשקעה בתאריך שלה.</p>}
        </Section>
      )}
      {detail && <KidMoneySheet member={detail} onClose={() => setDetail(null)} />}
    </>
  )
}

/** One child's money, for the parent: history, investments, goal – and the actions. */
function KidMoneySheet({ member, onClose }: { member: Member; onClose: () => void }) {
  const { state, dispatch } = useStore()
  const [mode, setMode] = useState<null | 'pay' | 'adjust' | 'extra'>(null)
  const bal = walletBalance(state, member.id)
  const limit = advanceLimit(state, member.id)
  const b = breakdown(openDeposits(state, member.id), state.market)
  const goal = state.savingsGoals?.[member.id]
  const history = state.ledger.filter((e) => e.memberId === member.id).slice(-15).reverse()
  const extras = (state.extras ?? []).filter((x) => x.memberId === member.id).slice(-10).reverse()
  return (
    <Sheet open onClose={onClose} title={`💰 ${member.name}`}>
      <div className="grid grid-cols-2 gap-2 mb-3 text-center">
        {bal < 0
          ? <div className="rounded-2xl bg-rose-50 p-3"><div className="text-xs text-rose-800">📌 מקדמה (קיבל/ה מראש)</div><div className="text-xl font-bold text-rose-700">-{shekel(-bal)}</div><div className="text-[11px] text-rose-700">יירד מדמי הכיס הבאים</div></div>
          : <div className="rounded-2xl bg-emerald-50 p-3"><div className="text-xs text-emerald-800">👛 בארנק</div><div className="text-xl font-bold">{shekel(bal)}</div></div>}
        <div className="rounded-2xl bg-indigo-50 p-3"><div className="text-xs text-indigo-800">📈 בהשקעה</div><div className="text-xl font-bold">{shekel(b.value)}</div>
          {b.principal > 0 && <div className={`text-xs ${upDown(b.market)}`}>{signed(b.market)} מהבורסה · 🎁 {shekel(b.gift + b.giftPending)}</div>}</div>
      </div>
      {goal && (
        <div className="mb-3">
          <div className="text-sm mb-1">🎯 {goal.name}: {shekel(b.value)} / {shekel(goal.amount)}</div>
          <Bar value={Math.min(1, b.value / goal.amount)} className="bg-indigo-500" />
        </div>
      )}
      <div className="grid gap-2 mb-4">
        {[
          { id: 'pay' as const, icon: '💵', title: 'נתתי כסף ביד / בביט', sub: 'יורד מהארנק. אפשר גם יותר ממה שיש – כמקדמה', cls: 'bg-emerald-50 border-emerald-200', off: bal + limit <= 0 },
          { id: 'adjust' as const, icon: '🎁', title: 'מתנה או קנס', sub: 'מוסיף לארנק (יום הולדת) או מוריד (כוס שנשברה)', cls: 'bg-white border-slate-200', off: false },
          { id: 'extra' as const, icon: '🛍️', title: 'כסף מחוץ לדמי הכיס', sub: 'רק לרישום (טיול, קניון) – הארנק לא משתנה', cls: 'bg-amber-50 border-amber-200', off: false },
        ].map((x) => (
          <button key={x.id} onClick={() => setMode(mode === x.id ? null : x.id)} disabled={x.off}
            className={`text-right rounded-2xl border p-3 flex items-center gap-3 disabled:opacity-40 ${x.cls} ${mode === x.id ? 'ring-2 ring-indigo-400' : ''}`}>
            <span className="text-2xl">{x.icon}</span>
            <span className="flex-1"><span className="block font-semibold">{x.title}</span><span className="block text-xs text-slate-500">{x.sub}</span></span>
            <span className="text-slate-400">{mode === x.id ? '▴' : '▾'}</span>
          </button>
        ))}
      </div>
      {mode === 'pay' && <AmountForm title={`כמה נתת ל${member.name}? (יש בארנק ${shekel(bal)})`} max={round2(bal + limit)} placeholder="למשל: ביט לסרט" button="לרשום – יורד מהארנק"
        hint={(amount) => amount > bal ? `📌 ${shekel(round2(amount - Math.max(0, bal)))} מזה מקדמה – יירד מדמי הכיס הבאים (אפשר מקדמה עד ${shekel(limit)})` : null}
        onDone={(amount, note) => { if (amount) dispatch({ type: 'payout', memberId: member.id, amount, note: note || undefined, by: '' }); setMode(null) }} />}
      {mode === 'adjust' && <AdjustForm bal={bal}
        onDone={(amount, note) => { if (amount) dispatch({ type: 'adjust', memberId: member.id, amount, note, by: '' }); setMode(null) }} />}
      {mode === 'extra' && <AmountForm title="כסף שנתת מחוץ לדמי הכיס – רק כדי שיראו כמה הגיע אליהם החודש" placeholder="למשל: טיול בקניון" button="לרשום" needNote
        onDone={(amount, note) => { if (amount) dispatch({ type: 'giveExtra', memberId: member.id, amount, note, by: '' }); setMode(null) }} />}

      <div className="mb-4"><MonthCard memberId={member.id} month={monthKey()} title={`📅 מה הגיע ל${member.name} ב${hebrewMonth(monthKey())}`} /></div>

      {extras.length > 0 && (
        <div className="mb-4">
          <div className="text-sm font-semibold mb-1">🛍️ כסף מחוץ לדמי הכיס</div>
          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 text-sm">
            {extras.map((x) => (
              <div key={x.id} className="flex items-center gap-2 p-2">
                <span className="flex-1">{x.note} · {new Date(x.at).toLocaleDateString('he-IL')}</span>
                <span className="font-semibold">{shekel(x.amount)}</span>
                <button onClick={() => { if (confirm('למחוק את הרישום?')) dispatch({ type: 'removeExtra', id: x.id }) }} className="text-slate-400 px-1" aria-label="מחיקה">✕</button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="text-sm font-semibold mb-1">מה קרה בארנק</div>
      {history.length === 0 ? <Empty>עוד אין תנועות</Empty> : (
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 text-sm">
          {history.map((e) => (
            <div key={e.id} className="flex items-center gap-2 p-2">
              <span>{KIND[e.kind].icon}</span>
              <span className="flex-1">{KIND[e.kind].label}{e.note ? ` · ${e.note}` : ''}{e.month ? ` · ${hebrewMonth(e.month)}` : ''}<span className="text-xs text-slate-400"> · {new Date(e.at).toLocaleDateString('he-IL')}</span></span>
              <span className={`font-semibold ${e.amount >= 0 ? 'text-emerald-600' : 'text-slate-500'}`}>{e.amount >= 0 ? '+' : '−'}{shekel(Math.abs(e.amount))}</span>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  )
}

function AmountForm({ title, max, placeholder, button, needNote, hint, onDone }: {
  title: string; max?: number; placeholder: string; button: string; needNote?: boolean; hint?: (amount: number) => string | null; onDone: (amount: number, note: string) => void
}) {
  const [v, setV] = useState('')
  const [note, setNote] = useState('')
  const amount = max === undefined ? parseAmount(v) : Math.min(parseAmount(v), max)
  return (
    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 mb-4">
      <div className="text-sm mb-2">{title}</div>
      <div className="grid gap-2 mb-3">
        <label className="grid gap-1">
          <span className="text-xs font-semibold text-slate-600">סכום</span>
          <input className={inputCls} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="₪" autoFocus />
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-semibold text-slate-600">{needNote ? 'על מה?' : 'על מה? (לא חובה)'}</span>
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder={placeholder} maxLength={80} />
        </label>
      </div>
      {max !== undefined && parseAmount(v) > max && <div className="text-xs text-rose-600 mb-2">אפשר עד {shekel(max)} – נרשום {shekel(max)}</div>}
      {hint?.(amount) && <div className="text-xs text-amber-800 bg-amber-50 rounded-lg p-2 mb-2">{hint(amount)}</div>}
      <div className="flex gap-2">
        <button className={`${btnPrimary} flex-1`} disabled={amount <= 0 || (needNote && !note.trim())} onClick={() => onDone(amount, note.trim())}>{button}{amount > 0 ? ` (${shekel(amount)})` : ''}</button>
        <button className={btnGhost} onClick={() => onDone(0, '')}>ביטול</button>
      </div>
    </div>
  )
}

function AdjustForm({ bal, onDone }: { bal: number; onDone: (amount: number, note: string) => void }) {
  const [sign, setSign] = useState<1 | -1>(1)
  const [v, setV] = useState('')
  const [note, setNote] = useState('')
  const amount = sign < 0 ? Math.min(parseAmount(v), bal) : parseAmount(v)
  return (
    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 mb-4">
      <div className="grid grid-cols-2 gap-2 mb-2">
        <button onClick={() => setSign(1)} className={`rounded-xl py-1.5 text-sm border ${sign > 0 ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-white border-slate-200'}`}>➕ להוסיף לארנק</button>
        <button onClick={() => setSign(-1)} className={`rounded-xl py-1.5 text-sm border ${sign < 0 ? 'bg-rose-500 text-white border-rose-500' : 'bg-white border-slate-200'}`}>➖ להוריד מהארנק</button>
      </div>
      <div className="grid gap-2 mb-2">
        <label className="grid gap-1">
          <span className="text-xs font-semibold text-slate-600">סכום</span>
          <input className={inputCls} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="₪" autoFocus />
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-semibold text-slate-600">למה?</span>
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder={sign > 0 ? 'למשל: מתנת יום הולדת' : 'למשל: הכוס שנשברה'} maxLength={80} />
        </label>
      </div>
      <div className="text-xs text-slate-500 mb-2">הילד רואה את הסיבה בארנק שלו.</div>
      <div className="flex gap-2">
        <button className={`${btnPrimary} flex-1`} disabled={amount <= 0 || !note.trim()} onClick={() => onDone(sign * amount, note.trim())}>
          {sign > 0 ? 'להוסיף' : 'להוריד'}{amount > 0 ? ` ${shekel(amount)}` : ''}
        </button>
        <button className={btnGhost} onClick={() => onDone(0, '')}>ביטול</button>
      </div>
    </div>
  )
}
