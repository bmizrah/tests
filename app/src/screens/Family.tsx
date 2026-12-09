import { useEffect, useState } from 'react'
import { earnedBadges } from '../lib/badges'
import { PushSettings } from '../components/PushSettings'
import { GamesEntry } from '../games/GamesHub'
import { Avatar, Bar, Empty, Field, Section, Sheet, btnGhost, btnPrimary, inputCls, pal, palette } from '../components/ui'
import { IconPicker } from '../components/IconPicker'
import { children, coinsOf, goalProgress, levelInfo, levelTitle, streakOf, weekCompare, xpOf } from '../lib/game'
import { activeAnnouncements, daysLeftLabel, upcomingDates, weekTogether } from '../lib/family'
import { shortDate } from '../lib/schedule'
import { useStore } from '../store'
import type { Member } from '../types'
import { clockNow, clockDate } from '../lib/clock'

/**
 * Shared family view. Deliberately no ranking between siblings:
 * everyone feeds one family goal, and each child is compared only to their own last week.
 * Also: 📣 announcements, ❤️ "well done" between family members, 🎂 dates, the week together, 🏆 goals reached.
 */
export function Family({ member, parent }: { member: Member; parent: boolean }) {
  const { state, dispatch } = useStore()
  const goal = state.settings.goal
  const progress = goalProgress(state)
  const left = Math.max(0, goal.target - progress)
  const reached = progress >= goal.target
  const [kudosOpen, setKudosOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [membersOpen, setMembersOpen] = useState(false)
  const [announceOpen, setAnnounceOpen] = useState(false)
  const week = weekTogether(state)
  const dates = upcomingDates(state, 60)
  const byId = (id: string) => state.members.find((m) => m.id === id)
  const feed = (state.kudos ?? []).filter((k) => k.at > clockNow() - 7 * 864e5).slice(-8).reverse()
  const weekend = [5, 6].includes(clockDate().getDay())

  return (
    <div>
      {!parent && <PushSettings member={member} />}
      <Announcements member={member} parent={parent} onAdd={() => setAnnounceOpen(true)} all />
      <GamesEntry member={member} />

      {/* 🎯 the family goal */}
      <div className="rounded-3xl p-5 mb-6 text-white bg-gradient-to-br from-cyan-500 to-blue-700 shadow-lg relative overflow-hidden">
        {reached && <Confetti />}
        <div className="text-sm opacity-90 mb-1">🎯 המטרה המשפחתית</div>
        <div className="flex items-center gap-3 mb-4">
          <span className="text-5xl">{goal.icon}</span>
          <div className="text-2xl font-extrabold">{goal.title}</div>
        </div>
        <Bar value={progress / goal.target} className="bg-white" track="bg-white/25" h="h-4" />
        <div className="flex justify-between text-sm mt-2 opacity-95">
          <span>{Math.min(progress, goal.target)} / {goal.target}</span>
          <span>{left ? `עוד ${left} וזה שלנו!` : 'הגענו! 🎉'}</span>
        </div>
        {reached && (
          parent
            ? <button onClick={() => { if (confirm(`לסמן ש"${goal.title}" מומש, ולהתחיל לצבור למטרה הבאה?`)) dispatch({ type: 'goalReached' }) }}
                className="mt-3 w-full rounded-2xl bg-white text-blue-700 font-bold py-2.5">🎉 מימשנו! – למטרה הבאה</button>
            : <div className="mt-3 rounded-2xl bg-white/20 p-2.5 text-center font-semibold">🎉 עשינו את זה ביחד! עכשיו מחכים להורים</div>
        )}
      </div>

      {/* 📅 the week together */}
      <Section title={weekend ? '📅 סיכום השבוע שלנו' : '📅 השבוע שלנו עד עכשיו'}>
        <div className={`rounded-2xl p-3 border ${weekend ? 'bg-amber-50 border-amber-200' : 'bg-white border-slate-200'}`}>
          <div className="grid grid-cols-3 gap-2 text-center mb-2">
            <Stat n={week.done} label="משימות שעשינו" />
            <Stat n={week.coins} label="נקודות ביחד" />
            <Stat n={week.kudos} label="❤️ כל הכבוד" />
          </div>
          <div className="text-sm text-slate-600 grid gap-0.5">
            <div>🎯 {week.goalLeft ? `עוד ${week.goalLeft} נקודות למטרה` : 'הגענו למטרה!'}</div>
            {week.activities > 0 && <div>📅 בשבוע הבא: {week.activities} חוגים ואירועים</div>}
            {week.dates.map((d) => <div key={d.id}>{d.icon} {d.title} – {shortDate(d.date)}</div>)}
          </div>
        </div>
      </Section>

      {/* ❤️ well done */}
      <Section title="❤️ כל הכבוד" aside={<button onClick={() => setKudosOpen(true)} className="text-sm text-rose-600 font-semibold">+ לשלוח</button>}>
        {feed.length === 0 ? (
          <button onClick={() => setKudosOpen(true)} className="w-full bg-white rounded-2xl border border-dashed border-rose-200 p-4 text-sm text-slate-600">
            מישהו עזר לך? הפתיע? היה מקסים? לוחצים כאן ושולחים לו "כל הכבוד" ❤️
          </button>
        ) : (
          <div className="grid gap-2">
            {feed.map((k) => {
              const from = byId(k.from)
              const to = byId(k.to)
              if (!from || !to) return null
              return (
                <div key={k.id} className="bg-white rounded-2xl border border-rose-100 p-3 flex gap-3 items-start">
                  <Avatar member={from} size="sm" />
                  <div className="flex-1 min-w-0 text-sm">
                    <div><b>{from.name}</b> ← <b>{to.name}</b></div>
                    <div className="text-slate-700">{k.text}</div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Section>

      {/* 🎂 dates */}
      {(dates.length > 0 || parent) && (
        <Section title="🎂 בקרוב" aside={parent ? <button onClick={() => setMembersOpen(true)} className="text-sm text-indigo-600">עריכה</button> : undefined}>
          {dates.length === 0 ? (
            <Empty>עוד אין תאריכים. ב"עריכה" מוסיפים ימי הולדת ותאריכים חשובים</Empty>
          ) : (
            <div className="grid gap-2">
              {dates.slice(0, 6).map((d) => (
                <div key={d.id} className={`rounded-2xl border p-3 flex items-center gap-3 ${d.daysLeft <= 7 ? 'bg-amber-50 border-amber-200' : 'bg-white border-slate-200'}`}>
                  <span className="text-2xl">{d.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold">{d.title}{d.age ? ` (${d.age})` : ''}</div>
                    <div className="text-xs text-slate-500">{shortDate(d.date)}</div>
                  </div>
                  <span className={`text-sm font-bold ${d.daysLeft <= 7 ? 'text-amber-700' : 'text-slate-500'}`}>{daysLeftLabel(d.daysLeft)}</span>
                </div>
              ))}
            </div>
          )}
        </Section>
      )}

      <Section title="השבוע של כל אחד" aside="מול שבוע שעבר">
        <div className="grid gap-3">
          {children(state).map((m) => {
            const { level } = levelInfo(xpOf(state, m.id))
            const { thisWeek, lastWeek } = weekCompare(state, m.id)
            const streak = streakOf(state, m.id)
            const diff = lastWeek ? Math.round(((thisWeek - lastWeek) / lastWeek) * 100) : null
            return (
              <div key={m.id} className="bg-white rounded-2xl p-3 border border-slate-200 flex items-center gap-3">
                <Avatar member={m} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold">{m.name} <span className={`text-xs ${pal(m).text}`}>רמה {level} · {levelTitle(m, level)}</span></div>
                  <div className="text-sm text-slate-500">
                    {thisWeek} השבוע
                    {diff !== null && <span className={diff >= 0 ? 'text-emerald-600' : 'text-slate-400'}> · {diff >= 0 ? '▲' : '▼'} {Math.abs(diff)}%</span>}
                    {streak > 1 && <span> · 🔥 {streak}</span>}
                    {earnedBadges(state, m.id).length > 0 && <span> · 🏅 {earnedBadges(state, m.id).length}</span>}
                  </div>
                </div>
                <div className="text-sm text-slate-500 text-left">🪙 {coinsOf(state, m.id)}</div>
              </div>
            )
          })}
        </div>
      </Section>

      {(state.goalsDone ?? []).length > 0 && (
        <Section title="🏆 מטרות שהשגנו ביחד" aside={(state.goalsDone ?? []).length}>
          <div className="grid gap-2">
            {[...(state.goalsDone ?? [])].reverse().map((g, i) => (
              <div key={i} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3">
                <span className="text-2xl">{g.icon}</span>
                <span className="flex-1 font-semibold">{g.title}</span>
                <span className="text-xs text-slate-500">{new Date(g.reachedAt).toLocaleDateString('he-IL')}</span>
              </div>
            ))}
          </div>
        </Section>
      )}

      <div className="grid gap-2 mb-6">
        {!parent && <button className={btnGhost} onClick={() => setProfileOpen(true)}>🙋 הפרופיל שלי – אווטאר וצבע</button>}
        {parent && <button className={btnGhost} onClick={() => setMembersOpen(true)}>👨‍👩‍👧‍👦 בני המשפחה, ימי הולדת ותאריכים</button>}
      </div>

      {kudosOpen && <KudosSheet me={member} onClose={() => setKudosOpen(false)} />}
      {profileOpen && <ProfileSheet member={member} onClose={() => setProfileOpen(false)} />}
      {membersOpen && <MembersSheet onClose={() => setMembersOpen(false)} />}
      {announceOpen && <AnnounceSheet me={member} onClose={() => setAnnounceOpen(false)} />}
    </div>
  )
}

const Stat = ({ n, label }: { n: number; label: string }) => (
  <div className="rounded-xl bg-white/70 py-2"><div className="text-xl font-extrabold">{n}</div><div className="text-[11px] text-slate-500">{label}</div></div>
)

/** Falling emoji, for a reached goal. */
function Confetti() {
  const bits = ['🎉', '⭐', '🎊', '✨', '🏆', '💛']
  const [pieces] = useState(() => Array.from({ length: 22 }, (_, i) => ({
    i, left: Math.random() * 100, delay: Math.random() * 2, dur: 2.5 + Math.random() * 2, bit: bits[i % bits.length],
  })))
  return (
    <>
      {pieces.map((p) => (
        <span key={p.i} className="confetti text-xl" style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }}>{p.bit}</span>
      ))}
    </>
  )
}

// ---------- 📣 announcements ----------

/** At the top of every home screen (and the family tab): the parents' messages to everyone. */
/**
 * 📣 Parents' announcements. On a home screen: only the ones I haven't marked "✓ ראיתי" yet.
 * In the family tab (`all`): every active one. Parents see who saw it and who didn't yet.
 */
export function Announcements({ member, parent, onAdd, all }: { member: Member; parent?: boolean; onAdd?: () => void; all?: boolean }) {
  const { state, dispatch } = useStore()
  const byId = (id: string) => state.members.find((m) => m.id === id)
  const list = activeAnnouncements(state).filter((a) => all || a.by === member.id || !(a.seenBy ?? []).includes(member.id))
  if (!list.length && !(parent && onAdd)) return null
  return (
    <div className="grid gap-2 mb-5">
      {all && list.length > 0 && <div className="text-sm font-bold text-slate-700 px-1">📣 הודעות פעילות</div>}
      {list.map((a) => {
        const seen = a.seenBy ?? []
        const audience = state.members.filter((m) => m.id !== a.by)
        const saw = audience.filter((m) => seen.includes(m.id))
        const notYet = audience.filter((m) => !seen.includes(m.id))
        const mine = a.by === member.id
        const iSaw = seen.includes(member.id)
        return (
          <div key={a.id} className={`rounded-2xl p-3 shadow-sm ${all && (iSaw || mine) ? 'bg-indigo-50 text-indigo-950 border border-indigo-100' : 'bg-indigo-600 text-white'}`}>
            <div className="flex gap-3 items-start">
              <span className="text-2xl">{a.icon}</span>
              <div className="flex-1 min-w-0">
                <div className="font-semibold leading-snug">{a.text}</div>
                <div className="text-xs opacity-75 mt-0.5">{byId(a.by)?.name ?? 'ההורים'} · עד {new Date(a.until).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })}</div>
              </div>
              {parent && <button onClick={() => dispatch({ type: 'removeAnnouncement', id: a.id })} className="opacity-70 px-1" aria-label="להסיר">✕</button>}
            </div>
            {parent && (
              <div className="text-xs mt-2 opacity-90">
                👀 {saw.length ? <>ראו: {saw.map((m) => m.name).join(', ')}</> : 'עוד אף אחד לא סימן שראה'}
                {notYet.length > 0 && saw.length > 0 && <> · עוד לא: {notYet.map((m) => m.name).join(', ')}</>}
                {notYet.length === 0 && ' · כולם ראו ✓'}
              </div>
            )}
            {!mine && !iSaw && (
              <button onClick={() => dispatch({ type: 'announceSeen', id: a.id, memberId: member.id })}
                className={`mt-2 w-full rounded-xl py-1.5 text-sm font-semibold ${all ? 'bg-indigo-600 text-white' : 'bg-white/20 text-white'}`}>✓ ראיתי</button>
            )}
          </div>
        )
      })}
      {parent && onAdd && (
        <button onClick={onAdd} className="rounded-2xl border border-dashed border-indigo-300 text-indigo-700 py-2.5 text-sm font-semibold">📣 הודעה לכל המשפחה</button>
      )}
    </div>
  )
}

function AnnounceSheet({ me, onClose }: { me: Member; onClose: () => void }) {
  const { dispatch } = useStore()
  const [text, setText] = useState('')
  const [icon, setIcon] = useState('📣')
  const [days, setDays] = useState(3)
  return (
    <Sheet open onClose={onClose} title="📣 הודעה לכל המשפחה">
      <Field label="מה לכתוב?">
        <textarea className={`${inputCls} min-h-20`} value={text} onChange={(e) => setText(e.target.value)} maxLength={140} placeholder="למשל: שבת אצל סבתא · מחר יוצאים ב-7:30" />
      </Field>
      <Field group label="אייקון">
        <IconPicker groups={[{ name: '', icons: ['📣', '🏠', '🚗', '⏰', '🍽️', '🎉', '🕯️', '✈️', '🏖️', '🧹', '⚠️', '❤️'] }]} value={icon} onChange={setIcon} />
      </Field>
      <Field group label="כמה זמן להציג?">
        <div className="grid grid-cols-4 gap-1">
          {[1, 3, 7, 14].map((d) => (
            <button key={d} onClick={() => setDays(d)} className={`rounded-xl py-2 text-sm border ${days === d ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-200'}`}>
              {d === 1 ? 'יום' : d === 7 ? 'שבוע' : d === 14 ? 'שבועיים' : `${d} ימים`}
            </button>
          ))}
        </div>
      </Field>
      <div className="flex gap-2">
        <button className={`${btnPrimary} flex-1`} disabled={!text.trim()} onClick={() => { dispatch({ type: 'announce', text, icon, days, by: me.id }); onClose() }}>לפרסם לכולם</button>
        <button className={btnGhost} onClick={onClose}>ביטול</button>
      </div>
    </Sheet>
  )
}

// ---------- ❤️ kudos ----------

const KUDOS_IDEAS = ['תודה שעזרת לי ❤️', 'כל הכבוד! 💪', 'היית מקסים/ה היום 🌟', 'תודה על הסבלנות 🙏', 'אלוף/ה! 🏆']

function KudosSheet({ me, onClose }: { me: Member; onClose: () => void }) {
  const { state, dispatch } = useStore()
  const [to, setTo] = useState<string | null>(null)
  const [text, setText] = useState('')
  const others = state.members.filter((m) => m.id !== me.id)
  return (
    <Sheet open onClose={onClose} title="❤️ לשלוח כל הכבוד">
      <Field group label="למי?">
        <div className="flex flex-wrap gap-2">
          {others.map((m) => (
            <button key={m.id} onClick={() => setTo(m.id)}
              className={`flex items-center gap-1.5 rounded-full pl-3 pr-1 py-1 border ${to === m.id ? 'bg-rose-50 border-rose-400' : 'bg-white border-slate-200'}`}>
              <Avatar member={m} size="sm" />{m.name}
            </button>
          ))}
        </div>
      </Field>
      <Field group label="מה לכתוב?">
        <div className="flex flex-wrap gap-1.5 mb-2">
          {KUDOS_IDEAS.map((t) => <button key={t} onClick={() => setText(t)} className="rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-sm">{t}</button>)}
        </div>
        <input className={inputCls} value={text} onChange={(e) => setText(e.target.value)} maxLength={120} placeholder="או במילים שלך…" />
      </Field>
      <div className="flex gap-2">
        <button className="flex-1 rounded-2xl bg-rose-500 text-white font-semibold py-3 disabled:opacity-50" disabled={!to || !text.trim()}
          onClick={() => { dispatch({ type: 'sendKudos', from: me.id, to: to!, text }); onClose() }}>לשלוח ❤️</button>
        <button className={btnGhost} onClick={onClose}>ביטול</button>
      </div>
    </Sheet>
  )
}

/** On the home screen: "❤️ גל sent you: thanks for helping" until it's seen. */
export function KudosInbox({ member }: { member: Member }) {
  const { state, dispatch } = useStore()
  const list = (state.kudos ?? []).filter((k) => k.to === member.id && !k.seen).slice(-3)
  if (!list.length) return null
  return (
    <div className="grid gap-2 mb-5">
      {list.map((k) => {
        const from = state.members.find((m) => m.id === k.from)
        return (
          <div key={k.id} className="rounded-2xl bg-rose-50 border border-rose-200 p-3 flex items-center gap-3">
            {from && <Avatar member={from} size="sm" />}
            <div className="flex-1 min-w-0 text-sm"><b>{from?.name}</b> שלח/ה לך: {k.text}</div>
            <button onClick={() => dispatch({ type: 'kudosSeen', id: k.id })} className="rounded-full bg-rose-500 text-white text-sm px-3 py-1.5">❤️ תודה</button>
          </div>
        )
      })}
    </div>
  )
}

// ---------- 🙋 profile & family members ----------

const AVATARS = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐵', '🦄', '🐙', '🐶', '🐱', '🐰', '🐻', '🐨', '🐧', '🦖', '🐬', '🌸', '⭐', '⚽', '🎮', '🎧', '🚀', '👑', '🌈']

function ProfileSheet({ member, onClose }: { member: Member; onClose: () => void }) {
  const { dispatch } = useStore()
  const [emoji, setEmoji] = useState(member.emoji)
  const [color, setColor] = useState(member.color)
  const preview = { ...member, emoji, color }
  return (
    <Sheet open onClose={onClose} title="🙋 הפרופיל שלי">
      <div className="flex justify-center mb-4"><Avatar member={preview} size="lg" /></div>
      <Field group label="האווטאר שלי">
        <IconPicker groups={[{ name: '', icons: AVATARS }]} value={emoji} onChange={setEmoji} />
      </Field>
      <Field group label="הצבע שלי">
        <div className="flex gap-2 flex-wrap">
          {Object.entries(palette).map(([c, p]) => (
            <button key={c} onClick={() => setColor(c)} aria-label={c} className={`w-10 h-10 rounded-full ${p.solid} ${color === c ? 'ring-4 ring-offset-2 ring-slate-400' : ''}`} />
          ))}
        </div>
      </Field>
      <div className="flex gap-2">
        <button className={`${btnPrimary} flex-1`} onClick={() => { dispatch({ type: 'setProfile', memberId: member.id, emoji, color }); onClose() }}>שמירה</button>
        <button className={btnGhost} onClick={onClose}>ביטול</button>
      </div>
    </Sheet>
  )
}

function MembersSheet({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useStore()
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [icon, setIcon] = useState('📌')
  const [yearly, setYearly] = useState(true)
  return (
    <Sheet open onClose={onClose} title="👨‍👩‍👧‍👦 בני המשפחה ותאריכים">
      <Section title="שמות וימי הולדת">
        <div className="grid gap-2">
          {state.members.map((m) => <MemberRow key={m.id} member={m} />)}
        </div>
        <p className="text-xs text-slate-400 mt-2 px-1">יום ההולדת מופיע בספירה לאחור ובלוח השבוע. אווטאר וצבע – כל ילד בוחר לעצמו בלשונית משפחה.</p>
      </Section>
      <Section title="📌 תאריכים חשובים">
        <div className="grid gap-2 mb-3">
          {(state.dates ?? []).map((d) => (
            <div key={d.id} className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex items-center gap-2 text-sm">
              <span className="text-lg">{d.icon}</span><span className="flex-1">{d.title}</span>
              <span className="text-slate-500">{shortDate(d.date)}{d.yearly ? ' · כל שנה' : ''}</span>
              <button onClick={() => dispatch({ type: 'removeDate', id: d.id })} className="text-slate-400 px-1" aria-label="למחוק">✕</button>
            </div>
          ))}
        </div>
        <div className="bg-slate-50 rounded-2xl p-3 grid gap-2">
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="למשל: יום נישואין, טיסה לאילת, חנוכה" maxLength={40} />
          <IconPicker groups={[{ name: '', icons: ['📌', '💍', '✈️', '🏖️', '🕎', '🎉', '🎓', '🏕️', '🎄', '🕯️'] }]} value={icon} onChange={setIcon} />
          <div className="flex gap-2 items-center">
            <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
            <label className="flex items-center gap-1.5 text-sm whitespace-nowrap"><input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.target.checked)} className="w-5 h-5 accent-indigo-600" />כל שנה</label>
          </div>
          <button className={btnPrimary} disabled={!title.trim() || !date} onClick={() => { dispatch({ type: 'saveDate', title, icon, date, yearly }); setTitle(''); setDate('') }}>להוסיף תאריך</button>
        </div>
      </Section>
      <button className={`${btnGhost} w-full`} onClick={onClose}>סגירה</button>
    </Sheet>
  )
}

function MemberRow({ member }: { member: Member }) {
  const { dispatch } = useStore()
  const [name, setName] = useState(member.name)
  const [birthday, setBirthday] = useState(member.birthday ?? '')
  useEffect(() => { setName(member.name); setBirthday(member.birthday ?? '') }, [member.name, member.birthday])
  const dirty = name.trim() !== member.name || birthday !== (member.birthday ?? '')
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-2.5 flex items-center gap-2">
      <Avatar member={member} size="sm" />
      <input className="w-24 rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} aria-label="שם" />
      <input type="date" className="flex-1 min-w-0 rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={birthday} onChange={(e) => setBirthday(e.target.value)} aria-label="יום הולדת" />
      <button disabled={!dirty || !name.trim()} onClick={() => dispatch({ type: 'setMember', memberId: member.id, name, birthday })}
        className="rounded-lg bg-indigo-600 text-white text-sm px-2.5 py-1.5 disabled:opacity-30">שמירה</button>
    </div>
  )
}
