import { useEffect, useState } from 'react'
import { Section, Sheet, btnPrimary } from './ui'
import { badgesOf } from '../lib/badges'
import { useStore } from '../store'
import type { Member } from '../types'

/** 🏅 A child's badges: the ones earned in a row, all of them (with how to get the rest) in a sheet, and a "new badge!" moment. */
export function BadgesRow({ member }: { member: Member }) {
  const { state } = useStore()
  const all = badgesOf(state, member.id)
  const earned = all.filter((b) => b.earned)
  const [open, setOpen] = useState(false)
  // Celebrate badges this phone hasn't shown yet (the first time – just remember them quietly).
  const key = `badges-seen-${member.id}`
  const [fresh, setFresh] = useState<typeof earned>([])
  useEffect(() => {
    let seen: string[] | null = null
    try { seen = JSON.parse(localStorage.getItem(key) ?? 'null') } catch { seen = null }
    const ids = earned.map((b) => b.id)
    if (seen) setFresh(earned.filter((b) => !seen!.includes(b.id)))
    try { localStorage.setItem(key, JSON.stringify(ids)) } catch { /* ignore */ }
  }, [earned.map((b) => b.id).join(',')]) // eslint-disable-line react-hooks/exhaustive-deps

  const next = all.filter((b) => !b.earned && b.progress).slice(0, 1)[0]
  return (
    <>
      <Section title="🏅 התגים שלי" aside={<button className="text-indigo-600 text-sm" onClick={() => setOpen(true)}>{earned.length}/{all.length} ←</button>}>
        <button onClick={() => setOpen(true)} className="w-full text-right bg-white rounded-2xl border border-slate-200 p-3">
          {earned.length ? (
            <div className="flex gap-1.5 flex-wrap">
              {earned.map((b) => <span key={b.id} title={b.title} className="w-10 h-10 rounded-full bg-amber-50 ring-2 ring-amber-200 flex items-center justify-center text-xl">{b.icon}</span>)}
            </div>
          ) : <div className="text-sm text-slate-500">עוד אין תגים – המשימה הראשונה שתאושר תביא את הראשון 🌱</div>}
          {next && <div className="text-xs text-slate-500 mt-2">הבא בתור: {next.icon} {next.title} – {next.hint} ({next.progress})</div>}
        </button>
      </Section>
      <Sheet open={open} onClose={() => setOpen(false)} title="🏅 כל התגים">
        <div className="grid grid-cols-2 gap-2">
          {all.map((b) => (
            <div key={b.id} className={`rounded-2xl border p-3 text-center ${b.earned ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'}`}>
              <div className={`text-3xl ${b.earned ? '' : 'grayscale opacity-40'}`}>{b.icon}</div>
              <div className="font-semibold text-sm mt-1">{b.title}</div>
              <div className="text-[11px] text-slate-500">{b.hint}</div>
              {!b.earned && b.progress && <div className="text-[11px] text-indigo-600 font-semibold mt-0.5">{b.progress}</div>}
            </div>
          ))}
        </div>
      </Sheet>
      {fresh.length > 0 && (
        <Sheet open onClose={() => setFresh([])} title="🎉 תג חדש!">
          <div className="text-center py-2">
            <div className="text-6xl mb-2 animate-pop">{fresh[0].icon}</div>
            <div className="text-xl font-bold">{fresh[0].title}</div>
            <div className="text-slate-500 mb-4">{fresh[0].hint}</div>
            {fresh.length > 1 && <div className="text-sm text-slate-500 mb-3">ועוד {fresh.length - 1}: {fresh.slice(1).map((b) => b.icon).join(' ')}</div>}
            <button className={`${btnPrimary} w-full`} onClick={() => setFresh([])}>יש! 💪</button>
          </div>
        </Sheet>
      )}
    </>
  )
}
