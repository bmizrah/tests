import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { COLS, ROWS, bestMove, drop, emptyBoard, isFull, landingRow, winLine, type Board } from './fourRow'
import { GameFrame, IconBtn, PlayersBar, ResultCard, recordResult, resultText, type Setup } from './shell'

/** 🔴🟡 Four in a row – tap a column, the disc falls; four in a line wins. */

export function Disc({ p, size = 'w-6 h-6' }: { p: 1 | 2; size?: string }) {
  return <span className={`${size} inline-block rounded-full ${p === 1 ? 'disc-red' : 'disc-yellow'}`} />
}

export function FourRowArt() {
  const cells = [0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 1, 2, 0, 0, 1, 1, 2, 1, 2, 0, 2, 1, 1, 2, 1, 2, 1]
  return (
    <div dir="ltr" className="w-full h-full bg-gradient-to-br from-blue-500 to-blue-800 p-1.5 grid grid-cols-7 gap-[2px]">
      {cells.map((v, i) => <span key={i} className={`rounded-full aspect-square ${v === 1 ? 'disc-red' : v === 2 ? 'disc-yellow' : 'bg-blue-950/60'}`} />)}
    </div>
  )
}

export function FourRowGame({ setup, onBack, onAgain }: { setup: Setup; onBack: () => void; onAgain: () => void }) {
  const [board, setBoard] = useState<Board>(emptyBoard)
  const [history, setHistory] = useState<Board[]>([])
  const [last, setLast] = useState<[number, number] | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [thinking, setThinking] = useState(false)
  const [showResult, setShowResult] = useState(false)
  const recorded = useRef(false)

  const moves = board.flat().filter(Boolean).length
  const turn = (moves % 2) as 0 | 1
  const win = winLine(board)
  const over = !!win || isFull(board)
  const current = setup.players[turn]
  const humanTurn = !current.ai && !over

  const play = (col: number) => {
    const r = landingRow(board, col)
    if (r < 0 || over) return
    setHistory((h) => [...h, board])
    setBoard(drop(board, col, (turn + 1) as 1 | 2))
    setLast([r, col])
  }

  // The computer's move.
  useEffect(() => {
    if (!current.ai || over) return
    setThinking(true)
    const t = setTimeout(() => {
      const col = bestMove(board, (turn + 1) as 1 | 2, current.ai!)
      setThinking(false)
      play(col)
    }, 450)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board])

  // The end: a moment to see the winning line, then the card.
  useEffect(() => {
    if (!over) return
    const winner = win ? ((win.p - 1) as 0 | 1) : null
    if (!recorded.current && setup.mode === 'ai') {
      recorded.current = true
      const human = setup.players.findIndex((p) => !p.ai)
      recordResult(setup.players[human].memberId, 'fourRow', setup.level, winner === null ? 'd' : winner === human ? 'w' : 'l')
    }
    const t = setTimeout(() => setShowResult(true), 1100)
    return () => clearTimeout(t)
  }, [over, win, setup])

  const undo = () => {
    // Against the computer: take back my move and its answer.
    const back = setup.mode === 'ai' ? (current.ai ? 1 : 2) : 1
    if (history.length < back) return
    setBoard(history[history.length - back])
    setHistory(history.slice(0, -back))
    setLast(null)
  }
  const isWin = (r: number, c: number) => !!win?.cells.some(([wr, wc]) => wr === r && wc === c)
  const res = showResult ? resultText(setup, win ? ((win.p - 1) as 0 | 1) : null) : null

  return (
    <GameFrame title="🔴 ארבע בשורה 🟡" onBack={onBack} actions={<>
      <IconBtn label="ביטול מהלך" onClick={undo} disabled={!history.length || thinking || over}>↩️</IconBtn>
      <IconBtn label="משחק חדש" onClick={onAgain}>🔁</IconBtn>
    </>}>
      <PlayersBar players={setup.players} turn={turn} thinking={thinking} over={over} tokens={[<Disc key={1} p={1} />, <Disc key={2} p={2} />]} />

      <div className="text-center text-sm text-white/80 h-6 mb-2">
        {over ? (win ? `${setup.players[win.p - 1].name} ניצח/ה! 🎉` : 'הלוח מלא – תיקו') : humanTurn ? `${current.name}, בחר/י עמודה` : ''}
      </div>

      <div dir="ltr" className="relative mx-auto w-full max-w-md select-none">
        {/* the preview disc above the board */}
        <div className="grid grid-cols-7 px-[3%] mb-1 h-9">
          {Array.from({ length: COLS }, (_, c) => (
            <div key={c} className="flex items-end justify-center">
              {humanTurn && hover === c && landingRow(board, c) >= 0 && <Disc p={(turn + 1) as 1 | 2} size="w-[70%] aspect-square opacity-80 animate-bounce" />}
            </div>
          ))}
        </div>
        <div className="rounded-[1.6rem] p-[3%] bg-gradient-to-b from-blue-500 via-blue-600 to-blue-800 shadow-[0_20px_50px_-10px_rgba(37,99,235,.6),inset_0_2px_0_rgba(255,255,255,.25)]">
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {Array.from({ length: COLS }, (_, c) => (
              <button key={c} onClick={() => humanTurn && play(c)} onMouseEnter={() => setHover(c)} onMouseLeave={() => setHover(null)}
                disabled={!humanTurn || landingRow(board, c) < 0} aria-label={`עמודה ${c + 1}`}
                className={`grid gap-1.5 sm:gap-2 rounded-full transition ${humanTurn && hover === c ? 'bg-white/10' : ''}`} style={{ gridTemplateRows: `repeat(${ROWS}, 1fr)` }}>
                {Array.from({ length: ROWS }, (_, r) => {
                  const v = board[r][c]
                  const justDropped = last && last[0] === r && last[1] === c
                  return (
                    <span key={r} className="relative aspect-square rounded-full bg-[#0b1440] shadow-[inset_0_3px_6px_rgba(0,0,0,.6)] overflow-visible">
                      {v !== 0 && (
                        <span className={`absolute inset-0 rounded-full ${v === 1 ? 'disc-red' : 'disc-yellow'} ${justDropped ? 'disc-drop' : ''} ${win && !isWin(r, c) ? 'opacity-40' : ''} ${isWin(r, c) ? 'win-pulse' : ''}`}
                          style={justDropped ? ({ '--drop': `-${(r + 1) * 118}%` } as CSSProperties) : undefined} />
                      )}
                    </span>
                  )
                })}
              </button>
            ))}
          </div>
        </div>
        <div className="mx-auto w-[92%] h-3 rounded-b-2xl bg-blue-950/80" />
      </div>

      {over && !showResult && <div className="text-center mt-4 text-white/70 text-sm">…</div>}
      {res && <ResultCard {...res} onAgain={onAgain} onBack={onBack} />}
    </GameFrame>
  )
}
