import { useState, type ReactNode } from 'react'
import { useStore } from '../store'
import type { Member } from '../types'
import type { Ship } from './ships'

/** Shared pieces of the games room: players, setup, the game frame, the result card, personal records. */

export type Level = 'easy' | 'medium' | 'hard'
export const LEVELS: { id: Level; label: string; icon: string }[] = [
  { id: 'easy', label: 'קל', icon: '🙂' },
  { id: 'medium', label: 'בינוני', icon: '😎' },
  { id: 'hard', label: 'קשה', icon: '🔥' },
]
export const levelLabel = (l: Level) => LEVELS.find((x) => x.id === l)!.label

export interface Player { name: string; emoji: string; ai?: Level; memberId?: string }
/** players[0] moves first. 'online' = each on their own phone (`rival` = the other member's id). */
export interface Setup { mode: 'ai' | 'two' | 'online' | 'solo'; level: Level; players: [Player, Player]; rival?: string; meFirst?: boolean }

/** A game between two phones, as the game screen needs it. */
export interface Online {
  moves: (number | string)[]
  me: 0 | 1
  status: 'invited' | 'playing' | 'over' | 'declined' | 'cancelled'
  winner?: 0 | 1 | null
  resigned?: string
  rules?: { mustCapture: boolean; flyingKings: boolean; menCaptureBack: boolean }
  send: (move: number | string) => void
  leave: () => void
  /** 🚢 both fleets in player order (null = not placed yet), and hiding mine */
  fleets?: [Ship[] | null, Ship[] | null]
  sendFleet?: (fleet: Ship[]) => void
  /** 🃏 card count, 🎲 shared cards / dice */
  level?: Level
  seed?: string
  /** 🎯🔤 each player's hidden code / written word, in player order (null = not yet), and hiding mine */
  secrets?: [string | null, string | null]
  sendSecret?: (secret: string) => void
  /** 🔁 shown on the result card: the score so far and "play again" */
  extra?: ReactNode
}

export const computer = (level: Level): Player => ({ name: 'המחשב', emoji: '🤖', ai: level })
export const asPlayer = (m: Member): Player => ({ name: m.name, emoji: m.emoji, memberId: m.id })

// ---------------- personal records (on this phone, per family member – never compared between siblings) ----------------

type Stat = { w: number; l: number; d: number }
type Stats = Record<string, Partial<Record<Level, Stat>>>
const statsKey = (memberId: string) => `games-stats-${memberId}`
export function readStats(memberId: string): Stats {
  try { return JSON.parse(localStorage.getItem(statsKey(memberId)) ?? '{}') } catch { return {} }
}
export function recordResult(memberId: string | undefined, game: string, level: Level, result: 'w' | 'l' | 'd') {
  if (!memberId) return
  const s = readStats(memberId)
  const g = (s[game] ??= {})
  const x = (g[level] ??= { w: 0, l: 0, d: 0 })
  x[result]++
  try { localStorage.setItem(statsKey(memberId), JSON.stringify(s)) } catch { /* ignore */ }
}

// ---------------- setup ----------------

type Mode = Setup['mode']
const MODE_INFO: Record<Mode, { icon: string; label: string }> = {
  ai: { icon: '🤖', label: 'נגד המחשב' },
  solo: { icon: '🧠', label: 'לבד' },
  two: { icon: '👥', label: 'שניים בטלפון אחד' },
  online: { icon: '📱', label: 'כל אחד בטלפון שלו' },
}

