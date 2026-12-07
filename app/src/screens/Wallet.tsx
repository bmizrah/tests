import { useState } from 'react'
import { Avatar, Bar, Empty, Field, Section, Sheet, btnGhost, btnPrimary, inputCls } from '../components/ui'
import { children, coinsOf } from '../lib/game'
import { closesSince, indexAt, lastDayChange, latestClose } from '../lib/market'
import {
  addMonths, allowancePaid, breakdown, convertedInMonth, daysLeft, depositValue, giftAmount, giftDue, giftFor, hebrewMonth, monthKey,
  openDeposits, pct, round2, savingsInvested, savingsTotal, shekel, walletBalance, whatIfWithdraw, withdrawn,
} from '../lib/wallet'
import { useStore } from '../store'
import type { Deposit, LedgerEntry, MarketData, Member } from '../types'

const fmtDate = (ms: number) => new Date(ms).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' })
const fmtDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

const KIND: Record<LedgerEntry['kind'], { label: string; icon: string }> = {
  allowance: { label: 'דמי כיס', icon: '💵' },
  convert: { label: 'המרת מטבעות', icon: '🪙' },
  deposit: { label: 'השקעה ב-S&P 500', icon: '📈' },
  withdraw: { label: 'משיכה מההשקעה', icon: '↩️' },
  matured: { label: 'פיקדון הבשיל', icon: '🎉' },
  payout: { label: 'קיבלתי כסף', icon: '👛' },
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
  const [depositOpen, setDepositOpen] = useState(false)
  const [goalOpen, setGoalOpen] = useState(false)
  const [withdrawFrom, setWithdrawFrom] = useState<Deposit | null>(null)
  const history = state.ledger.filter((e) => e.memberId === member.id).slice(-8).reverse()
  const chartFrom = deposits.length ? Math.min(...deposits.map((d) => d.start)) : Date.now() - 90 * 864e5

  if (!mine) return <Empty>עוד לא הוגדרו לך דמי כיס</Empty>

  return (
    <>
      <div className="rounded-3xl p-5 mb-5 text-white bg-gradient-to-br from-emerald-500 to-teal-700 shadow-lg">
        <div className="text-sm opacity-90">👛 בארנק שלי</div>
        <div className="text-4xl font-extrabold my-1">{shekel(balance)}</div>
        <div className="text-sm opacity-90">📈 בהשקעה: {shekel(value)}{deposits.length ? ` (${pct(b.marketPct)} מהבורסה)` : ''}</div>
        <div className="grid grid-cols-2 gap-2 mt-4">
          <button onClick={() => setConvertOpen(true)} className="rounded-2xl bg-white/20 py-2.5 font-semibold">🪙 להמיר מטבעות</button>
          <button onClick={() => setDepositOpen(true)} disabled={balance <= 0} className="rounded-2xl bg-white text-emerald-800 py-2.5 font-semibold disabled:opacity-50">📈 להשקיע</button>
        </div>
      </div>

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
  const progress = Math.min(1, (Date.now() - d.start) / (d.end - d.start))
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
  const idx = indexAt(state.market, Date.now())
  return (
    <Sheet open={open} onClose={onClose} title="📈 להשקיע ב-S&P 500">
      {!idx ? <Empty>נתוני הבורסה עוד נטענים – נסו שוב עוד מעט</Empty>
        : max <= 0 ? <Empty>{balance <= 0 ? 'אין כסף בארנק כרגע' : `הגעת לתקרת ההשקעה (${shekel(w.depositCap)})`}</Empty> : (
        <>
          <Field label={`כמה להשקיע? (עד ${shekel(max)})`}>
            <input className={`${inputCls} text-2xl text-center`} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="₪" autoFocus />
          </Field>
          {amount > 0 && (
            <div className="grid gap-2 mb-4">
              <div className="rounded-2xl bg-violet-50 border border-violet-200 p-3 text-violet-950 text-sm">
                {gift > 0
                  ? <>🎁 אם לא תמשוך עד <b>{fmtDate(addMonths(Date.now(), term))}</b> – אבא יוסיף לך <b>{shekel(gift)}</b>. זה מאבא, לא מהבורסה.</>
                  : 'אבא כבר הבטיח את כל המתנה שלו על השקעות קודמות – על ההשקעה הזאת אין מתנה, אבל היא עדיין צמודה למדד.'}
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

// ======================= parent =======================

export function ParentWallets() {
  const { state, dispatch } = useStore()
  const kids = children(state)
  const month = monthKey()
  const due = kids.filter((k) => (state.settings.wallet.members[k.id]?.base ?? 0) > 0 && !allowancePaid(state, k.id, month))
  const [payTo, setPayTo] = useState<Member | null>(null)
  const open = state.deposits.filter((d) => d.status === 'open')
  const pendingGifts = round2(open.filter((d) => !giftDue(d)).reduce((s, d) => s + giftAmount(d), 0))
  const owed = round2(kids.reduce((s, k) => s + walletBalance(state, k.id) + savingsTotal(state, k.id), 0))
  const today = lastDayChange(state.market)

  return (
    <>
      <button className={`${btnPrimary} w-full mb-2`} disabled={!due.length} onClick={() => dispatch({ type: 'payAllowance', month, by: '' })}>
        {due.length ? `💵 לזכות דמי כיס ל${hebrewMonth(month)} (${due.map((k) => k.name).join(', ')})` : `✓ דמי הכיס ל${hebrewMonth(month)} זוכו`}
      </button>
      <p className="text-xs text-slate-400 mb-5 px-1">הזיכוי נרשם בארנק. כשנותנים כסף בפועל (מזומן / ביט) – לוחצים "שולם".</p>

      <Section title="הארנקים" aside={`סה"כ אצל "הבנק של אבא": ${shekel(owed)}`}>
        <div className="grid gap-2">
          {kids.map((k) => {
            const b = breakdown(openDeposits(state, k.id), state.market)
            return (
              <div key={k.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3">
                <Avatar member={k} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold">{k.name}</div>
                  <div className="text-sm text-slate-500">
                    👛 {shekel(walletBalance(state, k.id))} · 📈 {shekel(b.value)}
                    {b.principal > 0 && <span className={upDown(b.market)}> ({pct(b.marketPct)})</span>} · 🪙 החודש {shekel(convertedInMonth(state, k.id))}
                  </div>
                  {state.savingsGoals?.[k.id] && <div className="text-xs text-indigo-600">🎯 {state.savingsGoals[k.id].name} – {shekel(b.value)} / {shekel(state.savingsGoals[k.id].amount)}</div>}
                </div>
                <button onClick={() => setPayTo(k)} disabled={walletBalance(state, k.id) <= 0} className="rounded-full bg-emerald-500 text-white text-sm font-semibold px-3 py-2 disabled:opacity-30">שולם</button>
              </div>
            )
          })}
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
      <PayoutSheet member={payTo} onClose={() => setPayTo(null)} />
    </>
  )
}

function PayoutSheet({ member, onClose }: { member: Member | null; onClose: () => void }) {
  const { state, dispatch } = useStore()
  const [v, setV] = useState('')
  const [note, setNote] = useState('')
  if (!member) return null
  const bal = walletBalance(state, member.id)
  const amount = Math.min(parseAmount(v), bal)
  const close = () => { setV(''); setNote(''); onClose() }
  return (
    <Sheet open onClose={close} title={`👛 נתתי כסף ל${member.name}`}>
      <Field label={`כמה? (בארנק ${shekel(bal)})`}>
        <input className={`${inputCls} text-2xl text-center`} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="₪" autoFocus />
      </Field>
      <Field label="הערה (לא חובה)">
        <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="למשל: מזומן / ביט / לקניית כדור" />
      </Field>
      <button className={`${btnPrimary} w-full`} disabled={amount <= 0}
        onClick={() => { dispatch({ type: 'payout', memberId: member.id, amount, note: note.trim() || undefined, by: '' }); close() }}>
        לרשום {amount > 0 ? shekel(amount) : ''}
      </button>
    </Sheet>
  )
}
