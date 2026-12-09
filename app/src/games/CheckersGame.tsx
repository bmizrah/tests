import { useEffect, useMemo, useRef, useState } from 'react'
import { N, applyMove, bestMove, count, legalMoves, startBoard, type Board, type Move, type Rules, type Side } from './checkers'
import { GameFrame, IconBtn, PlayersBar, ResultCard, recordResult, resultText, type Setup } from './shell'

/** ⚪🔴 Checkers – tap a piece, then where to go. Jumps are animated step by step. */

export function Man({ side, king, size = 'w-6 h-6' }: { side: Side; king?: boolean; size?: string }) {
  return (
    <span className={`${size} inline-flex items-center justify-center rounded-full ${side === 1 ? 'man-light' : 'man-dark'}`}>
      {king && <span className="king-crown">♛</span>}
    </span>
  )
}

export function CheckersArt() {
  return (
    <div dir="ltr" className="w-full h-full grid grid-cols-4 grid-rows-4 checkers-frame p-1">
      {Array.from({ length: 16 }, (_, i) => {
        const r = Math.floor(i / 4), c = i % 4
        const dark = (r + c) % 2 === 1
        return (
          <span key={i} className={`flex items-center justify-center ${dark ? 'sq-dark' : 'sq-light'}`}>
            {dark && r === 0 && <span className="w-[75%] aspect-square rounded-full man-dark" />}
            {dark && r === 3 && <span className="w-[75%] aspect-square rounded-full man-light" />}
            {dark && r === 2 && c === 1 && <span className="w-[75%] aspect-square rounded-full man-light flex items-center justify-center"><span className="king-crown text-[8px]">♛</span></span>}
          </span>
        )
      })}
    </div>
  )
}

const STEP_MS = 230
const sameSq = (a: [number, number], b: [number, number]) => a[0] === b[0] && a[1] === b[1]

