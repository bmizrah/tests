import { useState } from 'react'
import { Avatar, Empty, Section, Sheet, btnGhost, btnPrimary, inputCls } from '../components/ui'
import { children, tasksFor } from '../lib/game'
import { useStore } from '../store'
import type { Completion, Member } from '../types'

/** "לפני 5 דקות", "לפני שעתיים", "אתמול"… */
export function timeAgo(ms: number, now = Date.now()) {
  const min = Math.max(0, Math.round((now - ms) / 60000))
  if (min < 1) return 'עכשיו'
  if (min < 60) return min === 1 ? 'לפני דקה' : `לפני ${min} דקות`
  const h = Math.round(min / 60)
  if (h < 24) return h === 1 ? 'לפני שעה' : h === 2 ? 'לפני שעתיים' : `לפני ${h} שעות`
  const d = Math.round(h / 24)
  return d === 1 ? 'אתמול' : d === 2 ? 'שלשום' : `לפני ${d} ימים`
}

const REJECT_REASONS = ['עוד לא מסודר עד הסוף', 'לא נעשה', 'צריך לעשות שוב, יותר טוב', 'נעשה רק חצי']
const PRAISE = ['כל הכבוד! 👏', 'עבודה מעולה ⭐', 'בלי שביקשנו – אלופים 💪']

/**
 * Parent's first tab: what the kids marked as done (approve / send back with a reason / approve with a bonus),
 * rewards to hand out, and a summary of today.
 */
export function Approvals() {
  const { state, dispatch } = useStore()
  const byId = (id: string) => state.members.find((m) => m.id === id)!
  const pending = state.completions.filter((c) => c.status === 'pending').sort((a, b) => a.createdAt - b.createdAt)
  const requests = state.purchases.filter((p) => p.status === 'requested')
  const cur = state.settings.currencyName
  const [rejecting, setRejecting] = useState<Completion | null>(null)
  const [praising, setPraising] = useState<Completion | null>(null)

  const approve = (c: Completion, bonus?: number, note?: string) => dispatch({ type: 'review', completionId: c.id, approve: true, bonus, note })
  const approveAll = () => { if (confirm(`לאשר את כל ${pending.length} המשימות?`)) pending.forEach((c) => approve(c)) }

  return (
    <>
      <Section title="משימות לאישור" aside={pending.length || undefined}>
        {pending.length > 1 && (
          <button onClick={approveAll} className="w-full mb-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold py-2.5">
            ✓ לאשר הכול ({pending.length})
          </button>
        )}
        <div className="grid gap-2">
          {pending.length === 0 && <Empty>אין מה לאשר כרגע ☕</Empty>}
          {pending.map((c) => {
            const m = byId(c.memberId)
            const partner = c.partnerId ? byId(c.partnerId) : undefined
            return (
              <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-2">
                <Avatar member={m} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold leading-snug">{c.title}</div>
                  <div className="text-sm text-slate-500">
                    {m.name}{partner && ` ← עזר ל${partner.name}`} · +{c.points} {cur} · {timeAgo(c.createdAt)}
                  </div>
                </div>
                <button onClick={() => setRejecting(c)} className="w-10 h-10 rounded-full bg-slate-100 shrink-0" aria-label="להחזיר">✕</button>
                <button onClick={() => setPraising(c)} className="w-10 h-10 rounded-full bg-amber-100 shrink-0" aria-label="אישור עם בונוס">⭐</button>
                <button onClick={() => approve(c)} className="w-10 h-10 rounded-full bg-emerald-500 text-white shrink-0" aria-label="אישור">✓</button>
              </div>
            )
          })}
        </div>
        {pending.length > 0 && <p className="text-xs text-slate-400 mt-2 px-1">✕ מחזיר לילד עם הסבר · ⭐ מאשר עם בונוס ומילה טובה · ✓ מאשר</p>}
      </Section>

      <Section title="פרסים לחלוקה" aside={requests.length || undefined}>
        <div className="grid gap-2">
          {requests.length === 0 && <Empty>אין בקשות פתוחות</Empty>}
          {requests.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3">
              <Avatar member={byId(p.memberId)} />
              <div className="flex-1">
                <div className="font-semibold">{p.title}</div>
                <div className="text-sm text-slate-500">{byId(p.memberId).name} · {p.cost} {cur} · {timeAgo(p.createdAt)}</div>
              </div>
              <button onClick={() => dispatch({ type: 'cancelPurchase', purchaseId: p.id })} className="text-sm text-slate-500 px-2">החזר</button>
              <button onClick={() => dispatch({ type: 'grant', purchaseId: p.id })} className="rounded-full bg-amber-400 px-3 py-2 text-sm font-semibold">ניתן 🎁</button>
            </div>
          ))}
        </div>
      </Section>

      <TodaySummary />

      {rejecting && <RejectSheet c={rejecting} name={byId(rejecting.memberId).name} onClose={() => setRejecting(null)}
        onSend={(note) => { dispatch({ type: 'review', completionId: rejecting.id, approve: false, note }); setRejecting(null) }} />}
      {praising && <PraiseSheet c={praising} name={byId(praising.memberId).name} cur={cur} onClose={() => setPraising(null)}
        onSend={(bonus, note) => { approve(praising, bonus, note); setPraising(null) }} />}
    </>
  )
}