export function SetupSheet({ me, title, art, onStart, onClose, extra, modes = ['ai', 'two', 'online'], levelNames, levelTitle = 'רמה', levelIn = ['ai', 'solo'] }: {
  me: Member; title: string; art: ReactNode; onStart: (s: Setup) => void; onClose: () => void; extra?: ReactNode
  modes?: Mode[]; levelNames?: Partial<Record<Level, string>>; levelTitle?: string; levelIn?: Mode[]
}) {
  const { state } = useStore()
  const others = state.members.filter((m) => m.id !== me.id)
  const [mode, setMode] = useState<Mode>(() => {
    const saved = localStorage.getItem('games-mode') as Mode | null
    return saved && modes.includes(saved) ? saved : modes[0]
  })
  const [level, setLevel] = useState<Level>(() => (localStorage.getItem('games-level') as Level) || 'medium')
  const [meFirst, setMeFirst] = useState(true)
  const firstKid = others.find((m) => m.role !== 'parent')?.id ?? others[0]?.id ?? 'guest'
  const [rival, setRival] = useState<string>(() => (mode === 'online' ? firstKid : 'guest'))
  const online = mode === 'online'
  const pickMode = (m: Mode) => { setMode(m); if (m === 'online' && rival === 'guest') setRival(firstKid) }
  const start = () => {
    try { localStorage.setItem('games-mode', mode); localStorage.setItem('games-level', level) } catch { /* ignore */ }
    const rm = others.find((m) => m.id === rival)
    if (online && !rm) return
    const mine = asPlayer(me)
    if (mode === 'solo') { onStart({ mode, level, players: [mine, mine] }); return }
    const other = mode === 'ai' ? computer(level) : rm ? asPlayer(rm) : { name: 'אורח/ת', emoji: '🙂' }
    onStart({ mode, level, players: meFirst ? [mine, other] : [other, mine], rival: rm?.id, meFirst })
  }
  const chip = (on: boolean) => `rounded-2xl border-2 transition ${on ? 'border-white bg-white/20' : 'border-white/15 bg-white/5'}`
  const showLevel = levelIn.includes(mode)
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-[2rem] sm:rounded-[2rem] bg-gradient-to-b from-slate-900 to-indigo-950 text-white p-5 pb-8 shadow-2xl border border-white/10 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-5">
          <div className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 shadow-lg">{art}</div>
          <div className="flex-1 text-2xl font-extrabold">{title}</div>
          <button onClick={onClose} className="w-9 h-9 rounded-full bg-white/10" aria-label="סגירה">✕</button>
        </div>

        <div className="grid gap-2 mb-5" style={{ gridTemplateColumns: `repeat(${modes.length}, minmax(0, 1fr))` }}>
          {modes.map((m) => (
            <button key={m} onClick={() => pickMode(m)} className={`${chip(mode === m)} p-2.5 text-center`}>
              <div className="text-3xl mb-1">{MODE_INFO[m].icon}</div><div className="font-bold text-sm leading-tight">{MODE_INFO[m].label}</div>
            </button>
          ))}
        </div>

        {showLevel && (
          <>
            <div className="text-sm text-white/70 mb-2">{levelTitle}</div>
            <div className="grid grid-cols-3 gap-2 mb-5">
              {LEVELS.map((l) => (
                <button key={l.id} onClick={() => setLevel(l.id)} className={`${chip(level === l.id)} py-2.5`}>
                  <span className="text-xl">{l.icon}</span> <span className="font-semibold">{levelNames?.[l.id] ?? l.label}</span>
                </button>
              ))}
            </div>
          </>
        )}
        {(mode === 'two' || online) && (
          <>
            <div className="text-sm text-white/70 mb-2">{online ? 'את מי להזמין? (יקבל/תקבל הודעה בטלפון)' : 'עם מי משחקים?'}</div>
            <div className="flex flex-wrap gap-2 mb-5">
              {others.map((m) => (
                <button key={m.id} onClick={() => setRival(m.id)} className={`${chip(rival === m.id)} px-3 py-2 flex items-center gap-2`}>
                  <span className="text-xl">{m.emoji}</span><span className="font-semibold">{m.name}</span>
                </button>
              ))}
              {!online && (
                <button onClick={() => setRival('guest')} className={`${chip(rival === 'guest')} px-3 py-2 flex items-center gap-2`}>
                  <span className="text-xl">🙂</span><span className="font-semibold">אורח/ת</span>
                </button>
              )}
            </div>
          </>
        )}

        {mode !== 'solo' && (
          <>
            <div className="text-sm text-white/70 mb-2">מי מתחיל?</div>
            <div className="grid grid-cols-2 gap-2 mb-5">
              <button onClick={() => setMeFirst(true)} className={`${chip(meFirst)} py-2.5 font-semibold`}>{me.emoji} אני</button>
              <button onClick={() => setMeFirst(false)} className={`${chip(!meFirst)} py-2.5 font-semibold`}>
                {mode === 'ai' ? '🤖 המחשב' : `${others.find((m) => m.id === rival)?.emoji ?? '🙂'} ${others.find((m) => m.id === rival)?.name ?? 'האורח/ת'}`}
              </button>
            </div>
          </>
        )}
        {extra}
        <button onClick={start} disabled={online && rival === 'guest'} className="w-full disabled:opacity-40 rounded-2xl bg-gradient-to-l from-amber-400 to-orange-500 text-slate-900 font-extrabold text-lg py-3.5 shadow-lg shadow-orange-500/30 active:scale-[.98]">
          {online ? '📨 לשלוח הזמנה' : '▶ יאללה, מתחילים!'}
        </button>
      </div>
    </div>
  )
}

// ---------------- the game frame ----------------

export function GameFrame({ title, onBack, actions, children, felt }: { title: string; onBack: () => void; actions?: ReactNode; children: ReactNode; felt?: boolean }) {
  return (
    <div className={`fixed inset-0 z-40 overflow-y-auto text-white ${felt ? 'felt-table' : 'bg-[radial-gradient(ellipse_at_top,_#312e81_0%,_#1e1b4b_45%,_#0f172a_100%)]'}`}>
      <div className="max-w-xl mx-auto px-4 pt-4 pb-10 min-h-full flex flex-col">
        <div className="flex items-center gap-2 mb-4">
          <button onClick={onBack} className="rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold active:scale-95">→ למשחקים</button>
          <div className="flex-1 text-center font-extrabold text-lg">{title}</div>
          <div className="flex gap-1.5">{actions}</div>
        </div>
        {children}
      </div>
    </div>
  )
}

