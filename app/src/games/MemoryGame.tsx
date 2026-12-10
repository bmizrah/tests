import { useEffect, useMemo, useRef, useState } from 'react'
import { COLS, deal, replay, type Card } from './memory'
import { GameFrame, IconBtn, ResultCard, resultText, type Online, type Setup } from './shell'

/**
 * 🃏 Memory – alone (fewest turns, personal best on this phone) or two players on one phone
 * (find a pair → play again; most pairs wins) – or each on their own phone.
 */

const bestKey = (memberId: string | undefined, level: string) => `memory-best-${memberId ?? 'guest'}-${level}`

export function MemoryGame(props: { setup: Setup; onBack: () => void; onAgain: () => void; online?: Online }) {
  return props.online ? <MemoryOnline setup={props.setup} online={props.online} onBack={props.onBack} /> : <MemoryLocal {...props} />
}

function MemoryLocal({ setup, onBack, onAgain }: { setup: Setup; onBack: () => void; onAgain: () => void }) {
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

// ---------------- 📱 each on their own phone ----------------

/** Memory between two phones: the deck comes from the match seed; every card turned over is a move. */
function MemoryOnline({ setup, online, onBack }: { setup: Setup; online: Online; onBack: () => void }) {
  const level = online.level ?? 'medium'
  const cards = useMemo(() => deal(level, online.seed), [level, online.seed])
  const moves = online.moves as number[]
  const rep = replay(cards, moves)
  // after a miss, both cards stay open for a moment on both phones
  const [peek, setPeek] = useState<[number, number] | null>(null)
  const seen = useRef(moves.length)
  const [showResult, setShowResult] = useState(false)
  useEffect(() => {
    const grew = moves.length > seen.current
    seen.current = moves.length
    if (!grew || !rep?.missed || moves.length % 2) return
    setPeek(rep.missed)
    const t = setTimeout(() => setPeek(null), 1400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves.length])
  const over = online.status === 'over' || !!rep?.over
  useEffect(() => {
    if (!over) return
    const t = setTimeout(() => setShowResult(true), 1000)
    return () => clearTimeout(t)
  }, [over])
  if (!rep) return null
  const myTurn = !over && online.status === 'playing' && rep.turn === online.me && !peek
  const flip = (i: number) => {
    if (!myTurn || rep.found.has(i) || rep.open === i) return
    online.send(i)
  }
  const winner = online.status === 'over' && online.winner !== undefined ? online.winner : rep.winner
  const res = showResult ? resultText(setup, winner, online) : null
  const current = setup.players[rep.turn]
  return (
    <GameFrame title="זיכרון" onBack={onBack} actions={<IconBtn label="לוותר" onClick={online.leave} disabled={over}>🏳️</IconBtn>}>
      <div className="grid grid-cols-2 gap-2 mb-3">
        {setup.players.map((p, i) => (
          <div key={i} className={`rounded-2xl p-2.5 flex items-center gap-2 border transition-all ${!over && rep.turn === i ? 'bg-white/15 border-amber-300/60 shadow-[0_0_24px_rgba(251,191,36,.3)]' : 'bg-white/5 border-white/10 opacity-70'}`}>
            <span className="text-2xl">{p.emoji}</span>
            <div className="flex-1 min-w-0"><div className="font-bold text-sm truncate">{p.name}{online.me === i ? ' (את/ה)' : ''}</div><div className="text-[11px] text-white/60">{!over && rep.turn === i ? (online.me === i ? 'התור שלך' : 'משחק/ת…') : ' '}</div></div>
            <span className="text-lg font-extrabold">{rep.pairs[i]}</span>
          </div>
        ))}
      </div>
      <div className={`text-center text-sm font-bold mb-3 rounded-full px-4 py-1.5 mx-auto ${myTurn ? 'bg-emerald-400 text-slate-900' : 'bg-white/10 text-white/80'}`}>
        {over ? '🏁 נגמר!' : peek ? '🙈 לא זוג…' : myTurn ? (rep.open === null ? '⭐ התור שלך – הפוך/הפכי קלף' : '👆 עוד קלף אחד') : <span className="thinking">⏳ {current.name} מחפש/ת</span>}
      </div>
      <Cards cards={cards} cols={COLS[level]} isUp={(i) => rep.found.has(i) || rep.open === i || !!peek?.includes(i)} by={(i) => rep.found.get(i)} players={setup.players} onFlip={flip} showBy />
      {res && <ResultCard {...res} onBack={onBack} extra={online.extra} />}
    </GameFrame>
  )
}

function Cards({ cards, cols, isUp, by, players, onFlip, showBy }: { cards: Card[]; cols: number; isUp: (i: number) => boolean; by: (i: number) => 0 | 1 | undefined; players: Setup['players']; onFlip: (i: number) => void; showBy?: boolean }) {
  return (
    <div className="flex-1 flex items-start justify-center">
      <div className="grid gap-2.5 w-full max-w-md" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {cards.map((card, i) => {
          const up = isUp(i)
          const who = by(i)
          return (
            <button key={card.id} onClick={() => onFlip(i)} aria-label={up ? card.face : 'קלף הפוך'} className="mem-card aspect-[3/4]">
              <span className={`mem-inner ${up ? 'mem-up' : ''}`}>
                <span className="mem-face mem-back" />
                <span className={`mem-face mem-front ${who !== undefined ? 'mem-found' : ''}`}>
                  <span className="text-[2.4rem] sm:text-5xl leading-none">{card.face}</span>
                  {showBy && who !== undefined && <span className="absolute bottom-1 left-1 text-sm">{players[who].emoji}</span>}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
