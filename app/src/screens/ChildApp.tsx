import { useEffect, useRef, useState, type ReactNode } from 'react'
import { TaskCard, type Skin } from '../components/TaskCard'
import { BadgesRow } from '../components/Badges'
import { SwapAsk, SwapInbox } from '../components/Swaps'
import { KidReminders } from '../components/Reminders'
import { Avatar, Bar, BottomNav, Empty, Field, Section, Sheet, Toast, btnGhost, btnPrimary, inputCls, pal } from '../components/ui'
import { children, coinsOf, dayKey, homeworkPoints, needsOk, taskPoints, levelInfo, levelTitle, pendingOf, rewardsFor, streakInfo, tasksFor, weekCompare, xpOf, type TodayItem } from '../lib/game'
import { MENTOR_PARTNER_POINTS, MENTOR_POINTS, useStore } from '../store'
import type { Member, Task } from '../types'
import { Announcements, Family, KudosInbox } from './Family'
import { Shopping } from './Shopping'
import { KidMoney } from './Wallet'
import { Schedule, TodayActivities } from './Schedule'
import { uploadPhoto } from '../browser/photo'
import { clockNow } from '../lib/clock'

type TabId = 'home' | 'study' | 'week' | 'shop' | 'groceries' | 'family'

export function ChildApp({ member, onSwitch }: { member: Member; onSwitch: () => void }) {
  const { state, dispatch } = useStore()
  const [tab, setTab] = useState<TabId>('home')
  const [toast, setToast] = useState<string | null>(null)
  const skin: Skin = member.role === 'kid' ? 'kid' : 'teen'
  const teen = skin === 'teen'
  const cur = state.settings.currencyName

  const flash = (t: string) => {
    setToast(t)
    setTimeout(() => setToast(null), 1800)
  }

  const xp = xpOf(state, member.id)
  const lvl = levelInfo(xp)
  const coins = coinsOf(state, member.id)
  const { streak, shieldFree } = streakInfo(state, member.id)
  const pending = pendingOf(state, member.id)
  const lists = tasksFor(state, member)

  // 📸 chores: "done" asks for a photo (camera or gallery); the task is sent for approval with it.
  // The task waiting for its photo is also kept in sessionStorage: some phones reload the app while the camera is open.
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const [photoFor, setPhotoFor] = useState<TodayItem | null>(null)
  const [sending, setSending] = useState(false)
  const PENDING = 'photo-pending'
  // On a phone where the camera already closed the app (low memory), the gallery comes first.
  const [cameraFailed, setCameraFailed] = useState(() => { try { return localStorage.getItem('photo-camera-failed') === '1' } catch { return false } })
  useEffect(() => {
    // Back from the camera into a reloaded app: the photo was lost – say so instead of silence.
    const id = sessionStorage.getItem(PENDING)
    if (!id) return
    sessionStorage.removeItem(PENDING)
    try { localStorage.setItem('photo-camera-failed', '1') } catch { /* ignore */ }
    setCameraFailed(true)
    const t = state.tasks.find((x) => x.id === id)
    if (t) { setPhotoFor(null); setToast(`📸 התמונה של "${t.title}" לא נשלחה. לחצו שוב על המשימה – אפשר גם לבחור תמונה מהגלריה`); setTimeout(() => setToast(null), 6000) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const pickPhoto = (from: 'camera' | 'gallery') => {
    if (!photoFor) return
    try { sessionStorage.setItem(PENDING, photoFor.task.id) } catch { /* ignore */ }
    ;(from === 'camera' ? camera : gallery).current?.click()
  }
  const onPhoto = async (file: File | undefined, input: HTMLInputElement) => {
    const item = photoFor
    input.value = ''
    try { sessionStorage.removeItem(PENDING) } catch { /* ignore */ }
    if (!file || !item) return
    setSending(true)
    try {
      const photo = await uploadPhoto(file)
      const ok = await dispatch({ type: 'complete', taskId: item.task.id, memberId: member.id, photo })
      if (ok) flash('📸 נשלח לאישור ⏳')
      setPhotoFor(null)
    } catch (e) {
      // keep the sheet open so they can try again right away
      setToast(e instanceof Error ? e.message : 'לא הצלחנו לשלוח את התמונה'); setTimeout(() => setToast(null), 4500)
    } finally {
      setSending(false)
    }
  }

  const doTask = (item: TodayItem) => {
    if (item.task.needsPhoto && item.task.needsApproval) {
      setPhotoFor(item)
      return
    }
    const pts = item.task.kind === 'homework' ? homeworkPoints(item.task) : taskPoints(item.task, member.id)
    const after = levelInfo(xp + pts).level
    void dispatch({ type: 'complete', taskId: item.task.id, memberId: member.id }).then((ok) => {
      if (!ok) return
      if (needsOk(item.task, member.id)) flash('נשלח לאישור ⏳')
      else flash(after > lvl.level ? `🎉 עלית לרמה ${after}!` : `+${pts} ${cur} 💪`)
    })
  }
  const [fixing, setFixing] = useState<Task | null>(null)
  const [swapping, setSwapping] = useState<Task | null>(null)
  const card = (item: TodayItem) => (
    <TaskCard key={item.task.id} item={item} skin={skin} currency={cur} memberId={member.id} onDo={() => doTask(item)}
      onUndo={() => item.done && dispatch({ type: 'undo', completionId: item.done.id })}
      onEdit={item.task.kind === 'homework' && item.task.createdBy === member.id ? () => setFixing(item.task) : undefined}
      onSwap={item.task.kind === 'rotation' && item.task.assignees.length > 1 ? () => setSwapping(item.task) : undefined} />
  )

  const homeworkOpen = lists.homework.filter((i) => !i.done).length

  return (
    <div className={`min-h-screen pb-24 ${teen ? 'bg-slate-100' : 'bg-amber-50/40'}`}>
      <Toast text={sending ? '📸 שולח את התמונה…' : toast} />
      {swapping && <SwapAsk member={member} task={swapping} onClose={() => setSwapping(null)} onSent={() => flash('🔄 הבקשה נשלחה')} />}
      {fixing && <FixHomework key={fixing.id} task={fixing} member={member} done={!!lists.homework.find((i) => i.task.id === fixing.id)?.done} onClose={() => setFixing(null)} />}
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void onPhoto(e.target.files?.[0], e.target)} />
      <input ref={gallery} type="file" accept="image/*" className="hidden" onChange={(e) => void onPhoto(e.target.files?.[0], e.target)} />
      <Sheet open={!!photoFor} onClose={() => !sending && setPhotoFor(null)} title={`📸 ${photoFor?.task.title ?? ''}`}>
        <p className="text-sm text-slate-600 mb-3">מצרפים תמונה של מה שעשית, והיא נשלחת להורים לאישור.</p>
        {cameraFailed && <p className="text-xs text-amber-800 bg-amber-50 rounded-xl px-3 py-2 mb-3">בטלפון הזה המצלמה סוגרת את האפליקציה (מחסור בזיכרון). צלמו קודם במצלמה הרגילה, ואז חזרו לכאן ובחרו את התמונה מהגלריה 👇</p>}
        <div className={`flex gap-2 ${cameraFailed ? 'flex-col-reverse' : 'flex-col'}`}>
          <button disabled={sending} onClick={() => pickPhoto('camera')} className={cameraFailed ? btnGhost : btnPrimary}>{sending ? '📸 שולח…' : '📷 לצלם עכשיו'}</button>
          <button disabled={sending} onClick={() => pickPhoto('gallery')} className={cameraFailed ? btnPrimary : btnGhost}>{sending && cameraFailed ? '📸 שולח…' : '🖼️ לבחור תמונה מהגלריה'}</button>
        </div>
        {!cameraFailed && <p className="text-[11px] text-slate-400 mt-3">אם המצלמה לא חוזרת לאפליקציה: מצלמים במצלמה הרגילה, ואז בוחרים את התמונה מהגלריה.</p>}
      </Sheet>
      {/* Header */}
      <header className={`text-white px-4 pt-6 pb-5 ${teen ? 'bg-slate-900' : `bg-gradient-to-br ${pal(member).grad} rounded-b-[2rem] shadow-md`}`}>
        <div className="max-w-xl mx-auto">
          <div className="flex items-center gap-3 mb-4">
            <Avatar member={member} size={teen ? 'md' : 'lg'} />
            <div className="flex-1">
              <div className={`${teen ? 'text-xl' : 'text-2xl'} font-extrabold`}>היי {member.name}!</div>
              <div className="text-sm opacity-80">רמה {lvl.level} · {levelTitle(member, lvl.level)}</div>
            </div>
            <button onClick={onSwitch} className="text-xs bg-white/15 rounded-full px-3 py-1.5">החלפה</button>
          </div>
          <Bar value={lvl.progress} className={teen ? pal(member).bar : 'bg-white'} track="bg-white/20" h={teen ? 'h-2' : 'h-3.5'} />
          <div className="flex justify-between text-xs opacity-80 mt-1.5">
            <span>{lvl.into}/{lvl.span} XP לרמה הבאה</span>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-4">
            <Stat label={cur} value={`🪙 ${coins}`} />
            <Stat label={shieldFree ? 'רצף · 🛡️ מגן מוכן' : 'רצף ימים'} value={`🔥 ${streak}`} />
            <Stat label="ממתין לאישור" value={`⏳ ${pending}`} />
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 pt-5">
        {tab === 'home' && (
          <>
            <KidReminders member={member} />
            <Announcements member={member} />
            <SwapInbox member={member} />
            <KudosInbox member={member} />
            <Reminders member={member} />
            <TodayActivities member={member} onOpen={() => setTab('week')} />
            <ParentNotes member={member} currency={cur} />
            {teen && <WeekBanner member={member} />}
            <Section title="השגרה שלי" aside={`${lists.routine.filter((i) => i.done).length}/${lists.routine.length}`}>
              <div className="grid grid-cols-1 gap-2">{lists.routine.length ? lists.routine.map(card) : <Empty>אין משימות שגרה</Empty>}</div>
            </Section>
            <Section title="התורנויות שלי">
              <div className="grid grid-cols-1 gap-2">{lists.chores.length ? lists.chores.map(card) : <Empty>אין תורנויות כרגע 🎉</Empty>}</div>
            </Section>
            {lists.bounties.length > 0 && (
              <Section title="🎯 משימות פתוחות" aside="הראשון שלוקח – זוכה">
                <div className="grid grid-cols-1 gap-2">{lists.bounties.map(card)}</div>
              </Section>
            )}
            {teen && <MentorBox member={member} onSent={() => flash('נשלח לאישור ⏳')} />}
            <BadgesRow member={member} />
            <p className="text-[11px] text-slate-400 px-1 -mt-2 mb-4">🛡️ מגן רצף: יום אחד בשבוע אפשר לפספס בלי שה-🔥 יישבר.</p>
          </>
        )}
        {tab === 'study' && <Study member={member} skin={skin} card={card} />}
        {tab === 'week' && <Schedule member={member} parent={false} />}
        {tab === 'shop' && <MoneyTab member={member} coins={coins} onBuy={(t) => flash(t)} />}
        {tab === 'groceries' && <Shopping member={member} isParent={false} />}
        {tab === 'family' && <Family member={member} parent={false} />}
      </main>

      <BottomNav dark={teen} active={tab} onChange={setTab} tabs={[
        { id: 'home', label: 'משימות', icon: '✅' },
        { id: 'study', label: 'לימודים', icon: '📚', badge: homeworkOpen },
        { id: 'week', label: 'השבוע', icon: '📅' },
        { id: 'shop', label: 'ארנק', icon: '💰' },
        { id: 'groceries', label: 'קניות', icon: '🛒' },
        { id: 'family', label: 'משפחה', icon: '🏠' },
      ]} />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white/15 rounded-2xl py-2 text-center">
      <div className="font-bold">{value}</div>
      <div className="text-[11px] opacity-80">{label}</div>
    </div>
  )
}

function WeekBanner({ member }: { member: Member }) {
  const { state } = useStore()
  const { thisWeek, lastWeek } = weekCompare(state, member.id)
  const msg = !lastWeek
    ? `${thisWeek} נקודות השבוע`
    : thisWeek >= lastWeek
      ? `השבוע כבר ${thisWeek} – ${Math.round(((thisWeek - lastWeek) / lastWeek) * 100)}% יותר משבוע שעבר 🔥`
      : `השבוע ${thisWeek}, שבוע שעבר ${lastWeek} – עוד ${lastWeek - thisWeek} לשבור שיא`
  return <div className="mb-5 rounded-2xl bg-white border border-slate-200 p-3 text-sm text-slate-700">📈 {msg}</div>
}

function MentorBox({ member, onSent }: { member: Member; onSent: () => void }) {
  const { state, dispatch } = useStore()
  const [open, setOpen] = useState(false)
  const [kid, setKid] = useState('')
  const [note, setNote] = useState('')
  const sibs = children(state).filter((m) => m.id !== member.id)
  return (
    <>
      <button onClick={() => setOpen(true)} className="w-full mb-6 rounded-2xl p-4 bg-gradient-to-l from-indigo-600 to-violet-600 text-white text-right flex items-center gap-3">
        <span className="text-3xl">🤝</span>
        <span className="flex-1">
          <span className="block font-bold">שעת מנטור</span>
          <span className="block text-sm opacity-85">עזרת לאח או אחות? את/ה +{MENTOR_POINTS}, והם +{MENTOR_PARTNER_POINTS}</span>
        </span>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="🤝 שעת מנטור">
        <Field group label="למי עזרת?">
          <div className="flex gap-2 flex-wrap">
            {sibs.map((s) => (
              <button key={s.id} onClick={() => setKid(s.id)}
                className={`flex items-center gap-2 rounded-full pl-4 pr-1 py-1 border ${kid === s.id ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'}`}>
                <Avatar member={s} size="sm" /> {s.name}
              </button>
            ))}
          </div>
        </Field>
        <Field label="במה? (לא חובה)">
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="למשל: שברים במתמטיקה" />
        </Field>
        <button className={`${btnPrimary} w-full`} disabled={!kid} onClick={() => {
          dispatch({ type: 'mentor', teenId: member.id, kidId: kid, note: note.trim() })
          setOpen(false); setKid(''); setNote(''); onSent()
        }}>שליחה לאישור</button>
      </Sheet>
    </>
  )
}

function Study({ member, skin, card }: { member: Member; skin: Skin; card: (i: TodayItem) => ReactNode }) {
  const { state, dispatch } = useStore()
  const [mode, setMode] = useState<'hw' | 'test' | null>(null)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(dayKey())
  const items = tasksFor(state, member).homework
  const close = () => { setMode(null); setTitle(''); setDate(dayKey()) }

  const submit = () => {
    if (!title.trim()) return
    if (mode === 'test') dispatch({ type: 'addTest', memberId: member.id, subject: title.trim(), date })
    else dispatch({ type: 'addTask', task: {
      title: title.trim(), icon: '📝', points: 15, kind: 'homework', recurrence: 'once',
      assignees: [member.id], needsApproval: true, dueDate: date, createdBy: member.id,
    } })
    close()
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2 mb-5">
        <button onClick={() => setMode('hw')} className="rounded-2xl bg-white border border-slate-200 p-3 font-semibold">📝 שיעורי בית</button>
        <button onClick={() => setMode('test')} className="rounded-2xl bg-white border border-slate-200 p-3 font-semibold">🧪 מבחן קרוב</button>
      </div>
      <Section title="מה מחכה לי" aside="מקבלים נקודות על התמדה, לא על ציונים">
        <div className="grid grid-cols-1 gap-2">{items.length ? items.map(card) : <Empty>אין כרגע. מה יש לך השבוע? {skin === 'kid' ? '✏️' : ''}</Empty>}</div>
      </Section>
      <p className="text-xs text-slate-400 px-1">✅ מה שמוסיפים כאן בעצמך – המטבעות נכנסים אחרי שאבא או אמא מאשרים. 💡 מבחן נחלק אוטומטית לעד 3 מפגשי הכנה בימים שלפניו. שיעורי בית שהוגשו בזמן שווים את מלוא הנקודות.</p>

      <Sheet open={mode !== null} onClose={close} title={mode === 'test' ? '🧪 מבחן חדש' : '📝 שיעורי בית'}>
        <Field label={mode === 'test' ? 'מקצוע' : 'מה צריך לעשות?'}>
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus
            placeholder={mode === 'test' ? 'למשל: היסטוריה' : 'למשל: תרגילים 1–10 בעמוד 42'} />
        </Field>
        <Field label={mode === 'test' ? 'תאריך המבחן' : 'עד מתי?'}>
          <input type="date" className={inputCls} value={date} min={dayKey()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div className="flex gap-2">
          <button className={`${btnPrimary} flex-1`} disabled={!title.trim()} onClick={submit}>הוספה</button>
          <button className={btnGhost} onClick={close}>ביטול</button>
        </div>
      </Sheet>
    </>
  )
}

/** Rewards (spend coins) and real money (wallet + savings) live together: one place for "what my effort buys". */
function MoneyTab({ member, coins, onBuy }: { member: Member; coins: number; onBuy: (msg: string) => void }) {
  const [view, setView] = useState<'rewards' | 'money'>('money')
  return (
    <>
      <div className="grid grid-cols-2 gap-1 p-1 mb-5 bg-slate-200/70 rounded-2xl">
        {([['money', '₪ כסף וחיסכון'], ['rewards', '🎁 פרסים']] as const).map(([id, label]) => (
          <button key={id} onClick={() => setView(id)}
            className={`rounded-xl py-2 font-semibold text-sm ${view === id ? 'bg-white shadow-sm' : 'text-slate-500'}`}>{label}</button>
        ))}
      </div>
      {view === 'money' ? <KidMoney member={member} /> : <Shop member={member} coins={coins} onBuy={onBuy} />}
    </>
  )
}

function Shop({ member, coins, onBuy }: { member: Member; coins: number; onBuy: (msg: string) => void }) {
  const { state, dispatch } = useStore()
  const cur = state.settings.currencyName
  const mine = state.purchases.filter((p) => p.memberId === member.id).slice().reverse()
  return (
    <>
      <Section title="חנות הפרסים" aside={`יש לך 🪙 ${coins}`}>
        <div className="grid grid-cols-2 gap-3">
          {rewardsFor(state, member).map((r) => {
            const can = coins >= r.cost
            return (
              <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-col">
                <div className="text-4xl mb-2">{r.icon}</div>
                <div className="font-semibold leading-tight flex-1">{r.title}</div>
                <Bar value={coins / r.cost} className="bg-amber-400" h="h-1.5" />
                <button disabled={!can} onClick={() => { dispatch({ type: 'buy', rewardId: r.id, memberId: member.id }); onBuy('🎁 הבקשה נשלחה להורים') }}
                  className={`mt-2 rounded-xl py-2 text-sm font-semibold ${can ? 'bg-amber-400 text-amber-950' : 'bg-slate-100 text-slate-400'}`}>
                  {can ? `לקנות · ${r.cost}` : `חסרים ${r.cost - coins}`}
                </button>
              </div>
            )
          })}
        </div>
      </Section>
      {mine.length > 0 && (
        <Section title="הפרסים שלי">
          <div className="grid grid-cols-1 gap-2">
            {mine.map((p) => (
              <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex justify-between text-sm">
                <span>{p.title}</span>
                <span className={p.status === 'granted' ? 'text-emerald-600' : 'text-amber-600'}>
                  {p.status === 'granted' ? 'התקבל ✓' : `ממתין · ${p.cost} ${cur}`}
                </span>
              </div>
            ))}
          </div>
        </Section>
      )}
    </>
  )
}

/** 🔔 Reminders a parent sent – stay until the child taps "got it". */
function Reminders({ member }: { member: Member }) {
  const { state, dispatch } = useStore()
  const list = (state.nudges ?? []).filter((n) => n.memberId === member.id && !n.seenAt).slice(-3)
  if (!list.length) return null
  return (
    <div className="grid gap-2 mb-5">
      {list.map((n) => (
        <div key={n.id} className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3 text-sm text-indigo-950 flex items-start gap-2">
          <span className="text-xl">🔔</span>
          <div className="flex-1"><b>תזכורת מ{state.members.find((m) => m.id === n.by)?.name ?? 'ההורים'}:</b> {n.text}</div>
          <button onClick={() => dispatch({ type: 'nudgeSeen', id: n.id })} className="shrink-0 rounded-xl bg-indigo-600 text-white text-xs font-semibold px-3 py-1.5">הבנתי 👍</button>
        </div>
      ))}
    </div>
  )
}

/** What the parents said about tasks in the last two days: sent back (and why), or approved with a bonus. */
function ParentNotes({ member, currency }: { member: Member; currency: string }) {
  const { state } = useStore()
  const since = clockNow() - 2 * 864e5
  const notes = state.completions
    .filter((c) => c.memberId === member.id && (c.reviewedAt ?? 0) > since && (c.status === 'rejected' || c.bonus || c.note))
    .sort((a, b) => (b.reviewedAt ?? 0) - (a.reviewedAt ?? 0))
    .slice(0, 4)
  if (!notes.length) return null
  return (
    <div className="grid gap-2 mb-5">
      {notes.map((c) => c.status === 'rejected' ? (
        <div key={c.id} className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-950">
          ↩️ <b>{c.title}</b> חזר אליך{c.note ? <>: "{c.note}"</> : ' – צריך לעשות שוב'}
        </div>
      ) : (
        <div key={c.id} className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-950">
          ⭐ <b>{c.title}</b>{c.bonus ? <> – קיבלת בונוס <b>+{c.bonus} {currency}</b></> : ''}{c.note ? <>: "{c.note}"</> : ''}
        </div>
      ))}
    </div>
  )
}

/** ✏️ A child fixes homework they added: what to do, until when – or deletes it. */
function FixHomework({ task, member, done, onClose }: { task: Task; member: Member; done: boolean; onClose: () => void }) {
  const { dispatch } = useStore()
  const prep = /^הכנה למבחן ב(.+) \(\d+\/\d+\)$/
  const subject = task.title.match(prep)?.[1]
  const [title, setTitle] = useState(task.title)
  const [date, setDate] = useState(task.dueDate ?? dayKey())
  const [askDelete, setAskDelete] = useState(false)
  const save = () => { dispatch({ type: 'editHomework', taskId: task.id, memberId: member.id, title, dueDate: date }); onClose() }
  const remove = (what: 'one' | 'test') => { dispatch({ type: 'editHomework', taskId: task.id, memberId: member.id, remove: what }); onClose() }
  return (
    <Sheet open onClose={onClose} title="✏️ לתקן">
      <Field label={subject ? 'מה עושים במפגש הזה?' : 'מה צריך לעשות?'}>
        <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label="עד מתי?">
        <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <button className={`${btnPrimary} w-full mb-3`} disabled={!title.trim()} onClick={save}>שמירה</button>
      {done ? (
        <p className="text-xs text-slate-400 text-center">כבר סימנת שסיימת – אפשר לתקן את הכתוב, אבל לא למחוק.</p>
      ) : !askDelete ? (
        <button className="w-full text-sm text-rose-600 py-2" onClick={() => setAskDelete(true)}>🗑️ למחוק</button>
      ) : (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 grid gap-2">
          <div className="text-sm text-rose-900 font-semibold">למחוק?</div>
          <button className="rounded-xl bg-rose-600 text-white font-semibold py-2" onClick={() => remove('one')}>{subject ? 'רק את המפגש הזה' : 'כן, למחוק'}</button>
          {subject && <button className="rounded-xl bg-white border border-rose-300 text-rose-700 font-semibold py-2" onClick={() => remove('test')}>את כל ההכנות למבחן ב{subject}</button>}
          <button className="text-sm text-slate-500 py-1" onClick={() => setAskDelete(false)}>ביטול</button>
        </div>
      )}
    </Sheet>
  )
}