export function CheckersGame({ setup, rules, onBack, onAgain }: { setup: Setup; rules: Rules; onBack: () => void; onAgain: () => void }) {
  const [board, setBoard] = useState<Board>(startBoard)
  const [side, setSide] = useState<Side>(1)
  const [history, setHistory] = useState<{ board: Board; side: Side; quiet: number }[]>([])
  const [quiet, setQuiet] = useState(0) // moves in a row with no capture and no man moving – for a draw
  const [sel, setSel] = useState<[number, number] | null>(null)
  const [anim, setAnim] = useState<{ id: number; r: number; c: number } | null>(null)
  const [fading, setFading] = useState<Set<number>>(new Set())
  const [last, setLast] = useState<{ from: [number, number]; to: [number, number] } | null>(null)
  const [thinking, setThinking] = useState(false)
  const [showResult, setShowResult] = useState(false)
  const busy = useRef(false)
  const recorded = useRef(false)

  const turn: 0 | 1 = side === 1 ? 0 : 1
  const current = setup.players[turn]
  const moves = useMemo(() => legalMoves(board, side, rules), [board, side, rules])
  const draw = quiet >= 40
  const over = !moves.length || draw
  const winner: 0 | 1 | null = draw ? null : !moves.length ? (turn === 0 ? 1 : 0) : null
  const humanTurn = !current.ai && !over && !anim
  const mustJump = rules.mustCapture && moves.some((m) => m.captured.length)
  const movable = new Set(humanTurn ? moves.map((m) => `${m.from[0]},${m.from[1]}`) : [])
  const targets = sel ? moves.filter((m) => sameSq(m.from, sel)) : []

  const play = async (m: Move) => {
    if (busy.current) return
    busy.current = true
    setSel(null)
    const piece = board[m.from[0]][m.from[1]]!
    for (const [r, c] of m.path) {
      setAnim({ id: piece.id, r, c })
      await new Promise((res) => setTimeout(res, STEP_MS))
    }
    if (m.captured.length) {
      setFading(new Set(m.captured.map(([r, c]) => board[r][c]!.id)))
      await new Promise((res) => setTimeout(res, 180))
    }
    setHistory((h) => [...h, { board, side, quiet }])
    setBoard(applyMove(board, m))
    setQuiet(m.captured.length || !piece.king ? 0 : quiet + 1)
    setSide((-side) as Side)
    setLast({ from: m.from, to: m.path[m.path.length - 1] })
    setAnim(null)
    setFading(new Set())
    busy.current = false
  }

  // The computer's move.
  useEffect(() => {
    if (!current.ai || over) return
    setThinking(true)
    const t = setTimeout(() => {
      const m = bestMove(board, side, rules, current.ai!)
      setThinking(false)
      if (m) void play(m)
    }, 500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, side])

  useEffect(() => {
    if (!over) return
    if (!recorded.current && setup.mode === 'ai') {
      recorded.current = true
      const human = setup.players.findIndex((p) => !p.ai)
      recordResult(setup.players[human].memberId, 'checkers', setup.level, winner === null ? 'd' : winner === human ? 'w' : 'l')
    }
    const t = setTimeout(() => setShowResult(true), 700)
    return () => clearTimeout(t)
  }, [over, winner, setup])

  const tap = (r: number, c: number) => {
    if (!humanTurn) return
    const t = targets.find((m) => sameSq(m.path[m.path.length - 1], [r, c]))
    if (t) { void play(t); return }
    if (movable.has(`${r},${c}`)) setSel(sel && sameSq(sel, [r, c]) ? null : [r, c])
    else setSel(null)
  }

  const undo = () => {
    const back = setup.mode === 'ai' ? (current.ai ? 1 : 2) : 1
    if (history.length < back || busy.current) return
    const h = history[history.length - back]
    setBoard(h.board); setSide(h.side); setQuiet(h.quiet)
    setHistory(history.slice(0, -back))
    setSel(null); setLast(null)
  }

  const pieces: { id: number; side: Side; king: boolean; r: number; c: number }[] = []
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const p = board[r][c]; if (p) pieces.push({ ...p, r, c }) }
  const res = showResult ? resultText(setup, winner) : null
  const status = over ? (draw ? 'תיקו – הרבה מהלכים בלי אכילה' : `${setup.players[winner!].name} ניצח/ה! 🎉`)
    : humanTurn ? (mustJump ? '⚠️ חובה לאכול!' : sel ? 'לאן? בחר/י משבצת מסומנת' : `${current.name}, בחר/י כלי`) : ''

  return (
    <GameFrame title="⚪ דמקה 🔴" onBack={onBack} actions={<>
      <IconBtn label="ביטול מהלך" onClick={undo} disabled={!history.length || thinking || !!anim || over}>↩️</IconBtn>
      <IconBtn label="משחק חדש" onClick={onAgain}>🔁</IconBtn>
    </>}>
      <PlayersBar players={setup.players} turn={turn} thinking={thinking} over={over}
        tokens={[<span key={1} className="text-xs font-bold flex items-center gap-1"><Man side={1} />{count(board, 1)}</span>, <span key={2} className="text-xs font-bold flex items-center gap-1"><Man side={-1} />{count(board, -1)}</span>]} />
      <div className={`text-center text-sm h-6 mb-2 ${mustJump && humanTurn ? 'text-amber-300 font-bold' : 'text-white/80'}`}>{status}</div>

      <div dir="ltr" className="checkers-frame mx-auto w-full max-w-md rounded-[1.4rem] p-[3.5%] select-none">
        <div className="relative aspect-square rounded-lg overflow-hidden shadow-[inset_0_0_0_2px_rgba(0,0,0,.35)]">
          {/* squares */}
          <div className="absolute inset-0 grid grid-cols-8 grid-rows-8">
            {Array.from({ length: N * N }, (_, i) => {
              const r = Math.floor(i / N), c = i % N
              const dark = (r + c) % 2 === 1
              const isTarget = targets.find((m) => sameSq(m.path[m.path.length - 1], [r, c]))
              const isLast = last && (sameSq(last.from, [r, c]) || sameSq(last.to, [r, c]))
              return (
                <button key={i} onClick={() => tap(r, c)} disabled={!dark} aria-label={`${r + 1},${c + 1}`}
                  className={`relative ${dark ? 'sq-dark' : 'sq-light'} ${isLast ? 'sq-last' : ''}`}>
                  {isTarget && <span className={`absolute inset-[30%] rounded-full ${isTarget.captured.length ? 'bg-rose-400/90 ring-4 ring-rose-300/50' : 'bg-emerald-300/80'} animate-pulse`} />}
                </button>
              )
            })}
          </div>
          {/* pieces (they slide between squares) */}
          {pieces.map((p) => {
            const at = anim?.id === p.id ? anim : p
            const selected = sel && sameSq(sel, [p.r, p.c])
            const canMove = movable.has(`${p.r},${p.c}`)
            return (
              <div key={p.id} className="absolute pointer-events-none" style={{
                width: '12.5%', height: '12.5%', left: `${at.c * 12.5}%`, top: `${at.r * 12.5}%`,
                transition: `left ${STEP_MS}ms ease-in-out, top ${STEP_MS}ms ease-in-out, opacity 180ms, transform 180ms`,
                opacity: fading.has(p.id) ? 0 : 1, transform: fading.has(p.id) ? 'scale(.4)' : 'none', zIndex: anim?.id === p.id ? 5 : 1,
              }}>
                <div className={`absolute inset-[9%] rounded-full flex items-center justify-center transition-transform duration-200 ${p.side === 1 ? 'man-light' : 'man-dark'}
                  ${selected ? 'scale-110 man-selected' : canMove && !sel ? 'man-can' : ''}`}>
                  {p.king && <span className="king-crown">♛</span>}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="text-center text-xs text-white/50 mt-3">
        {rules.mustCapture ? 'חובת אכילה' : 'אכילה לא חובה'} · {rules.flyingKings ? 'מלך עף' : 'מלך צעד אחד'} · {rules.menCaptureBack ? 'אכילה גם אחורה' : 'אכילה רק קדימה'}
      </div>
      {res && <ResultCard {...res} onAgain={onAgain} onBack={onBack} />}
    </GameFrame>
  )
}
