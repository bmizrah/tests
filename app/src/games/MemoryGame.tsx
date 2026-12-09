import { useEffect, useRef, useState } from 'react'
import { COLS, deal, type Card } from './memory'
import { GameFrame, IconBtn, ResultCard, type Setup } from './shell'

/**
 * 🃏 Memory – alone (fewest turns, personal best on this phone) or two players on one phone
 * (find a pair → play again; most pairs wins).
 */

const bestKey = (memberId: string | undefined, level: string) => `memory-best-${memberId ?? 'guest'}-${level}`

export function MemoryGame({ setup, onBack, onAgain }: { setup: Setup; onBack: () => void; onAgain: () => void }) {
  const solo = setup.mode === 'solo'
  const [cards] = useState<Card[]>(() => deal(setup.level))
  const [open, setOpen] = useState<number[]>([]) // up to two face-up, not yet matched
  const [matched, setMatched] = useState<Map<number, 0 | 1>>(new Map()) // card index → who found it
  const [turns, setTurns] = useState(0)
  const [player, setPlayer] = useState<0 | 1>(0)
  const [startedAt] = useState(() => Date.now())
  const [secs, setSecs] = useState(0)
  const [showResult, setShowResult] = useState(false)
  const [best, setBest] = useState<{ turns: number; secs: number } | null>(() => {
    try { return JSON.parse(localStorage.getItem(bestKey(setup.players[0].memberId, setup.level)) ?? 'null') } catch { return null }
  })
  const newBest = useRef(false)
  const busy = useRef(false)
  const done = matched.size === cards.length

  useEffect(() => {
    if (done) return
    const t = setInterval(() => setSecs(Math.floor((Date.now() - startedAt) / 1000)), 1000)
    return () => clearInterval(t)
  }, [done, startedAt])

  useEffect(() => {
    if (!done) return
    if (solo && (!best || turns < best.turns || (turns === best.turns && secs < best.secs))) {
      const b = { turns, secs }
      newBest.current = true
      setBest(b)
      try { localStorage.setItem(bestKey(setup.players[0].memberId, setup.level), JSON.stringify(b)) } catch { /* ignore */ }
    }
    const t = setTimeout(() => setShowResult(true), 900)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done])

  const flip = (i: number) => {
    if (busy.current || open.includes(i) || matched.has(i) || done) return
    const next = [...open, i]
    setOpen(next)
    if (next.length < 2) return
    setTurns((t) => t + 1)
    const [a, b] = next
    busy.current = true
    if (cards[a].face === cards[b].face) {
      setTimeout(() => {
        setMatched((m) => new Map(m).set(a, player).set(b, player))
        setOpen([])
        busy.current = false
      }, 450)
    } else {
      setTimeout(() => {
        setOpen([])
        if (!solo) setPlayer((p) => (p === 0 ? 1 : 0))
        busy.current = false
      }, 1000)
    }
  }

  const pairsOf = (p: 0 | 1) => [...matched.values()].filter((x) => x === p).length / 2
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  const cols = COLS[setup.level]
  let res: { text: string; sub?: string; emoji: string; celebrate: boolean } | null = null
  if (showResult) {
    if (solo) res = { text: newBest.current ? 'שיא חדש! 🏆' : 'כל הכבוד! 🎉', sub: `${turns} תורות · ${mmss(secs)}${best && !newBest.current ? ` · השיא שלך: ${best.turns} תורות` : ''}`, emoji: newBest.current ? '🏆' : '🧠', celebrate: true }
    else {
      const [a, b] = [pairsOf(0), pairsOf(1)]
      res = a === b ? { text: 'תיקו!', sub: `${a} זוגות לכל אחד`, emoji: '🤝', celebrate: false }
        : { text: `${setup.players[a > b ? 0 : 1].name} ניצח/ה!`, sub: `${Math.max(a, b)} זוגות מול ${Math.min(a, b)}`, emoji: '🏆', celebrate: true }
    }
  }

  return (
    <GameFrame title="זיכרון" onBack={onBack} actions={<IconBtn label="משחק חדש" onClick={onAgain}>🔁</IconBtn>}>
      {solo ? (
        <div className="grid grid-cols-3 gap-2 mb-4 text-center">
          <div className="rounded-2xl bg-white/10 py-2"><div className="text-xl font-extrabold">{turns}</div><div className="text-[11px] text-white/60">תורות</div></div>
          <div className="rounded-2xl bg-white/10 py-2"><div className="text-xl font-extrabold">{mmss(secs)}</div><div className="text-[11px] text-white/60">זמן</div></div>
          <div className="rounded-2xl bg-white/10 py-2"><div className="text-xl font-extrabold">{best ? best.turns : '–'}</div><div className="text-[11px] text-white/60">השיא שלך</div></div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 mb-4">
          {setup.players.map((p, i) => (
            <div key={i} className={`rounded-2xl p-2.5 flex items-center gap-2 border transition-all ${!done && player === i ? 'bg-white/15 border-amber-300/60 shadow-[0_0_24px_rgba(251,191,36,.3)]' : 'bg-white/5 border-white/10 opacity-70'}`}>
              <span className="text-2xl">{p.emoji}</span>
              <div className="flex-1 min-w-0"><div className="font-bold text-sm truncate">{p.name}</div><div className="text-[11px] text-white/60">{!done && player === i ? 'התור שלך' : ' '}</div></div>
              <span className="text-lg font-extrabold">{pairsOf(i as 0 | 1)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="flex-1 flex items-start justify-center">
        <div className="grid gap-2.5 w-full max-w-md" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {cards.map((card, i) => {
            const up = open.includes(i) || matched.has(i)
            const by = matched.get(i)
            return (
              <button key={card.id} onClick={() => flip(i)} aria-label={up ? card.face : 'קלף הפוך'} className="mem-card aspect-[3/4]">
                <span className={`mem-inner ${up ? 'mem-up' : ''}`}>
                  <span className="mem-face mem-back" />
                  <span className={`mem-face mem-front ${matched.has(i) ? 'mem-found' : ''}`}>
                    <span className="text-[2.4rem] sm:text-5xl leading-none">{card.face}</span>
                    {!solo && by !== undefined && <span className="absolute bottom-1 left-1 text-sm">{setup.players[by].emoji}</span>}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
      {res && <ResultCard {...res} onAgain={onAgain} onBack={onBack} />}
    </GameFrame>
  )
}
