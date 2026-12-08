import { useState } from 'react'
import { Section, btnGhost, btnPrimary } from '../components/ui'
import { api, useStore } from '../store'

/**
 * Parents' testing tools.
 *  - Test mode: the server snapshots everything; play freely with the kids; at the end return to the snapshot.
 *  - Time travel (test mode only): make savings deposits "age" so you can see one mature.
 *  - Reset activity: a clean start that keeps the setup (tasks, rewards, settings).
 */
export function Testing() {
  const { state, dispatch } = useStore()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const sandbox = state.sandbox

  const call = async (body: object) => {
    setBusy(true); setErr(null)
    const r = await api<{ error?: string }>('/api/sandbox', { method: 'POST', json: body }).catch(() => null)
    setBusy(false)
    if (!r?.ok) setErr(r?.data.error ?? 'אין חיבור לשרת')
  }

  return (
    <Section title="🧪 בדיקות וניסיונות">
      {sandbox ? (
        <div className="rounded-2xl border-2 border-dashed border-amber-400 bg-amber-50 p-4 grid gap-3">
          <div className="text-amber-900">
            <div className="font-bold">מצב ניסיון פעיל</div>
            <div className="text-sm">מאז {new Date(sandbox.startedAt).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}
              {sandbox.daysAdvanced > 0 && ` · קפצנו ${sandbox.daysAdvanced} ימים קדימה`}</div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button className={btnGhost} onClick={() => dispatch({ type: 'timeTravel', days: 30 })}>⏩ חודש קדימה</button>
            <button className={btnGhost} onClick={() => dispatch({ type: 'timeTravel', days: 180 })}>⏩ חצי שנה קדימה</button>
          </div>
          <p className="text-xs text-amber-800">הקפיצה בזמן משפיעה על החסכונות בלבד – כדי לראות פיקדון מבשיל ואת ההכפלה.</p>
          <button className={btnPrimary} disabled={busy}
            onClick={() => confirm('לסיים את מצב הניסיון ולהשאיר את כל מה שקרה בו? (זה מה שרוצים כשמשתמשים באפליקציה באמת)') && call({ action: 'end', restore: false })}>
            ✓ לסיים ולהשאיר את מה שקרה
          </button>
          <button className="text-sm text-rose-600 underline" disabled={busy}
            onClick={() => confirm(`⚠️ לחזור למצב של ${new Date(sandbox.startedAt).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}?\n\nכל מה שקרה מאז – משימות, כסף, קניות, לוח השבוע – יימחק ולא יחזור.`)
              && confirm('בטוח? אין דרך לבטל את זה.') && call({ action: 'end', restore: true })}>
            ↩️ למחוק את מה שקרה ולחזור למצב שלפני
          </button>
        </div>
      ) : (
        <div className="grid gap-2">
          <button className={btnPrimary} disabled={busy} onClick={() => call({ action: 'start' })}>🧪 להתחיל מצב ניסיון</button>
          <p className="text-xs text-slate-500 px-1">
            משחקים חופשי עם הילדים – משימות, מטבעות, חיסכון, קניות. בסוף לוחצים "לחזור למצב שלפני", והכול חוזר בדיוק לאיך שהיה.
          </p>
          <button className={`${btnGhost} mt-2`}
            onClick={() => confirm('להתחיל מחדש? משימות שבוצעו, מטבעות, כסף, חסכונות וקניות יימחקו. המשימות, הפרסים וההגדרות נשארים.') && dispatch({ type: 'resetActivity' })}>
            🧹 התחלה נקייה (משאיר משימות, פרסים והגדרות)
          </button>
          <button className="text-xs text-slate-400 py-1"
            onClick={() => confirm('איפוס מלא: הכול חוזר לנתוני ההתחלה, כולל משימות, פרסים והגדרות. בטוח?') && dispatch({ type: 'reset' })}>
            איפוס מלא לנתוני ההתחלה
          </button>
        </div>
      )}
      {err && <div className="text-rose-600 text-sm mt-2">{err}</div>}
    </Section>
  )
}
