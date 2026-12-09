import { useEffect, useMemo, useRef, useState } from 'react'
import { N, bestMove, count, legalMoves, type Move, type Rules, type Side } from './checkers'
import { encodeMove, replayCheckers } from './matches'
import { GameFrame, IconBtn, PlayersBar, ResultCard, recordResult, resultText, type Online, type Setup } from './shell'

/**
 * ⚪🔴 Checkers – tap a piece, then where to go. The game is a list of moves; the board on screen catches up
 * one move at a time with an animation – my move, the computer's, or the one that just came from the other phone.
 */

/** A gold crown inlay for the king. */
function Crown() {
  return (
    <svg viewBox="0 0 24 24" className="w-[46%] h-[46%] drop-shadow-[0_1px_0_rgba(0,0,0,.45)]" aria-hidden>
      <defs>
        <linearGradient id="crown-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3b0" /><stop offset=".45" stopColor="#f5c542" /><stop offset="1" stopColor="#b7791f" />
        </linearGradient>
      </defs>
      <path d="M3 8.5 7.5 12 12 5l4.5 7L21 8.5 19 18H5L3 8.5Z" fill="url(#crown-gold)" stroke="#7c4a03" strokeWidth=".8" strokeLinejoin="round" />
      <rect x="5" y="18.6" width="14" height="2.4" rx="1" fill="url(#crown-gold)" stroke="#7c4a03" strokeWidth=".6" />
      <circle cx="12" cy="4.6" r="1.3" fill="#fff3b0" /><circle cx="3" cy="8.2" r="1.1" fill="#fff3b0" /><circle cx="21" cy="8.2" r="1.1" fill="#fff3b0" />
    </svg>
  )
}

/** One checker: a turned disc with grooves, gloss and a visible edge. A king is two discs stacked, with a gold crown on top. */
export function Piece({ side, king, className = '', abs }: { side: Side; king?: boolean; className?: string; abs?: boolean }) {
  const disc = `pc ${side === 1 ? 'pc-light' : 'pc-dark'}`
  return (
    <span className={`${abs ? 'absolute' : 'relative'} inline-block ${className}`}>
      {king && <span className={`${disc} absolute inset-0 translate-y-[10%]`} />}
      <span className={`${disc} absolute inset-0 flex items-center justify-center ${king ? '-translate-y-[10%]' : ''}`}>{king && <Crown />}</span>
    </span>
  )
}

export const Man = ({ side, king, size = 'w-6 h-6' }: { side: Side; king?: boolean; size?: string }) => <Piece side={side} king={king} className={size} />


const STEP_MS = 230
const sameSq = (a: [number, number], b: [number, number]) => a[0] === b[0] && a[1] === b[1]
const wait = (ms: number) => new Promise((res) => setTimeout(res, ms))

