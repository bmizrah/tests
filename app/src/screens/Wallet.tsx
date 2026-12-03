import { useMemo, useState } from 'react'
import { Avatar, Bar, Empty, Field, Section, Sheet, btnGhost, btnPrimary, inputCls } from '../components/ui'
import { children, coinsOf } from '../lib/game'
import {
  allowancePaid, convertedInMonth, daysLeft, depositBalance, hebrewMonth, isMatured, monthKey, openDeposits, payoutAtEnd,
  previewDeposit, round2, savingsTotal, shekel, walletBalance, whatIfWithdraw,
} from '../lib/wallet'
import { useStore } from '../store'
import type { Deposit, LedgerEntry, Member } from '../types'

const fmtDate = (ms: number) => new Date(ms).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' })

const KIND: Record<LedgerEntry['kind'], { label: string; icon: string }> = {
  allowance: { label: 'דמי כיס', icon: '💵' },
  convert: { label: 'המרת מטבעות', icon: '🪙' },
  deposit: { label: 'הפקדה לחיסכון', icon: '🏦' },
  withdraw: { label: 'משיכה מהחיסכון', icon: '↩️' },
  matured: { label: 'פיקדון הבשיל', icon: '🎉' },
  payout: { label: 'קיבלתי כסף', icon: '👛' },
}

const parseAmount = (v: string) => Math.max(0, Math.round(Number(v.replace(/[^\d.]/g, '')) * 100) / 100 || 0)

// ======================= child =======================

export function KidMoney({ member }: { member: Member }) {
  const { state, dispatch } = useStore()
  const w = state.settings.wallet
  const mine = w.members[member.id]
  const balance = walletBalance(state, member.id)
  const saved = savingsTotal(state, member.id)
  const deposits = openDeposits(state, member.id)
  const [convertOpen, setConvertOpen] = useState(false)
  const [depositOpen, setDepositOpen] = useState(false)
  const [withdrawFrom, setWithdrawFrom] = useState<Deposit | null>(null)
  const history = state.ledger.filter((e) => e.memberId === member.id).slice(-8).reverse()

  if (!mine) return <Empty>עוד לא הוגדרו לך דמי כיס</Empty>

  return (
    <>
      <div className="rounded-3xl p-5 mb-5 text-white bg-gradient-to-br from-emerald-500 to-teal-700 shadow-lg">
        <div className="text-sm opacity-90">👛 בארנק שלי</div>
        <div className="text-4xl font-extrabold my-1">{shekel(balance)}</div>
        <div className="text-sm opacity-90">🏦 בחיסכון: {shekel(saved)}</div>
        <div className="grid grid-cols-2 gap-2 mt-4">
          <button onClick={() => setConvertOpen(true)} className="rounded-2xl bg-white/20 py-2.5 font-semibold">🪙 להמיר מטבעות</button>
          <button onClick={() => setDepositOpen(true)} disabled={balance <= 0} className="rounded-2xl bg-white text-emerald-800 py-2.5 font-semibold disabled:opacity-50">🏦 לחסוך</button>
        </div>
      </div>

      <Section title="🏦 החיסכון שלי" aside={`ריבית ${Math.round(w.annualRate * 100)}% לשנה`}>
        <div className="grid gap-3">
          {deposits.length === 0 && <Empty>אין חיסכון פתוח. כסף שמחכה – גדל! 🌱</Empty>}
          {deposits.map((d) => <DepositCard key={d.id} d={d} onWithdraw={() => setWithdrawFrom(d)}
            onClaim={() => dispatch({ type: 'depositClaim', depositId: d.id })} />)}
        </div>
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
      <DepositSheet open={depositOpen} onClose={() => setDepositOpen(false)} member={member} balance={balance} saved={saved} />
      <WithdrawSheet d={withdrawFrom} onClose={() => setWithdrawFrom(null)} />
    </>
  )
}

function DepositCard({ d, onWithdraw, onClaim }: { d: Deposit; onWithdraw: () => void; onClaim: () => void }) {
  const bal = depositBalance(d)
  const end = payoutAtEnd(d)
  const matured = isMatured(d)
  const progress = (Date.now() - d.start) / (d.end - d.start)
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4">
      <div className="flex items-baseline justify-between">
        <div className="font-bold text-lg">{shekel(bal)}</div>
        <div className="text-xs text-slate-500">עד {fmtDate(d.end)}</div>
      </div>
      <Bar value={progress} className="bg-emerald-500" h="h-3" />
      <div className="text-sm text-slate-600 mt-2">
        {matured ? '🎉 הפיקדון הבשיל!' : `עוד ${daysLeft(d)} ימים`} · בסוף: <b className="text-emerald-700">{shekel(end.total)}</b>
        {end.doubled ? ' (כולל הכפלה של אבא ✨)' : d.withdrawals.length ? ' (בלי הכפלה – הייתה משיכה)' : ''}
      </div>
      {matured
        ? <button onClick={onClaim} className={`${btnPrimary} w-full mt-3 bg-emerald-600`}>🎉 לקבל {shekel(end.total)} לארנק</button>
        : <button onClick={onWithdraw} className="text-sm text-slate-500 mt-2 underline">למשוך כסף מהחיסכון</button>}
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

function DepositSheet({ open, onClose, member, balance, saved }: { open: boolean; onClose: () => void; member: Member; balance: number; saved: number }) {
  const { state, dispatch } = useStore()
  const w = state.settings.wallet
  const term = w.members[member.id]?.termMonths ?? 6
  const max = round2(Math.max(0, Math.min(balance, w.depositCap - saved)))
  const [v, setV] = useState('')
  const amount = Math.min(parseAmount(v), max)
  const preview = useMemo(() => previewDeposit(amount, term, w.annualRate, w.doubleAtEnd), [amount, term, w.annualRate, w.doubleAtEnd])
  return (
    <Sheet open={open} onClose={onClose} title="🏦 חיסכון חדש">
      {max <= 0 ? <Empty>{balance <= 0 ? 'אין כסף בארנק כרגע' : `הגעת לתקרת החיסכון (${shekel(w.depositCap)})`}</Empty> : (
        <>
          <Field label={`כמה לחסוך? (עד ${shekel(max)})`}>
            <input className={`${inputCls} text-2xl text-center`} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="₪" autoFocus />
          </Field>
          {amount > 0 && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 mb-4 text-emerald-900">
              <div>אם תחכה עד <b>{fmtDate(preview.end)}</b> ({term} חודשים):</div>
              <div className="text-3xl font-extrabold my-1">{shekel(preview.total)}</div>
              <div className="text-sm">ריבית {shekel(preview.interest)}{preview.doubled ? ' – כולל הכפלה של אבא אם לא תמשוך באמצע ✨' : ''}</div>
            </div>
          )}
          <p className="text-xs text-slate-500 mb-4">אפשר למשוך באמצע, אבל אז הכסף שנמשך מפסיק להרוויח, וההכפלה בסוף מתבטלת.</p>
          <div className="flex gap-2">
            <button className={`${btnPrimary} flex-1`} disabled={amount <= 0} onClick={() => { dispatch({ type: 'deposit', memberId: member.id, amount }); setV(''); onClose() }}>להפקיד {amount > 0 ? shekel(amount) : ''}</button>
            <button className={btnGhost} onClick={onClose}>ביטול</button>
          </div>
        </>
      )}
    </Sheet>
  )
}

