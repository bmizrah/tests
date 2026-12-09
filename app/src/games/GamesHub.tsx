import { useState, type ReactNode } from 'react'
import type { Member } from '../types'
import { DEFAULT_RULES, type Rules } from './checkers'
import { CheckersArt, CheckersGame } from './CheckersGame'
import { FourRowArt, FourRowGame } from './FourRowGame'
import { LEVELS, SetupSheet, readStats, type Setup } from './shell'

/** 🎮 The games room: games for the whole family – against each other on one phone, or against the computer. */

type GameId = 'checkers' | 'fourRow'
const GAMES: { id: GameId; title: string; blurb: string; art: () => ReactNode; tint: string }[] = [
  { id: 'checkers', title: 'דמקה', blurb: 'הקלאסיקה – לאכול, להגיע לסוף ולהפוך למלך', art: () => <CheckersArt />, tint: 'from-amber-500/30 to-orange-700/30' },
  { id: 'fourRow', title: 'ארבע בשורה', blurb: 'מפילים דסקיות – ארבע בשורה מנצח', art: () => <FourRowArt />, tint: 'from-sky-500/30 to-blue-700/30' },
]

function readRules(): Rules {
  try { return { ...DEFAULT_RULES, ...JSON.parse(localStorage.getItem('checkers-rules') ?? '{}') } } catch { return DEFAULT_RULES }
}

/** A card in the family tab that opens the games room. */
export function GamesEntry({ member }: { member: Member }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}
        className="w-full mb-6 rounded-3xl p-4 text-right text-white bg-[radial-gradient(ellipse_at_top_left,_#6366f1,_#312e81_55%,_#1e1b4b)] shadow-lg shadow-indigo-900/30 flex items-center gap-4 active:scale-[.99]">
        <div className="flex -space-x-3 space-x-reverse shrink-0">
          <div className="w-14 h-14 rounded-2xl overflow-hidden ring-2 ring-white/30 rotate-[-6deg]"><CheckersArt /></div>
          <div className="w-14 h-14 rounded-2xl overflow-hidden ring-2 ring-white/30 rotate-[6deg]"><FourRowArt /></div>
        </div>
        <div className="flex-1">
          <div className="text-xl font-extrabold">🎮 משחקים</div>
          <div className="text-sm text-white/80">דמקה, ארבע בשורה – אחד נגד השני או נגד המחשב</div>
        </div>
        <span className="text-2xl">‹</span>
      </button>
      {open && <GamesHub member={member} onClose={() => setOpen(false)} />}
    </>
  )
}

export function GamesHub({ member, onClose }: { member: Member; onClose: () => void }) {
  const [picking, setPicking] = useState<GameId | null>(null)
  const [playing, setPlaying] = useState<{ id: GameId; setup: Setup; round: number } | null>(null)
  const [rules, setRules] = useState<Rules>(readRules)
  const stats = readStats(member.id)
  const saveRules = (r: Rules) => { setRules(r); try { localStorage.setItem('checkers-rules', JSON.stringify(r)) } catch { /* ignore */ } }

  if (playing) {
    const back = () => setPlaying(null)
    const again = () => setPlaying({ ...playing, round: playing.round + 1 })
    return playing.id === 'checkers'
      ? <CheckersGame key={playing.round} setup={playing.setup} rules={rules} onBack={back} onAgain={again} />
      : <FourRowGame key={playing.round} setup={playing.setup} onBack={back} onAgain={again} />
  }

  const game = GAMES.find((g) => g.id === picking)
  const toggle = (k: keyof Rules, label: string, hint: string) => (
    <button onClick={() => saveRules({ ...rules, [k]: !rules[k] })} className="w-full flex items-center gap-3 rounded-xl bg-white/5 border border-white/10 px-3 py-2 mb-1.5 text-right">
      <span className={`w-10 h-6 rounded-full p-0.5 transition ${rules[k] ? 'bg-emerald-400' : 'bg-white/20'}`}>
        <span className={`block w-5 h-5 rounded-full bg-white transition ${rules[k] ? '-translate-x-4' : ''}`} />
      </span>
      <span className="flex-1"><span className="block text-sm font-semibold">{label}</span><span className="block text-[11px] text-white/60">{hint}</span></span>
    </button>
  )

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[radial-gradient(ellipse_at_top,_#312e81_0%,_#1e1b4b_45%,_#0f172a_100%)] text-white">
      <div className="max-w-xl mx-auto px-4 pt-4 pb-12">
        <div className="flex items-center gap-2 mb-6">
          <button onClick={onClose} className="rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold active:scale-95">→ חזרה</button>
          <div className="flex-1" />
        </div>
        <div className="text-center mb-7">
          <div className="text-5xl mb-2">🎮</div>
          <h1 className="text-3xl font-extrabold">חדר המשחקים</h1>
          <p className="text-white/70 text-sm mt-1">משחקים לכל המשפחה – לטיולים, לערב, או סתם כשמשעמם</p>
        </div>

        <div className="grid gap-4">
          {GAMES.map((g) => {
            const s = stats[g.id] ?? {}
            const wins = LEVELS.map((l) => ({ ...l, w: s[l.id]?.w ?? 0 })).filter((x) => x.w > 0)
            return (
              <button key={g.id} onClick={() => setPicking(g.id)}
                className={`rounded-3xl p-3 flex items-center gap-4 text-right bg-gradient-to-l ${g.tint} border border-white/15 backdrop-blur shadow-xl active:scale-[.99] transition`}>
                <div className="w-24 h-24 rounded-2xl overflow-hidden shrink-0 shadow-lg ring-1 ring-white/20">{g.art()}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-xl font-extrabold">{g.title}</div>
                  <div className="text-sm text-white/75 leading-snug">{g.blurb}</div>
                  <div className="text-xs text-amber-200 mt-1.5 h-4">
                    {wins.length ? `🏆 ניצחת את המחשב: ${wins.map((w) => `${w.icon} ${w.label} ×${w.w}`).join(' · ')}` : ''}
                  </div>
                </div>
                <span className="rounded-full bg-white text-indigo-900 font-extrabold w-10 h-10 flex items-center justify-center shrink-0">▶</span>
              </button>
            )
          })}
        </div>
        <p className="text-center text-xs text-white/40 mt-8">עוד משחקים בדרך ✨</p>
      </div>

      {game && (
        <SetupSheet me={member} title={game.title} art={game.art()} onClose={() => setPicking(null)}
          onStart={(setup) => { setPicking(null); setPlaying({ id: game.id, setup, round: 0 }) }}
          extra={game.id === 'checkers' ? (
            <details className="mb-5">
              <summary className="text-sm text-white/70 cursor-pointer mb-2">⚙️ חוקי המשחק</summary>
              {toggle('mustCapture', 'חובת אכילה', 'אם אפשר לאכול – חייבים')}
              {toggle('menCaptureBack', 'אכילה גם אחורה', 'חייל רגיל יכול לאכול גם לאחור')}
              {toggle('flyingKings', 'מלך עף', 'מלך זז כמה משבצות שרוצה באלכסון')}
            </details>
          ) : undefined} />
      )}
    </div>
  )
}
