import { useEffect, useState } from 'react'
import { btnGhost, btnPrimary } from './ui'
import { useStore } from '../store'
import { disablePush, enablePush, isIOS, pushInfo, pushSupport, savePushPrefs, testPush, type PushKind } from '../browser/push'
import type { Member } from '../types'

const LABELS: Record<PushKind, { icon: string; title: string; hint: string }> = {
  approvals: { icon: '✅', title: 'מחכה לכם', hint: 'משימה לאישור, פרס שנקנה, בקשת כסף, בקשה לקניות, "נגמר"' },
  mine: { icon: '⭐', title: 'מה שקורה לי', hint: 'משימה אושרה, פרס, כסף, הודעה מאבא ואמא' },
  activities: { icon: '⏰', title: 'שעה לפני חוג / אירוע', hint: 'מה לקחת ומי מסיע' },
  evening: { icon: '🌙', title: 'תזכורת בערב', hint: 'ב-18:30, אם נשארו משימות להיום' },
  rides: { icon: '🚗', title: 'הסעות', hint: 'בבוקר – מה עוד בלי מסיע; שעה לפני הסעה שלך' },
  family: { icon: '📣', title: 'הודעות ומחמאות', hint: 'הודעה לכל המשפחה, מחמאה שקיבלתם' },
}
const KINDS: Record<'parent' | 'child', PushKind[]> = {
  parent: ['approvals', 'rides', 'activities', 'family'],
  child: ['mine', 'activities', 'evening', 'family'],
}

/** 🔔 Turn notifications on for this phone, choose which ones, test, or turn off. */
export function PushSettings({ member, compact }: { member: Member; compact?: boolean }) {
  const { state } = useStore()
  const support = pushSupport()
  const [info, setInfo] = useState<{ memberId?: string; off?: PushKind[] } | null | 'loading'>('loading')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const kinds = KINDS[member.role === 'parent' ? 'parent' : 'child']
  const load = () => { void pushInfo().then(setInfo).catch(() => setInfo(null)) }
  useEffect(load, [])

  if (support === 'insecure' || support === 'unsupported') {
    return compact ? null : <Box><p className="text-sm text-slate-500">🔕 הדפדפן הזה לא תומך בהתראות. בטלפון: Chrome באנדרואיד, או באייפון מהאפליקציה שעל מסך הבית.</p></Box>
  }
  if (support === 'ios-install') {
    return (
      <Box>
        <div className="font-semibold mb-1">🔔 התראות באייפון</div>
        <p className="text-sm text-slate-600 mb-2">באייפון התראות עובדות רק מהאפליקציה שעל מסך הבית. פעם אחת:</p>
        <ol className="text-sm text-slate-700 list-decimal pr-5 grid gap-1">
          <li>בספארי, לוחצים על כפתור השיתוף <b>⬆️</b> (למטה).</li>
          <li>בוחרים <b>"הוספה למסך הבית"</b> ← <b>"הוסף"</b>.</li>
          <li>פותחים את "הבית שלנו" מהאייקון החדש, וחוזרים לכאן.</li>
        </ol>
      </Box>
    )
  }
  if (info === 'loading') return null

  const on = !!info?.memberId
  const other = on && info!.memberId !== member.id ? state.members.find((m) => m.id === info!.memberId) : undefined
  const off = new Set(info && info.off ? info.off : [])

  const run = async (f: () => Promise<string | null | void>, ok?: string) => {
    setBusy(true); setMsg(null)
    const err = await f().catch((e: unknown) => `משהו השתבש – נסו שוב. (פרטים: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)})`)
    setBusy(false)
    setMsg(err || ok || null)
    load()
  }
  const toggle = (k: PushKind) => {
    const next = new Set(off)
    if (next.has(k)) next.delete(k); else next.add(k)
    void run(() => savePushPrefs(member.id, [...next]))
  }

  if (!on) {
    return (
      <Box>
        <div className="flex items-center gap-3">
          <span className="text-3xl">🔔</span>
          <div className="flex-1">
            <div className="font-semibold">להפעיל התראות בטלפון הזה</div>
            <div className="text-xs text-slate-500">{member.role === 'parent' ? 'כשמשהו מחכה לכם – משימה לאישור, בקשה, הסעה' : 'כשמשימה אושרה, שעה לפני חוג, ועוד'}</div>
          </div>
        </div>
        <button className={`${btnPrimary} w-full mt-3`} disabled={busy}
          onClick={() => void run(() => enablePush(member.id), '✓ ההתראות הופעלו')}>
          🔔 להפעיל התראות
        </button>
        {isIOS() && <p className="text-[11px] text-slate-400 mt-1">באייפון יופיע חלון "לאפשר התראות" – לוחצים "אפשר".</p>}
        {msg && <p className="text-sm text-rose-600 mt-2">{msg}</p>}
      </Box>
    )
  }

  if (other) {
    return (
      <Box>
        <p className="text-sm text-slate-700">🔔 ההתראות בטלפון הזה מגיעות עכשיו של <b>{other.name}</b>.</p>
        <button className={`${btnGhost} w-full mt-2`} disabled={busy} onClick={() => void run(() => enablePush(member.id), `✓ מעכשיו ההתראות של ${member.name}`)}>
          להעביר אליי ({member.name})
        </button>
        {msg && <p className="text-sm text-slate-600 mt-2">{msg}</p>}
      </Box>
    )
  }

  return (
    <Box>
      <div className="flex items-center gap-2 mb-2">
        <span className="font-semibold flex-1">🔔 התראות בטלפון הזה</span>
        <span className="text-xs bg-emerald-100 text-emerald-800 rounded-full px-2 py-0.5">פעיל</span>
      </div>
      <div className="grid gap-1.5">
        {kinds.map((k) => {
          const l = LABELS[k]
          const yes = !off.has(k)
          return (
            <button key={k} disabled={busy} onClick={() => toggle(k)} className="text-right flex items-center gap-3 rounded-xl bg-white border border-slate-200 px-3 py-2">
              <span className="text-xl">{l.icon}</span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium">{l.title}</span>
                <span className="block text-[11px] text-slate-500">{l.hint}</span>
              </span>
              <span className={`w-10 h-6 rounded-full p-0.5 transition-colors ${yes ? 'bg-emerald-500' : 'bg-slate-300'}`}>
                <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${yes ? '-translate-x-4' : ''}`} />
              </span>
            </button>
          )
        })}
      </div>
      <div className="flex gap-2 mt-3">
        <button className={`${btnGhost} flex-1`} disabled={busy} onClick={() => void run(async () => (await testPush()) ? null : 'לא נשלח – נסו לכבות ולהפעיל מחדש', '✓ נשלחה התראת ניסיון')}>לשלוח ניסיון</button>
        <button className="text-sm text-slate-500 px-3" disabled={busy} onClick={() => void run(async () => { await disablePush() }, 'ההתראות כובו')}>לכבות</button>
      </div>
      {msg && <p className="text-sm text-slate-600 mt-2">{msg}</p>}
    </Box>
  )
}

function Box({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl bg-indigo-50/60 border border-indigo-100 p-3 mb-4">{children}</div>
}
