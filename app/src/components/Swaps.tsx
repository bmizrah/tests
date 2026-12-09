import { useState } from 'react'
import { Avatar, Sheet, btnGhost, btnPrimary } from './ui'
import { currentCompletion, rotationOwners, turnKey, turnWord } from '../lib/game'
import { useStore } from '../store'
import type { Member, Task } from '../types'

/** 🔄 Ask a sibling to take my rotation chore this week – as a favour, or in exchange for one of theirs. */
export function SwapAsk({ member, task, onClose, onSent }: { member: Member; task: Task; onClose: () => void; onSent: () => void }) {
  const { state, dispatch } = useStore()
  const owners = rotationOwners(state)
  const sibs = task.assignees.filter((id) => id !== member.id).map((id) => state.members.find((m) => m.id === id)).filter((m): m is Member => !!m)
  const [to, setTo] = useState<string | null>(sibs.length === 1 ? sibs[0].id : null)
  const [back, setBack] = useState<string | undefined>(undefined)
  // What the sibling has this week that I could take instead (only chores I'm in the rotation of, not done yet).
  const theirs = to ? state.tasks.filter((t) => t.active && !t.hidden && t.kind === 'rotation' && owners.get(t.id) === to && t.assignees.includes(member.id) && !currentCompletion(state, t)) : []
  const send = () => {
    if (!to) return
    dispatch({ type: 'swapAsk', from: member.id, to, taskId: task.id, backTaskId: back })
    onSent(); onClose()
  }
  return (
    <Sheet open onClose={onClose} title={`🔄 להחליף: ${task.icon} ${task.title}`}>
      <p className="text-sm text-slate-600 mb-3">רק {turnWord(task) === 'היום' ? 'להיום' : 'לשבוע הזה'}. אם האח/ות מסכים/ה – זה מתחלף לבד, וההורים רואים.</p>
      <div className="text-sm font-semibold mb-1.5">עם מי?</div>
      <div className="grid gap-2 mb-4">
        {sibs.map((k) => (
          <button key={k.id} onClick={() => { setTo(k.id); setBack(undefined) }}
            className={`flex items-center gap-3 rounded-2xl border p-2.5 ${to === k.id ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white'}`}>
            <Avatar member={k} size="sm" /><span className="flex-1 text-right font-semibold">{k.name}</span>
          </button>
        ))}
      </div>
      {to && (
        <>
          <div className="text-sm font-semibold mb-1.5">ואני בתמורה…</div>
          <div className="grid gap-2 mb-4">
            <button onClick={() => setBack(undefined)} className={`text-right rounded-2xl border p-2.5 ${!back ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white'}`}>🙏 כלום – רק טובה</button>
            {theirs.map((t) => (
              <button key={t.id} onClick={() => setBack(t.id)} className={`text-right rounded-2xl border p-2.5 ${back === t.id ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white'}`}>
                ⇄ אקח במקום: {t.icon} {t.title}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="flex gap-2">
        <button className={`${btnPrimary} flex-1`} disabled={!to} onClick={send}>לשלוח בקשה</button>
        <button className={btnGhost} onClick={onClose}>ביטול</button>
      </div>
    </Sheet>
  )
}

/** Swap requests for me (accept / no) and the ones I sent that wait for an answer. */
export function SwapInbox({ member }: { member: Member }) {
  const { state, dispatch } = useStore()
  const open = (state.swaps ?? []).filter((r) => {
    const t = state.tasks.find((x) => x.id === r.taskId)
    return r.status === 'open' && !!t && r.week === turnKey(t)
  })
  const incoming = open.filter((r) => r.to === member.id)
  const outgoing = open.filter((r) => r.from === member.id)
  if (!incoming.length && !outgoing.length) return null
  const name = (id: string) => state.members.find((m) => m.id === id)?.name ?? ''
  const task = (id?: string) => state.tasks.find((t) => t.id === id)
  return (
    <div className="grid gap-2 mb-5">
      {incoming.map((r) => (
        <div key={r.id} className="rounded-3xl bg-sky-50 border border-sky-200 p-4">
          <div className="font-semibold text-sky-950">🔄 {name(r.from)} מבקש/ת להחליף איתך {turnWord(task(r.taskId)!)}</div>
          <div className="text-sm text-sky-900 mt-1">
            את/ה תעשה/י: <b>{task(r.taskId)?.icon} {task(r.taskId)?.title}</b>
            {r.backTaskId ? <> · ו{name(r.from)} יעשה/תעשה במקומך: <b>{task(r.backTaskId)?.icon} {task(r.backTaskId)?.title}</b></> : <> (בתור טובה)</>}
          </div>
          <div className="flex gap-2 mt-3">
            <button className="flex-1 rounded-xl bg-emerald-500 text-white font-semibold py-2" onClick={() => dispatch({ type: 'swapAnswer', id: r.id, memberId: member.id, accept: true })}>👍 מסכים/ה</button>
            <button className="flex-1 rounded-xl bg-white border border-slate-200 font-semibold py-2" onClick={() => dispatch({ type: 'swapAnswer', id: r.id, memberId: member.id, accept: false })}>לא הפעם</button>
          </div>
        </div>
      ))}
      {outgoing.map((r) => (
        <div key={r.id} className="rounded-2xl bg-white border border-slate-200 p-3 flex items-center gap-2 text-sm">
          <span className="flex-1">⏳ ביקשת מ{name(r.to)} להחליף: {task(r.taskId)?.title}</span>
          <button className="text-slate-500 px-2" onClick={() => dispatch({ type: 'swapCancel', id: r.id, memberId: member.id })}>לבטל</button>
        </div>
      ))}
    </div>
  )
}