export const IconBtn = ({ onClick, label, disabled, children }: { onClick: () => void; label: string; disabled?: boolean; children: ReactNode }) => (
  <button onClick={onClick} disabled={disabled} aria-label={label} title={label}
    className="w-9 h-9 rounded-full bg-white/10 text-base active:scale-95 disabled:opacity-30">{children}</button>
)

/** The two players; the one whose turn it is glows. `token` = how their pieces look. */
export function PlayersBar({ players, turn, tokens, thinking, over, me }: { players: [Player, Player]; turn: 0 | 1; tokens: [ReactNode, ReactNode]; thinking?: boolean; over?: boolean; me?: 0 | 1 }) {
  return (
    <div className="grid grid-cols-2 gap-2 mb-4">
      {players.map((p, i) => {
        const on = !over && turn === i
        return (
          <div key={i} className={`rounded-2xl p-2.5 flex items-center gap-2 border transition-all duration-300 ${on ? 'bg-white/15 border-white/40 shadow-[0_0_24px_rgba(251,191,36,.35)]' : 'bg-white/5 border-white/10 opacity-70'}`}>
            <span className="text-2xl">{p.emoji}</span>
            <div className="flex-1 min-w-0">
              <div className="font-bold truncate text-sm">{p.name}{me === i ? ' (את/ה)' : ''}</div>
              <div className="text-[11px] text-white/70 h-4">{!on && p.ai ? `רמה ${levelLabel(p.ai)}` : on ? (p.ai && thinking ? <span className="thinking">חושב</span> : me !== undefined && me !== i ? 'משחק/ת…' : 'התור שלך') : ''}</div>
            </div>
            <span className="shrink-0">{tokens[i]}</span>
          </div>
        )
      })}
    </div>
  )
}

/** Win / lose / draw card over the board. */
export function ResultCard({ text, sub, emoji, celebrate, onAgain, onBack, extra }: { text: string; sub?: string; emoji: string; celebrate?: boolean; onAgain?: () => void; onBack: () => void; extra?: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-6 animate-[fadein_.3s_ease-out]">
      {celebrate && <Sparkles />}
      <div className="w-full max-w-xs rounded-[2rem] bg-gradient-to-b from-white to-amber-50 text-slate-900 p-6 text-center shadow-2xl animate-pop">
        <div className="text-6xl mb-2">{emoji}</div>
        <div className="text-2xl font-extrabold mb-1">{text}</div>
        {sub && <div className="text-sm text-slate-500 mb-4">{sub}</div>}
        {extra}
        <div className="grid gap-2 mt-4">
          {onAgain && <button onClick={onAgain} className="rounded-2xl bg-gradient-to-l from-indigo-600 to-violet-600 text-white font-bold py-3 active:scale-[.98]">🔁 עוד משחק</button>}
          <button onClick={onBack} className="rounded-2xl bg-slate-100 font-semibold py-2.5 active:scale-[.98]">למשחקים</button>
        </div>
      </div>
    </div>
  )
}

function Sparkles() {
  const bits = ['🎉', '⭐', '✨', '🏆', '🎊', '💛']
  const [pieces] = useState(() => Array.from({ length: 28 }, (_, i) => ({ i, left: Math.random() * 100, delay: Math.random() * 1.5, dur: 2.2 + Math.random() * 1.8, bit: bits[i % bits.length] })))
  return <>{pieces.map((p) => <span key={p.i} className="confetti text-2xl" style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }}>{p.bit}</span>)}</>
}

/** The text and emoji for the end of a game, from `me`'s point of view when only one human plays. */
export function resultText(setup: Setup, winner: 0 | 1 | null, online?: Online): { text: string; sub?: string; emoji: string; celebrate: boolean } {
  if (winner === null) return { text: 'תיקו!', sub: 'משחק צמוד 🤝', emoji: '🤝', celebrate: false }
  const w = setup.players[winner]
  if (online) {
    const other = setup.players[online.me === 0 ? 1 : 0]
    if (online.resigned) return online.resigned === other.memberId
      ? { text: 'ניצחת! 🏆', sub: `${other.name} ויתר/ה`, emoji: '🏆', celebrate: true }
      : { text: 'ויתרת הפעם', sub: 'אפשר להזמין שוב מתי שרוצים', emoji: '🏳️', celebrate: false }
    return winner === online.me
      ? { text: 'ניצחת! 🏆', sub: `ניצחת את ${other.name}`, emoji: '🏆', celebrate: true }
      : { text: `${other.name} ניצח/ה הפעם`, sub: 'משחק יפה! אולי משחק חוזר? 💪', emoji: '👏', celebrate: false }
  }
  if (setup.mode === 'ai') {
    return w.ai
      ? { text: 'המחשב ניצח הפעם', sub: 'עוד ניסיון? כל משחק מלמד משהו 💪', emoji: '🤖', celebrate: false }
      : { text: 'ניצחת! 🎉', sub: `ניצחת את המחשב ברמה ${levelLabel(setup.level)}`, emoji: '🏆', celebrate: true }
  }
  return { text: `${w.name} ניצח/ה!`, sub: 'משחק יפה לשניכם 👏', emoji: '🏆', celebrate: true }
}
