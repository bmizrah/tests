import { Avatar, Bar, Section, pal } from '../components/ui'
import { children, coinsOf, goalProgress, levelInfo, levelTitle, streakOf, weekCompare, xpOf } from '../lib/game'
import { useStore } from '../store'

/**
 * Shared family view. Deliberately no ranking between siblings:
 * everyone feeds one family goal, and each child is compared only to their own last week.
 */
export function Family() {
  const { state } = useStore()
  const goal = state.settings.goal
  const progress = goalProgress(state)
  const left = Math.max(0, goal.target - progress)

  return (
    <div>
      <div className="rounded-3xl p-5 mb-6 text-white bg-gradient-to-br from-cyan-500 to-blue-700 shadow-lg">
        <div className="text-sm opacity-90 mb-1">🎯 המטרה המשפחתית</div>
        <div className="flex items-center gap-3 mb-4">
          <span className="text-5xl">{goal.icon}</span>
          <div className="text-2xl font-extrabold">{goal.title}</div>
        </div>
        <Bar value={progress / goal.target} className="bg-white" track="bg-white/25" h="h-4" />
        <div className="flex justify-between text-sm mt-2 opacity-95">
          <span>{progress} / {goal.target}</span>
          <span>{left ? `עוד ${left} וזה שלנו!` : 'הגענו! 🎉'}</span>
        </div>
      </div>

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
                  </div>
                </div>
                <div className="text-sm text-slate-500 text-left">🪙 {coinsOf(state, m.id)}</div>
              </div>
            )
          })}
        </div>
      </Section>
    </div>
  )
}
