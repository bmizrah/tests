import { useEffect, useRef, useState } from 'react'
import { bestMove, replay } from './ttt'
import { GameFrame, IconBtn, PlayersBar, ResultCard, recordResult, resultText, type Online, type Setup } from './shell'

/** ❌⭕ Tic-tac-toe – marks are drawn with a stroke animation, the winning line is drawn across. */

export function XMark({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <path d="M24 24 L76 76 M76 24 L24 76" stroke="url(#ttt-x)" strokeWidth="15" strokeLinecap="round" className="draw" fill="none" />
      <defs><linearGradient id="ttt-x" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7dd3fc" /><stop offset="1" stopColor="#2563eb" /></linearGradient></defs>
    </svg>
  )
}
export function OMark({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <circle cx="50" cy="50" r="27" stroke="url(#ttt-o)" strokeWidth="14" fill="none" className="draw" strokeLinecap="round" />
      <defs><linearGradient id="ttt-o" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f9a8d4" /><stop offset="1" stopColor="#db2777" /></linearGradient></defs>
    </svg>
  )
}

export function TttGame({ setup, onBack, onAgain, online }: { setup: Setup; onBack: () => void; onAgain: () => void; online?: Online }) {
  const [localMoves, setLocalMoves] = useState<number[]>([])
  const moves = online ? (online.moves as number[]) : localMoves
  const rep = replay(moves) ?? replay([])!
  const [thinking, setThinking] = useState(false)
  const [showResult, setShowResult] = useState(false)
  const recorded = useRef(false)

  const turn = (moves.length % 2) as 0 | 1
  const over = (online?.status === 'over') || rep.over
  const winner: 0 | 1 | null = online?.status === 'over' && online.winner !== undefined ? online.winner : rep.winner
  const current = setup.players[turn]
  const humanTurn = !over && (online ? online.status === 'playing' && turn === online.me : !current.ai)

  const play = (i: number) => {
    if (rep.board[i] || over) return
    if (online) online.send(i)
    else setLocalMoves([...moves, i])
  }

  useEffect(() => {
    if (online || !current.ai || over) return
    setThinking(true)
    const t = setTimeout(() => { setThinking(false); play(bestMove(rep.board, (turn + 1) as 1 | 2, current.ai!)) }, 500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves.length])

  useEffect(() => {
    if (!over) return
    if (!recorded.current && setup.mode === 'ai') {
      recorded.current = true
      const human = setup.players.findIndex((p) => !p.ai)
      recordResult(setup.players[human].memberId, 'ttt', setup.level, winner === null ? 'd' : winner === human ? 'w' : 'l')
    }
    const t = setTimeout(() => setShowResult(true), 1000)
    return () => clearTimeout(t)
  }, [over, winner, setup])

  const undo = () => {
    const back = setup.mode === 'ai' ? (current.ai ? 1 : 2) : 1
    if (localMoves.length >= back) setLocalMoves(localMoves.slice(0, -back))
  }
  // The line across the winning three (in % of the board).
  const line = rep.win?.line
  const center = (i: number) => [(i % 3) * 33.33 + 16.67, Math.floor(i / 3) * 33.33 + 16.67]
  const res = showResult ? resultText(setup, winner, online) : null

  return (
    <GameFrame title="איקס-עיגול" onBack={onBack} actions={online
      ? <IconBtn label="לוותר" onClick={online.leave} disabled={over}>🏳️</IconBtn>
      : <>
        <IconBtn label="ביטול מהלך" onClick={undo} disabled={!localMoves.length || thinking || over}>↩️</IconBtn>
        <IconBtn label="משחק חדש" onClick={onAgain}>🔁</IconBtn>
      </>}>
      <PlayersBar players={setup.players} turn={turn} thinking={thinking} over={over} me={online?.me} tokens={[<XMark key={1} />, <OMark key={2} />]} />
      <div className="text-center text-sm text-white/80 h-6 mb-3">
        {over ? (winner !== null ? `${setup.players[winner].name} ניצח/ה! 🎉` : 'תיקו 🤝') : humanTurn ? (online || setup.mode === 'ai' ? 'התור שלך' : `התור של ${current.name}`) : online ? <span className="thinking">מחכים ל{current.name}</span> : ''}
      </div>
      <div className="flex-1 flex items-start justify-center">
        <div dir="ltr" className="relative w-full max-w-sm aspect-square rounded-[2rem] p-3 bg-white/[.06] border border-white/10 shadow-[0_30px_60px_-20px_rgba(0,0,0,.6)] backdrop-blur">
          <div className="grid grid-cols-3 grid-rows-3 gap-3 w-full h-full">
            {rep.board.map((v, i) => {
              const inWin = line?.includes(i)
              return (
                <button key={i} onClick={() => humanTurn && play(i)} disabled={!humanTurn || !!v} aria-label={`משבצת ${i + 1}`}
                  className={`rounded-2xl flex items-center justify-center transition ${v ? 'bg-white/10' : humanTurn ? 'bg-white/[.07] hover:bg-white/15 active:scale-95' : 'bg-white/[.05]'} ${inWin ? 'ring-2 ring-amber-300 bg-amber-300/15' : ''} ${rep.win && !inWin && v ? 'opacity-40' : ''}`}>
                  {v === 1 && <XMark className="w-[78%] h-[78%]" />}
                  {v === 2 && <OMark className="w-[78%] h-[78%]" />}
                </button>
              )
            })}
          </div>
          {line && (
            <svg viewBox="0 0 100 100" className="absolute inset-3 pointer-events-none" style={{ width: 'calc(100% - 1.5rem)', height: 'calc(100% - 1.5rem)' }}>
              <line x1={center(line[0])[0]} y1={center(line[0])[1]} x2={center(line[2])[0]} y2={center(line[2])[1]} stroke="#fde047" strokeWidth="3.5" strokeLinecap="round" className="draw-line" />
            </svg>
          )}
        </div>
      </div>
      {res && <ResultCard {...res} onAgain={online ? undefined : onAgain} onBack={onBack} extra={online?.extra} />}
    </GameFrame>
  )
}