function WithdrawSheet({ d, onClose }: { d: Deposit | null; onClose: () => void }) {
  const { dispatch } = useStore()
  const [v, setV] = useState('')
  if (!d) return null
  const bal = depositBalance(d)
  const amount = Math.min(parseAmount(v), bal)
  const r = amount > 0 ? whatIfWithdraw(d, amount) : null
  const close = () => { setV(''); onClose() }
  return (
    <Sheet open onClose={close} title="↩️ משיכה מהחיסכון">
      <Field label={`כמה למשוך? (בחיסכון ${shekel(bal)})`}>
        <input className={`${inputCls} text-2xl text-center`} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="₪" autoFocus />
      </Field>
      {r && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 mb-4 text-amber-950 text-sm leading-relaxed">
          <div className="font-bold mb-1">💭 מה יקרה אם תמשוך {shekel(amount)} עכשיו?</div>
          {r.closes
            ? <div>החיסכון ייסגר ותקבל עכשיו <b>{shekel(r.now)}</b>.</div>
            : <div>תקבל עכשיו {shekel(r.now)}, ובעוד {daysLeft(d)} ימים עוד <b>{shekel(r.atEnd)}</b>.</div>}
          <div>אם תחכה – תקבל בסוף <b>{shekel(r.hold.total)}</b>.</div>
          {r.lost > 0 && <div className="mt-1 text-rose-700 font-semibold">תפסיד {shekel(r.lost)}{r.hold.doubled && !r.keepsDoubling ? ' ואת ההכפלה של אבא' : ''}.</div>}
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
  const owed = round2(kids.reduce((s, k) => s + walletBalance(state, k.id) + savingsTotal(state, k.id), 0))
  const maturing = state.deposits.filter((d) => d.status === 'open').map((d) => ({ d, end: payoutAtEnd(d) }))

  return (
    <>
      <button className={`${btnPrimary} w-full mb-2`} disabled={!due.length} onClick={() => dispatch({ type: 'payAllowance', month, by: '' })}>
        {due.length ? `💵 לזכות דמי כיס ל${hebrewMonth(month)} (${due.map((k) => k.name).join(', ')})` : `✓ דמי הכיס ל${hebrewMonth(month)} זוכו`}
      </button>
      <p className="text-xs text-slate-400 mb-5 px-1">הזיכוי נרשם בארנק. כשנותנים כסף בפועל (מזומן / ביט) – לוחצים "שולם".</p>

      <Section title="הארנקים" aside={`סה"כ אצל "הבנק של אבא": ${shekel(owed)}`}>
        <div className="grid gap-2">
          {kids.map((k) => (
            <div key={k.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3">
              <Avatar member={k} />
              <div className="flex-1 min-w-0">
                <div className="font-semibold">{k.name}</div>
                <div className="text-sm text-slate-500">
                  👛 {shekel(walletBalance(state, k.id))} · 🏦 {shekel(savingsTotal(state, k.id))} · 🪙 החודש {shekel(convertedInMonth(state, k.id))}
                </div>
              </div>
              <button onClick={() => setPayTo(k)} disabled={walletBalance(state, k.id) <= 0} className="rounded-full bg-emerald-500 text-white text-sm font-semibold px-3 py-2 disabled:opacity-30">שולם</button>
            </div>
          ))}
        </div>
      </Section>

      {maturing.length > 0 && (
        <Section title="פיקדונות פתוחים" aside="מה תשלם בסוף">
          <div className="grid gap-2">
            {maturing.sort((a, b) => a.d.end - b.d.end).map(({ d, end }) => (
              <div key={d.id} className="bg-white rounded-2xl border border-slate-200 p-3 text-sm flex justify-between">
                <span>{state.members.find((m) => m.id === d.memberId)?.name} · {shekel(depositBalance(d))} · עד {fmtDate(d.end)}</span>
                <span className="font-semibold">{shekel(end.total)}{end.doubled ? ' ✨' : ''}</span>
              </div>
            ))}
          </div>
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