export function CheckersGame({ setup, rules: localRules, onBack, onAgain, online }: { setup: Setup; rules: Rules; onBack: () => void; onAgain: () => void; online?: Online }) {
  const rules = (online?.rules as Rules | undefined) ?? localRules
  const [localMoves, setLocalMoves] = useState<string[]>([])
  const moves = online ? (online.moves as string[]) : localMoves
  const rep = useMemo(() => replayCheckers(moves, rules), [moves, rules])
  // How many moves the board on screen shows – it catches up with an animation.
  const [shown, setShown] = useState(moves.length)
  const [anim, setAnim] = useState<{ id: number; r: number; c: number } | null>(null)
  const [fading, setFading] = useState<Set<number>>(new Set())
  const [sel, setSel] = useState<[number, number] | null>(null)
  const [thinking, setThinking] = useState(false)
  const [showResult, setShowResult] = useState(false)
  const animating = useRef(false)
  const recorded = useRef(false)

  const at = Math.min(shown, rep?.boards.length ? rep.boards.length - 1 : 0)
  const board = rep?.boards[at] ?? replayCheckers([], rules)!.board
  const side: Side = at % 2 === 0 ? 1 : -1
  const caughtUp = !!rep && shown >= moves.length && !anim
  const turn: 0 | 1 = side === 1 ? 0 : 1
  const current = setup.players[turn]
  const legal = useMemo(() => legalMoves(board, side, rules), [board, side, rules])
  const over = (online ? online.status === 'over' : false) || (!!rep?.over && caughtUp)
  const winner: 0 | 1 | null = online?.status === 'over' && online.winner !== undefined ? online.winner : rep?.over ? rep.winner : null
  const draw = over && winner === null
  const humanTurn = caughtUp && !over && (online ? online.status === 'playing' && turn === online.me : !current.ai)
  const mustJump = rules.mustCapture && legal.some((m) => m.captured.length)
  const movable = new Set(humanTurn ? legal.map((m) => `${m.from[0]},${m.from[1]}`) : [])
  const targets = sel ? legal.filter((m) => sameSq(m.from, sel)) : []

  // Catch up: animate the next move that isn't on screen yet (or jump back after an undo).
  useEffect(() => {
    if (!rep) return
    if (shown > moves.length) { setShown(moves.length); return }
    if (shown === moves.length || animating.current) return
    animating.current = true
    const m = rep.decoded[shown]
    const before = rep.boards[shown]
    void (async () => {
      const piece = before[m.from[0]][m.from[1]]!
      for (const [r, c] of m.path) { setAnim({ id: piece.id, r, c }); await wait(STEP_MS) }
      if (m.captured.length) { setFading(new Set(m.captured.map(([r, c]) => before[r][c]!.id))); await wait(180) }
      setShown((s) => s + 1)
      setAnim(null)
      setFading(new Set())
      animating.current = false
    })()
  }, [shown, moves.length, rep])

  const play = (m: Move) => {
    setSel(null)
    const code = encodeMove(m)
    if (online) online.send(code)
    else setLocalMoves([...moves, code])
  }

  // The computer's move.
  useEffect(() => {
    if (online || !caughtUp || !current.ai || over) return
    setThinking(true)
    const t = setTimeout(() => {
      const m = bestMove(board, side, rules, current.ai!)
      setThinking(false)
      if (m) play(m)
    }, 500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caughtUp, shown])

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
    if (t) { play(t); return }
    if (movable.has(`${r},${c}`)) setSel(sel && sameSq(sel, [r, c]) ? null : [r, c])
    else setSel(null)
  }

  const undo = () => {
    const back = setup.mode === 'ai' ? (current.ai ? 1 : 2) : 1
    if (localMoves.length < back || anim) return
    setLocalMoves(localMoves.slice(0, -back))
    setSel(null)
  }

  const pieces: { id: number; side: Side; king: boolean; r: number; c: number }[] = []
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const p = board[r][c]; if (p) pieces.push({ ...p, r, c }) }
  const lastMove = at > 0 ? rep?.decoded[at - 1] : undefined
  const last = lastMove && { from: lastMove.from, to: lastMove.path[lastMove.path.length - 1] }
  const res = showResult ? resultText(setup, winner, online) : null
  const status = over ? (online?.resigned ? `${setup.players.find((p) => p.memberId === online.resigned)?.name ?? ''} ויתר/ה` : draw ? 'תיקו' : `${setup.players[winner!].name} ניצח/ה! 🎉`)
    : humanTurn ? (mustJump ? '⚠️ חובה לאכול!' : sel ? 'לאן? בחר/י משבצת מסומנת' : online ? 'התור שלך – בחר/י כלי' : `${current.name}, בחר/י כלי`)
    : online && caughtUp ? <span className="thinking">מחכים ל{current.name}</span> : ''

  return (
    <GameFrame title="⚪ דמקה 🔴" onBack={onBack} actions={online
      ? <IconBtn label="לוותר" onClick={online.leave} disabled={over}>🏳️</IconBtn>
      : <>
        <IconBtn label="ביטול מהלך" onClick={undo} disabled={!localMoves.length || thinking || !!anim || over}>↩️</IconBtn>
        <IconBtn label="משחק חדש" onClick={onAgain}>🔁</IconBtn>
      </>}>
      <PlayersBar players={setup.players} turn={turn} thinking={thinking} over={over} me={online?.me}
        tokens={[<span key={1} className="text-xs font-bold flex items-center gap-1"><Man side={1} />{count(board, 1)}</span>, <span key={2} className="text-xs font-bold flex items-center gap-1"><Man side={-1} />{count(board, -1)}</span>]} />
      <div className={`text-center text-sm h-6 mb-2 ${mustJump && humanTurn ? 'text-amber-300 font-bold' : 'text-white/80'}`}>{status}</div>

      {/* The second player on a shared phone / the dark side online sees the board turned around. */}
      <div dir="ltr" className="checkers-frame mx-auto w-full max-w-md rounded-[1.4rem] p-[3.5%] select-none">
        <div className={`relative aspect-square rounded-lg overflow-hidden shadow-[inset_0_0_0_2px_rgba(0,0,0,.35)] ${online?.me === 1 ? 'rotate-180' : ''}`}>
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
          {pieces.map((p) => {
            const pos = anim?.id === p.id ? anim : p
            const selected = sel && sameSq(sel, [p.r, p.c])
            const canMove = movable.has(`${p.r},${p.c}`)
            return (
              <div key={p.id} className="absolute pointer-events-none" style={{
                width: '12.5%', height: '12.5%', left: `${pos.c * 12.5}%`, top: `${pos.r * 12.5}%`,
                transition: `left ${STEP_MS}ms ease-in-out, top ${STEP_MS}ms ease-in-out, opacity 180ms, transform 180ms`,
                opacity: fading.has(p.id) ? 0 : 1, transform: fading.has(p.id) ? 'scale(.4)' : 'none', zIndex: anim?.id === p.id ? 5 : 1,
              }}>
                <Piece side={p.side} king={p.king} abs className={`inset-[9%] transition-transform duration-200 ${selected ? 'scale-110 pc-sel' : canMove && !sel ? 'pc-can' : ''} ${online?.me === 1 ? 'rotate-180' : ''}`} />
              </div>
            )
          })}
        </div>
      </div>

      <div className="text-center text-xs text-white/50 mt-3">
        {rules.mustCapture ? 'חובת אכילה' : 'אכילה לא חובה'} · {rules.flyingKings ? 'מלך עף' : 'מלך צעד אחד'} · {rules.menCaptureBack ? 'המשך אכילה אחורה' : 'אכילה רק קדימה'}
      </div>
      {res && <ResultCard {...res} onAgain={online ? undefined : onAgain} onBack={onBack} />}
    </GameFrame>
  )
}
