import { useMemo, useState } from 'react'
import { Avatar, Empty, Section, Sheet, btnGhost, btnPrimary, inputCls } from '../components/ui'
import { children, overdueHomework, tasksFor } from '../lib/game'
import { MENTOR_PARTNER_POINTS, MENTOR_POINTS, useStore } from '../store'
import type { Completion } from '../types'
import { photoUrl } from '../browser/photo'
import { clockNow } from '../lib/clock'

/** "לפני 5 דקות", "לפני שעתיים", "אתמול"… */
export function timeAgo(ms: number, now = clockNow()) {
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
export function Approvals({ onManageRewards }: { onManageRewards?: () => void } = {}) {
  const { state, dispatch } = useStore()
  const byId = (id: string) => state.members.find((m) => m.id === id)!
  const pending = state.completions.filter((c) => c.status === 'pending').sort((a, b) => a.createdAt - b.createdAt)
  const requests = state.purchases.filter((p) => p.status === 'requested')
  const moneyReqs = (state.moneyRequests ?? []).filter((r) => r.status === 'requested')
  const shopReqs = state.shopping.items.filter((i) => i.pending)
  const cur = state.settings.currencyName
  const [rejecting, setRejecting] = useState<Completion | null>(null)
  const [praising, setPraising] = useState<Completion | null>(null)
  const [viewing, setViewing] = useState<Completion | null>(null)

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
                {c.photo ? (
                  <button onClick={() => setViewing(c)} className="w-14 h-14 rounded-xl overflow-hidden shrink-0 bg-slate-100 ring-2 ring-indigo-200" aria-label="לראות את התמונה">
                    <img src={photoUrl(c.photo)} alt="" className="w-full h-full object-cover" />
                  </button>
                ) : <Avatar member={m} />}
                <div className="flex-1 min-w-0">
                  <div className="font-semibold leading-snug">{c.photo && '📸 '}{c.title}</div>
                  <div className="text-sm text-slate-500">
                    {m.name}{partner && ` ← עזר ל${partner.name}`} · +{c.points} {cur}{partner && ` (ל${partner.name} +${c.partnerPoints ?? c.points})`} · {timeAgo(c.createdAt)}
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

      {shopReqs.length > 0 && (
        <Section title="🛒 בקשות לקניות" aside={shopReqs.length}>
          <div className="grid gap-2">
            {shopReqs.map((i) => (
              <div key={i.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3">
                <Avatar member={byId(i.addedBy)} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold leading-snug">{i.name}{i.qty > 1 ? ` ×${i.qty}` : ''}</div>
                  <div className="text-sm text-slate-500">{byId(i.addedBy).name}{i.price !== undefined ? ` · ₪${(i.price * i.qty).toFixed(2).replace(/\.00$/, '')}` : ''} · {timeAgo(i.addedAt)}</div>
                </div>
                <button onClick={() => dispatch({ type: 'shopRemove', id: i.id })} className="w-10 h-10 rounded-full bg-slate-100 shrink-0" aria-label="לא הפעם">✕</button>
                <button onClick={() => dispatch({ type: 'shopApprove', id: i.id })} className="w-10 h-10 rounded-full bg-emerald-500 text-white shrink-0" aria-label="לרשימה">✓</button>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-400 mt-2 px-1">✓ נכנס לרשימת הקניות · ✕ לא הפעם</p>
        </Section>
      )}
      {moneyReqs.length > 0 && (
        <Section title="💸 בקשות כסף" aside={moneyReqs.length}>
          <div className="grid gap-2">
            {moneyReqs.map((r) => (
              <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3">
                <Avatar member={byId(r.memberId)} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold">₪{r.amount} – {r.reason}</div>
                  <div className="text-sm text-slate-500">{byId(r.memberId).name} · {timeAgo(r.at)}</div>
                </div>
                <button onClick={() => dispatch({ type: 'resolveMoneyRequest', id: r.id, pay: false, by: '' })} className="text-sm text-slate-500 px-2">לא עכשיו</button>
                <button onClick={() => dispatch({ type: 'resolveMoneyRequest', id: r.id, pay: true, by: '' })} className="rounded-full bg-emerald-500 text-white px-3 py-2 text-sm font-semibold">נתתי 👛</button>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-400 mt-2 px-1">"נתתי" = נתתם את הכסף בפועל (מזומן / ביט), והוא יוצא מהארנק של הילד.</p>
        </Section>
      )}
      <Section title="פרסים לחלוקה" aside={onManageRewards ? <button className="text-xs text-indigo-600" onClick={onManageRewards}>לנהל פרסים ←</button> : requests.length || undefined}>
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
      <History />

      {viewing?.photo && (
        <div className="fixed inset-0 z-40 bg-black/90 flex flex-col items-center justify-center p-4" onClick={() => setViewing(null)}>
          <img src={photoUrl(viewing.photo)} alt={viewing.title} className="max-w-full max-h-[75vh] rounded-2xl" />
          <div className="text-white mt-3 font-semibold">{byId(viewing.memberId).name} · {viewing.title}</div>
          <div className="flex gap-2 mt-4" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => { setRejecting(viewing); setViewing(null) }} className="rounded-full bg-white/15 text-white px-4 py-2.5">✕ להחזיר</button>
            <button onClick={() => { setPraising(viewing); setViewing(null) }} className="rounded-full bg-amber-400 px-4 py-2.5">⭐ בונוס</button>
            <button onClick={() => { approve(viewing); setViewing(null) }} className="rounded-full bg-emerald-500 text-white px-5 py-2.5 font-semibold">✓ לאשר</button>
          </div>
          <div className="text-white/50 text-xs mt-3">התמונה נמחקת אוטומטית אחרי שבועיים</div>
        </div>
      )}
      {rejecting && <RejectSheet c={rejecting} name={byId(rejecting.memberId).name} onClose={() => setRejecting(null)}
        onSend={(note) => { dispatch({ type: 'review', completionId: rejecting.id, approve: false, note }); setRejecting(null) }} />}
      {praising && <PraiseSheet c={praising} name={byId(praising.memberId).name} cur={cur} onClose={() => setPraising(null)}
        onSend={(bonus, note) => { approve(praising, bonus, note); setPraising(null) }} />}
    </>
  )
}

/** 🕓 What was approved / sent back in the last 7 days, and by which parent – plus recording a mentoring session. */
function History() {
  const { state, dispatch } = useStore()
  const [open, setOpen] = useState(false)
  const [kid, setKid] = useState<string>('all')
  const [mentoring, setMentoring] = useState(false)
  const [added, setAdded] = useState('')
  const byId = (id?: string) => state.members.find((m) => m.id === id)
  const since = clockNow() - 7 * 864e5
  const list = useMemo(() => state.completions
    .filter((c) => c.status !== 'pending' && (c.reviewedAt ?? 0) > since && (kid === 'all' || c.memberId === kid || c.partnerId === kid))
    .sort((a, b) => (b.reviewedAt ?? 0) - (a.reviewedAt ?? 0)), [state.completions, since, kid])
  const rejected = list.filter((c) => c.status === 'rejected').length
  const when = (ms: number) => { const d = new Date(ms); return `${['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'][d.getDay()]} ${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
  const kids = children(state)
  return (
    <Section title="🕓 מה אושר ומה הוחזר" aside={<button className="text-xs text-indigo-600" onClick={() => setOpen(!open)}>{open ? 'להסתיר' : `כל 7 הימים (${list.length}) ←`}</button>}>
      <button onClick={() => setMentoring(true)} className="w-full mb-2 rounded-2xl bg-violet-50 border border-violet-200 text-violet-800 font-semibold py-2.5 text-sm">🤝 לרשום שעת מנטור (מישהו עזר לאח/אחות)</button>
      {added && <p className="mb-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold px-3 py-2">✅ {added}</p>}
      {(
        <>
          {open && <div className="flex gap-1.5 mb-2 overflow-x-auto">
            {[{ id: 'all', name: 'כולם' }, ...kids].map((k) => (
              <button key={k.id} onClick={() => setKid(k.id)} className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${kid === k.id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>{k.name}</button>
            ))}
          </div>}
          {rejected > 0 && <p className="text-xs text-slate-500 mb-2 px-1">↩️ {rejected} הוחזרו. אם הוחזר בטעות – "לאשר בכל זאת".</p>}
          <div className="grid grid-cols-1 gap-1.5">
            {list.length === 0 && <Empty>אין כלום בשבוע האחרון</Empty>}
            {(open ? list : list.slice(0, 3)).map((c) => {
              const m = byId(c.memberId), partner = byId(c.partnerId), by = byId(c.reviewedBy)
              const ok = c.status === 'approved'
              return (
                <div key={c.id} className={`min-w-0 rounded-xl border p-2.5 text-sm ${ok ? 'bg-white border-slate-200' : 'bg-rose-50/60 border-rose-200'}`}>
                  <div className="flex items-start gap-2">
                    <span className="shrink-0">{ok ? '✅' : '↩️'}</span>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold leading-snug break-words">{c.title}</div>
                      <div className="text-xs text-slate-500">
                        {m?.name}{partner ? ` עזר/ה ל${partner.name}` : ''} · {ok ? (partner ? `${m?.name} +${c.points}, ${partner.name} +${c.partnerPoints ?? c.points}` : `+${c.points}`) : 'בלי מטבעות'} · {when(c.reviewedAt ?? c.createdAt)}{by ? ` · ${ok ? 'אישר/ה' : 'החזיר/ה'}: ${by.name}` : ''}
                      </div>
                      {c.note && <div className="text-xs text-slate-600 mt-0.5">💬 "{c.note}"</div>}
                    </div>
                    {!ok && <button onClick={() => dispatch({ type: 'review', completionId: c.id, approve: true })} className="shrink-0 rounded-full bg-emerald-500 text-white text-xs font-semibold px-2.5 py-1.5">לאשר בכל זאת</button>}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
      {mentoring && <MentorSheet onClose={() => setMentoring(false)} onSend={async (teenId, kidId, note) => {
        setMentoring(false)
        if (await dispatch({ type: 'mentorGrant', teenId, kidId, note })) {
          setAdded(`נרשם: ${byId(teenId)?.name} עזר/ה ל${byId(kidId)?.name} – ${byId(teenId)?.name} +${MENTOR_POINTS}, ${byId(kidId)?.name} +${MENTOR_PARTNER_POINTS}. מופיע כאן למטה.`)
          setKid('all')
        }
      }} />}
    </Section>
  )
}

function MentorSheet({ onClose, onSend }: { onClose: () => void; onSend: (teenId: string, kidId: string, note: string) => void }) {
  const { state } = useStore()
  const kids = children(state)
  const [helper, setHelper] = useState('')
  const [helped, setHelped] = useState('')
  const [note, setNote] = useState('')
  const pick = (value: string, set: (id: string) => void, other: string) => (
    <div className="flex gap-1.5 flex-wrap">
      {kids.map((k) => (
        <button key={k.id} disabled={k.id === other} onClick={() => set(k.id)}
          className={`rounded-full pl-3 pr-1 py-1 text-sm font-semibold flex items-center gap-1.5 border disabled:opacity-30 ${value === k.id ? 'bg-violet-600 text-white border-violet-600' : 'bg-white border-slate-200'}`}>
          <span>{k.emoji}</span>{k.name}
        </button>
      ))}
    </div>
  )
  return (
    <Sheet open onClose={onClose} title="🤝 לרשום שעת מנטור">
      <div className="grid gap-3">
        <div><div className="text-sm font-semibold mb-1.5">מי עזר/ה?</div>{pick(helper, setHelper, helped)}</div>
        <div><div className="text-sm font-semibold mb-1.5">למי?</div>{pick(helped, setHelped, helper)}</div>
        <div>
          <div className="text-sm font-semibold mb-1.5">במה?</div>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} placeholder="למשל: עזרה בשיעורי בית בחשבון" className={inputCls} />
        </div>
        <p className="text-xs text-slate-500">מי שעזר/ה מקבל/ת +{MENTOR_POINTS}, ומי שקיבל/ה עזרה +{MENTOR_PARTNER_POINTS} – מיד, בלי לחכות לאישור.</p>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={onClose} className={btnGhost}>ביטול</button>
          <button disabled={!helper || !helped} onClick={() => onSend(helper, helped, note)} className={`${btnPrimary} disabled:opacity-40`}>לרשום ✓</button>
        </div>
      </div>
    </Sheet>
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

/** Who did what today – tap a child to see the details and send a reminder. */
function TodaySummary() {
  const { state, dispatch } = useStore()
  const kids = children(state)
  const overdue = overdueHomework(state)
  const [open, setOpen] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)
  const bounties = state.tasks.filter((t) => t.active && !t.hidden && t.kind === 'bounty')

  return (
    <Section title="📊 היום בבית" aside="לוחצים על ילד לפירוט">
      <div className="grid gap-2">
        {kids.map((k) => {
          const l = tasksFor(state, k)
          const routineDone = l.routine.filter((i) => i.done).length
          const choresDone = l.chores.filter((i) => i.done).length
          const late = overdue.filter((o) => o.memberId === k.id)
          const hwOpen = l.homework.filter((i) => !i.done)
          const total = l.routine.length + l.chores.length
          const done = routineDone + choresDone
          const todo = [...l.routine, ...l.chores].filter((i) => !i.done).map((i) => i.task.title)
          const lateTitles = late.map((o) => o.task.title)
          const isOpen = open === k.id
          const myBounties = bounties.filter((t) => t.assignees.length === 0 || t.assignees.includes(k.id))
          const remind = () => {
            const parts = [
              todo.length ? `עוד לא עשית: ${todo.join(', ')}` : '',
              lateTitles.length ? `עבר התאריך: ${lateTitles.join(', ')}` : '',
            ].filter(Boolean)
            dispatch({ type: 'nudge', memberId: k.id, text: parts.join(' · '), by: '' })
            setSent(k.id)
            setTimeout(() => setSent(null), 2500)
          }
          const line = (title: string, state: 'done' | 'pending' | 'todo' | 'late', extra?: string) => (
            <div key={title + state} className={`flex items-center gap-2 text-sm ${state === 'late' ? 'text-rose-700' : ''}`}>
              <span className="w-5 text-center">{state === 'done' ? '✅' : state === 'pending' ? '⏳' : state === 'late' ? '⏰' : '⚪'}</span>
              <span className={state === 'done' ? 'text-slate-400 line-through' : ''}>{title}</span>
              {extra && <span className="text-xs text-slate-400">{extra}</span>}
            </div>
          )
          const itemState = (i: { done?: { status: string } }) => (!i.done ? 'todo' : i.done.status === 'pending' ? 'pending' : 'done')
          return (
            <div key={k.id} className={`bg-white rounded-2xl border ${late.length ? 'border-rose-300' : 'border-slate-200'}`}>
              <button onClick={() => setOpen(isOpen ? null : k.id)} className="w-full p-3 flex items-center gap-3 text-right">
                <Avatar member={k} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold">
                    {k.name}
                    {done === 0 && total > 0 && <span className="text-xs text-amber-700 font-normal"> · עוד לא התחיל/ה</span>}
                    {total > 0 && done === total && <span className="text-xs text-emerald-700 font-normal"> · סיים/ה הכול 🏆</span>}
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap gap-x-3">
                    <span>שגרה {routineDone}/{l.routine.length}</span>
                    <span>תורנויות {choresDone}/{l.chores.length}</span>
                    {hwOpen.length > 0 && <span>📚 {hwOpen.length} פתוחות</span>}
                    {late.length > 0 && <span className="text-rose-600 font-semibold">⏰ {late.length} עבר התאריך</span>}
                  </div>
                </div>
                <span className="text-slate-400">{isOpen ? '▲' : '▼'}</span>
              </button>
              {isOpen && (
                <div className="px-3 pb-3 grid gap-3 border-t border-slate-100 pt-3">
                  {l.routine.length > 0 && <div><div className="text-xs font-semibold text-slate-500 mb-1">שגרה</div>{l.routine.map((i) => line(i.task.title, itemState(i)))}</div>}
                  {l.chores.length > 0 && <div><div className="text-xs font-semibold text-slate-500 mb-1">תורנויות</div>{l.chores.map((i) => line(i.task.title, itemState(i), i.task.recurrence === 'weekly' ? 'השבוע' : undefined))}</div>}
                  {(hwOpen.length > 0 || late.length > 0) && (
                    <div><div className="text-xs font-semibold text-slate-500 mb-1">לימודים</div>
                      {late.map((o) => line(o.task.title, 'late', `עבר התאריך לפני ${o.days === 1 ? 'יום' : `${o.days} ימים`}`))}
                      {hwOpen.filter((i) => !late.some((o) => o.task.id === i.task.id)).map((i) => line(i.task.title, 'todo', i.task.dueDate ? `עד ${i.task.dueDate.slice(8, 10)}/${i.task.dueDate.slice(5, 7)}` : undefined))}
                    </div>
                  )}
                  {myBounties.length > 0 && (
                    <div><div className="text-xs font-semibold text-slate-500 mb-1">🎯 משימות פתוחות שאפשר לקחת</div>
                      {myBounties.map((t) => <div key={t.id} className="text-sm text-slate-600">· {t.title} (+{t.pointsFor?.[k.id] ?? t.points})</div>)}
                    </div>
                  )}
                  {total === 0 && hwOpen.length === 0 && late.length === 0 && <div className="text-sm text-slate-500">אין משימות היום</div>}
                  {(todo.length > 0 || late.length > 0) && (
                    <button onClick={remind} disabled={sent === k.id}
                      className="rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 font-semibold py-2 disabled:opacity-60">
                      {sent === k.id ? '✓ התזכורת נשלחה' : `🔔 לתזכר את ${k.name}`}
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </Section>
  )
}
