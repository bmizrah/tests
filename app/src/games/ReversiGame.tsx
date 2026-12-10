import { useEffect, useRef, useState } from 'react'
import { N, bestMove, flips, legalMoves, replay } from './reversi'
import { GameFrame, IconBtn, PlayersBar, ResultCard, recordResult, resultText, type Online, type Setup } from './shell'

/** ⚫⚪ Reversi – discs flip with a turn-over animation; legal squares are hinted; a player without a move passes. */

export function RDisc({ p, className = 'w-6 h-6' }: { p: 1 | 2; className?: string }) {
  return <span className={`inline-block rounded-full ${p === 1 ? 'rv-dark' : 'rv-light'} ${className}`} />
}

export function ReversiGame({ setup, onBack, onAgain, online }: { setup: Setup; onBack: () => void; onAgain: () => void; online?: Online }) {
  const [localMoves, setLocalMoves] = useState<number[]>([])
  const moves = online ? (online.moves as number[]) : localMoves
  const rep = replay(moves) ?? replay([])!
  const [thinking, setThinking] = useState(false)
  const [showResult, setShowResult] = useState(false)
  const recorded = useRef(false)

  const turnDisc = rep.turn
  const turn: 0 | 1 = turnDisc === 2 ? 1 : 0
  const over = (online?.status === 'over') || rep.over
  const winner: 0 | 1 | null = online?.status === 'over' && online.winner !== undefined ? online.winner : rep.winner
  const current = setup.players[turn]
  const humanTurn = !over && turnDisc !== null && (online ? online.status === 'playing' && turn === online.me : !current.ai)
  const legal = new Set(humanTurn && turnDisc ? legalMoves(rep.board, turnDisc) : [])
  const passed = moves.length > 0 && rep.passes[rep.passes.length - 1] && !over
  // What changed in the last move – for the flip animation.
  const prev = rep.boards[rep.boards.length - 2]
  const lastMove = moves[moves.length - 1]

  const play = (i: number) => {
    if (!turnDisc || !flips(rep.board, i, turnDisc).length || over) return
    if (online) online.send(i)
    else setLocalMoves([...moves, i])
  }

  useEffect(() => {
    if (online || !current.ai || over || !turnDisc) return
    setThinking(true)
    const t = setTimeout(() => { setThinking(false); const m = bestMove(rep.board, turnDisc, current.ai!); if (m !== null) play(m) }, 600)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves.length])

  useEffect(() => {
    if (!over) return
    if (!recorded.current && setup.mode === 'ai') {
      recorded.current = true
      const human = setup.players.findIndex((p) => !p.ai)
      recordResult(setup.players[human].memberId, 'reversi', setup.level, winner === null ? 'd' : winner === human ? 'w' : 'l')
    }
    const t = setTimeout(() => setShowResult(true), 1200)
    return () => clearTimeout(t)
  }, [over, winner, setup])

  const undo = () => {
    if (!localMoves.length) return
    // Against the computer: back to my last turn.
    let k = localMoves.length - 1
    if (setup.mode === 'ai') {
      const human = setup.players.findIndex((p) => !p.ai) + 1
      while (k > 0 && (replay(localMoves.slice(0, k))?.turn ?? 0) !== human) k--
    }
    setLocalMoves(localMoves.slice(0, k))
  }
  const res = showResult ? resultText(setup, winner, online) : null
  const [dark, light] = rep.score

  return (
    <GameFrame title="רברסי" onBack={onBack} actions={online
      ? <IconBtn label="לוותר" onClick={online.leave} disabled={over}>🏳️</IconBtn>
      : <>
        <IconBtn label="ביטול מהלך" onClick={undo} disabled={!localMoves.length || thinking || over}>↩️</IconBtn>
        <IconBtn label="משחק חדש" onClick={onAgain}>🔁</IconBtn>
      </>}>
      <PlayersBar players={setup.players} turn={turn} thinking={thinking} over={over} me={online?.me}
        tokens={[<span key={1} className="flex items-center gap-1 font-extrabold"><RDisc p={1} />{dark}</span>, <span key={2} className="flex items-center gap-1 font-extrabold"><RDisc p={2} />{light}</span>]} />
      <div className="text-center text-sm h-6 mb-3">
        {over ? <span className="text-white/90">{winner !== null ? `${setup.players[winner].name} ניצח/ה – ${Math.max(dark, light)} מול ${Math.min(dark, light)} 🎉` : `תיקו – ${dark} מול ${light}`}</span>
          : passed ? <span className="text-amber-300 font-bold">⏭️ ל{setup.players[turn === 0 ? 1 : 0].name} לא היה מהלך – התור עבר</span>
          : humanTurn ? <span className="text-white/80">{online || setup.mode === 'ai' ? 'התור שלך – הנקודות מראות לאן אפשר' : `התור של ${current.name}`}</span>
          : online ? <span className="thinking text-white/80">מחכים ל{current.name}</span> : ''}
      </div>

      <div dir="ltr" className="rv-frame mx-auto w-full max-w-md rounded-[1.4rem] p-[3%]">
        <div className="relative aspect-square rv-felt rounded-lg grid grid-cols-8 grid-rows-8 overflow-hidden">
          {rep.board.map((v, i) => {
            const was = prev?.[i]
            const flipped = !!v && !!was && was !== v
            const placed = i === lastMove
            return (
              <button key={i} onClick={() => humanTurn && play(i)} disabled={!legal.has(i)} aria-label={`${Math.floor(i / N) + 1},${(i % N) + 1}`}
                className="relative border border-black/25 flex items-center justify-center" style={{ perspective: '400px' }}>
                {legal.has(i) && <span className="w-[30%] h-[30%] rounded-full bg-white/25 ring-1 ring-white/40" />}
                {v !== 0 && (
                  <span key={`${i}-${v}`} className={`absolute inset-[9%] rounded-full ${v === 1 ? 'rv-dark' : 'rv-light'} ${flipped ? 'rv-flip' : placed ? 'animate-pop' : ''}`} />
                )}
                {placed && v !== 0 && <span className="absolute w-[14%] h-[14%] rounded-full bg-rose-500 shadow z-10" />}
              </button>
            )
          })}
          {/* the four guide dots */}
          {[[2, 2], [2, 6], [6, 2], [6, 6]].map(([r, c]) => (
            <span key={`${r}${c}`} className="absolute w-1.5 h-1.5 rounded-full bg-black/50 -translate-x-1/2 -translate-y-1/2 pointer-events-none" style={{ left: `${c * 12.5}%`, top: `${r * 12.5}%` }} />
          ))}
        </div>
      </div>
      {res && <ResultCard {...res} onAgain={online ? undefined : onAgain} onBack={onBack} extra={online?.extra} />}
    </GameFrame>
  )
}
