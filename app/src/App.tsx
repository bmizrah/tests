import { useEffect, useState } from 'react'
import { Avatar } from './components/ui'
import { coinsOf, levelInfo, xpOf } from './lib/game'
import { ChildApp } from './screens/ChildApp'
import { ParentApp } from './screens/ParentApp'
import { StoreProvider, useStore } from './store'

const WHO = 'family-app-who'

function Picker({ onPick }: { onPick: (id: string) => void }) {
  const { state } = useStore()
  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50 to-white px-4 py-10">
      <div className="max-w-xl mx-auto">
        <div className="text-center mb-8">
          <div className="text-6xl mb-2">🏡</div>
          <h1 className="text-3xl font-extrabold">הבית שלנו</h1>
          <p className="text-slate-500 mt-1">מי נכנס?</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {state.members.map((m) => {
            const lvl = levelInfo(xpOf(state, m.id)).level
            return (
              <button key={m.id} onClick={() => onPick(m.id)}
                className={`bg-white rounded-3xl p-5 border-2 border-transparent shadow-sm flex flex-col items-center gap-2 active:scale-95 transition`}>
                <Avatar member={m} size="lg" />
                <span className="font-bold text-lg">{m.name}</span>
                <span className="text-xs text-slate-500">
                  {m.role === 'parent' ? 'הורה' : `רמה ${lvl} · 🪙 ${coinsOf(state, m.id)}`}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function Shell() {
  const { state } = useStore()
  const [who, setWho] = useState<string | null>(() => {
    try { return localStorage.getItem(WHO) } catch { return null }
  })
  useEffect(() => {
    try { if (who) localStorage.setItem(WHO, who); else localStorage.removeItem(WHO) } catch { /* ignore */ }
  }, [who])

  const member = state.members.find((m) => m.id === who)
  if (!member) return <Picker onPick={setWho} />
  const back = () => setWho(null)
  return member.role === 'parent' ? <ParentApp member={member} onSwitch={back} /> : <ChildApp key={member.id} member={member} onSwitch={back} />
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  )
}