function RejectSheet({ c, name, onClose, onSend }: { c: Completion; name: string; onClose: () => void; onSend: (note: string) => void }) {
  const [note, setNote] = useState('')
  return (
    <Sheet open onClose={onClose} title={`↩️ להחזיר ל${name}`}>
      <p className="text-sm text-slate-600 mb-3">"{c.title}" יחזור לרשימה של {name}, עם ההסבר שתבחרו:</p>
      <div className="flex flex-wrap gap-2 mb-3">
        {REJECT_REASONS.map((r) => (
          <button key={r} onClick={() => setNote(r)} className={`rounded-full border px-3 py-1.5 text-sm ${note === r ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-200'}`}>{r}</button>
        ))}
      </div>
      <input className={`${inputCls} mb-4`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="או לכתוב במילים שלכם…" maxLength={100} />
      <div className="flex gap-2">
        <button className={`${btnPrimary} flex-1`} onClick={() => onSend(note)}>להחזיר{note ? ' עם ההסבר' : ''}</button>
        <button className={btnGhost} onClick={onClose}>ביטול</button>
      </div>
    </Sheet>
  )
}

function PraiseSheet({ c, name, cur, onClose, onSend }: { c: Completion; name: string; cur: string; onClose: () => void; onSend: (bonus: number, note: string) => void }) {
  const [bonus, setBonus] = useState(5)
  const [note, setNote] = useState(PRAISE[0])
  return (
    <Sheet open onClose={onClose} title={`⭐ ${name} עשה/תה עבודה מעולה`}>
      <p className="text-sm text-slate-600 mb-3">"{c.title}" – {c.points} {cur}. כמה בונוס להוסיף?</p>
      <div className="grid grid-cols-4 gap-2 mb-4">
        {[0, 5, 10, 20].map((b) => (
          <button key={b} onClick={() => setBonus(b)} className={`rounded-xl border py-2 font-semibold ${bonus === b ? 'bg-amber-400 border-amber-400' : 'bg-white border-slate-200'}`}>
            {b ? `+${b}` : 'בלי'}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 mb-3">
        {PRAISE.map((p) => (
          <button key={p} onClick={() => setNote(p)} className={`rounded-full border px-3 py-1.5 text-sm ${note === p ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-200'}`}>{p}</button>
        ))}
      </div>
      <input className={`${inputCls} mb-4`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="מילה טובה (לא חובה)" maxLength={100} />
      <button className={`${btnPrimary} w-full`} onClick={() => onSend(bonus, note)}>
        לאשר{bonus ? ` + ${bonus} ${cur} בונוס` : ''}
      </button>
    </Sheet>
  )
}

/** Who did what today – so the tab is useful even when there's nothing to approve. */
function TodaySummary() {
  const { state } = useStore()
  const kids = children(state)
  const row = (k: Member) => {
    const l = tasksFor(state, k)
    const routineDone = l.routine.filter((i) => i.done).length
    const choresDone = l.chores.filter((i) => i.done).length
    const hwOpen = l.homework.filter((i) => !i.done).length
    const started = routineDone + choresDone > 0
    return { k, l, routineDone, choresDone, hwOpen, started }
  }
  const rows = kids.map(row)
  return (
    <Section title="📊 היום בבית">
      <div className="grid gap-2">
        {rows.map(({ k, l, routineDone, choresDone, hwOpen, started }) => (
          <div key={k.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3">
            <Avatar member={k} size="sm" />
            <div className="flex-1 min-w-0">
              <div className="font-semibold">{k.name}{!started && (l.routine.length + l.chores.length > 0) && <span className="text-xs text-amber-700 font-normal"> · עוד לא התחיל/ה</span>}</div>
              <div className="text-xs text-slate-500 flex flex-wrap gap-x-3">
                <span>שגרה {routineDone}/{l.routine.length}</span>
                <span>תורנויות {choresDone}/{l.chores.length}</span>
                {hwOpen > 0 && <span>📚 {hwOpen} פתוחות</span>}
              </div>
            </div>
            {l.routine.length + l.chores.length > 0 && routineDone + choresDone === l.routine.length + l.chores.length && <span className="text-lg">🏆</span>}
          </div>
        ))}
      </div>
    </Section>
  )
}
