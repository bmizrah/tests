import { useEffect, useMemo, useRef, useState } from 'react'
import { bestMove, inCheck, isWhite, kingSquare, legalMoves, moveCode, replay, sqName, type End, type Move } from './chess'
import { GameFrame, IconBtn, ResultCard, levelLabel, recordResult, resultText, type Online, type Setup } from './shell'

/**
 * ♟️ Chess – against the computer (3 levels), two on one phone, or each on their own phone.
 * Tap a piece → its moves light up → tap where. The board turns so your pieces are at the bottom.
 */

const GLYPH: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const END_TEXT: Record<End, string> = { mate: 'מט!', stalemate: 'פט – אין מהלכים, תיקו', fifty: '50 מהלכים בלי אכילה – תיקו', repeat: 'אותו מצב 3 פעמים – תיקו', material: 'לא נשאר מספיק כלים – תיקו' }
const PIECE_NAME: Record<string, string> = { q: 'מלכה', r: 'צריח', b: 'רץ', n: 'פרש' }

function Piece({ p, className = '' }: { p: string; className?: string }) {
  return <span className={`chess-piece ${isWhite(p) ? 'chess-w' : 'chess-b'} ${className}`}>{GLYPH[p.toLowerCase()]}{'︎'}</span>
}

export function ChessGame({ setup, onBack, onAgain, online }: { setup: Setup; onBack: () => void; onAgain: () => void; online?: Online }) {
  const ai = setup.mode === 'ai'
  const [localMoves, setLocalMoves] = useState<string[]>([])
  const moves = online ? (online.moves as string[]) : localMoves
  const rep = useMemo(() => replay(moves), [moves])
  const humanIdx: 0 | 1 = online ? online.me : ai ? (setup.players.findIndex((p) => !p.ai) as 0 | 1) : 0
  const [sel, setSel] = useState<number | null>(null)
  const [promo, setPromo] = useState<Move[] | null>(null)
  const [showResult, setShowResult] = useState(false)
  const recorded = useRef(false)

  const state = rep?.state
  const turn: 0 | 1 = state?.white === false ? 1 : 0 // player 0 = white
  const current = setup.players[turn]
  const over = online?.status === 'over' || !!rep?.over
  const winner: 0 | 1 | null = online?.status === 'over' && online.winner !== undefined ? online.winner : rep?.winner ?? null
  const humanTurn = !!state && !over && (online ? online.status === 'playing' && turn === online.me : !current.ai)
  const legal = useMemo(() => (state && humanTurn ? legalMoves(state) : []), [state, humanTurn])
  const flip = setup.mode === 'two' ? false : humanIdx === 1
  const last = rep?.played[rep.played.length - 1]
  const check = state ? inCheck(state) : false

  const send = (m: Move) => {
    setSel(null); setPromo(null)
    if (online) online.send(moveCode(m))
    else setLocalMoves([...moves, moveCode(m)])
  }
  const tap = (i: number) => {
    if (!humanTurn || !state) return
    if (sel !== null) {
      const ms = legal.filter((m) => m.from === sel && m.to === i)
      if (ms.length > 1) { setPromo(ms); return } // a pawn reaches the end – which piece?
      if (ms.length === 1) { send(ms[0]); return }
    }
    setSel(state.b[i] && isWhite(state.b[i]) === state.white && sel !== i ? i : null)
  }

  // the computer moves (after the screen shows that it's thinking)
  useEffect(() => {
    if (online || !state || over || !current.ai) return
    const t = setTimeout(() => {
      const m = bestMove(state, current.ai!)
      if (m) setLocalMoves((ms) => [...ms, moveCode(m)])
    }, 450)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves.length])

  useEffect(() => {
    if (!over) return
    if (!recorded.current && ai) { recorded.current = true; recordResult(setup.players[humanIdx].memberId, 'chess', setup.level, winner === null ? 'd' : winner === humanIdx ? 'w' : 'l') }
    const t = setTimeout(() => setShowResult(true), 1200)
    return () => clearTimeout(t)
  }, [over, winner, ai, humanIdx, setup])

  if (!state || !rep) return <GameFrame title="♟️ שחמט" onBack={onBack}><div className="text-center text-white/70">המשחק לא נטען</div></GameFrame>

  // pieces taken by each side
  const start: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 }
  const taken = (white: boolean) => { // pieces of this colour that are gone
    const out: string[] = []
    for (const t of ['q', 'r', 'b', 'n', 'p']) {
      const have = state.b.filter((p) => p && p.toLowerCase() === t && isWhite(p) === white).length
      for (let k = have; k < start[t]; k++) out.push(white ? t.toUpperCase() : t)
    }
    return out
  }
  const material = (white: boolean) => state.b.reduce((s, p) => s + (p && isWhite(p) === white ? VALUE[p.toLowerCase()] : 0), 0)
  const diff = material(true) - material(false)

  const targets = new Map<number, boolean>() // square → is a capture
  if (sel !== null) for (const m of legal) if (m.from === sel) targets.set(m.to, !!m.capture)
  const movable = new Set(legal.map((m) => m.from))
  const kingInCheck = check ? kingSquare(state.b, state.white) : -1

  let res = showResult ? resultText(setup, winner, online) : null
  if (res && rep.end && !online?.resigned) res = { ...res, sub: `${END_TEXT[rep.end]}${res.sub ? ' · ' + res.sub : ''}` }
  const actions = online ? <IconBtn label="לוותר" onClick={online.leave} disabled={over}>🏳️</IconBtn> : <>
    {ai && <IconBtn label="ביטול מהלך" disabled={moves.length < 2 || !humanTurn} onClick={() => { setLocalMoves(moves.slice(0, moves.length - 2)); setSel(null) }}>↩</IconBtn>}
    <IconBtn label="משחק חדש" onClick={onAgain}>🔁</IconBtn>
  </>

  const seat = (i: 0 | 1) => {
    const p = setup.players[i]
    const on = !over && turn === i
    const white = i === 0
    const lead = white ? diff : -diff
    return (
      <div className={`rounded-2xl px-2.5 py-1.5 flex items-center gap-2 border transition ${on ? 'bg-white/15 border-amber-300/60 shadow-[0_0_20px_rgba(251,191,36,.3)]' : 'bg-white/5 border-white/10'}`}>
        <span className="text-xl">{p.emoji}</span>
        <div className="min-w-0">
          <div className="font-bold text-sm truncate">{p.name}{online?.me === i ? ' (את/ה)' : ''} <span className="text-white/50 font-normal text-xs">{white ? 'לבנים' : 'שחורים'}{p.ai ? ` · ${levelLabel(p.ai)}` : ''}</span></div>
          <div className="flex items-center flex-wrap leading-none min-h-[16px]">
            {taken(!white).map((x, k) => <Piece key={k} p={x} className="text-[15px] -ml-0.5" />)}
            {lead > 0 && <span className="text-[11px] text-white/70 mr-1">+{lead}</span>}
          </div>
        </div>
        <div className="flex-1" />
        <div className="text-[11px] font-bold">{on ? (p.ai ? <span className="thinking">חושב</span> : check ? <span className="text-rose-300">שח!</span> : 'התור') : ''}</div>
      </div>
    )
  }
  const top: 0 | 1 = flip ? 0 : 1
  const rows = Array.from({ length: 8 }, (_, r) => (flip ? 7 - r : r))
  const cols = Array.from({ length: 8 }, (_, c) => (flip ? 7 - c : c))

  return (
    <GameFrame title="♟️ שחמט" onBack={onBack} actions={actions}>
      <div className="w-full max-w-md mx-auto flex flex-col gap-2.5">
        {seat(top)}
        <div className="chess-frame">
          <div dir="ltr" className="grid grid-cols-8 grid-rows-8 aspect-square w-full overflow-hidden rounded-md">
            {rows.map((r) => cols.map((c) => {
              const i = r * 8 + c
              const p = state.b[i]
              const light = (r + c) % 2 === 0
              const isLast = last && (last.from === i || last.to === i)
              const tgt = targets.get(i)
              return (
                <button key={i} onClick={() => tap(i)} aria-label={sqName(i)}
                  className={`relative flex items-center justify-center ${light ? 'chess-light' : 'chess-dark'} ${isLast ? 'chess-last' : ''} ${sel === i ? 'chess-sel' : ''} ${i === kingInCheck ? 'chess-check' : ''}`}>
                  {c === (flip ? 7 : 0) && <span className={`absolute top-0.5 left-1 text-[9px] font-bold ${light ? 'text-[#b58863]' : 'text-[#f0d9b5]'}`}>{8 - r}</span>}
                  {r === (flip ? 0 : 7) && <span className={`absolute bottom-0 right-1 text-[9px] font-bold ${light ? 'text-[#b58863]' : 'text-[#f0d9b5]'}`}>{'abcdefgh'[c]}</span>}
                  {p && <Piece p={p} className={`text-[min(10vw,46px)] ${humanTurn && movable.has(i) && sel === null ? 'chess-can' : ''} ${sel === i ? 'chess-lift' : ''} ${last?.to === i ? 'chess-arrive' : ''}`} />}
                  {tgt !== undefined && (tgt ? <span className="chess-capture" /> : <span className="chess-dot" />)}
                </button>
              )
            }))}
          </div>
        </div>
        {seat(top === 0 ? 1 : 0)}
        <div className="text-center text-sm h-5 text-white/80">
          {over ? '' : check && humanTurn ? <span className="text-rose-300 font-bold">⚠️ שח! צריך להציל את המלך</span>
            : humanTurn ? (sel === null ? `⭐ ${setup.mode === 'two' ? current.name + ', ' : ''}התור שלך – בחר/י כלי` : '👆 לאן? (נקודות על הלוח)')
            : current.ai ? <span className="thinking">🤖 המחשב חושב</span> : <span className="thinking">⏳ מחכים ל{current.name}</span>}
        </div>
        {rep.played.length > 0 && (
          <div dir="ltr" className="text-[11px] text-white/45 text-center truncate">
            {rep.played.slice(-6).map((m, k) => <span key={k} className="mx-1">{sqName(m.from)}→{sqName(m.to)}{m.promo ? '=' + m.promo.toUpperCase() : ''}</span>)}
          </div>
        )}
      </div>
      {promo && (
        <div className="fixed inset-0 z-[58] bg-black/60 flex items-center justify-center p-6" onClick={() => setPromo(null)}>
          <div className="rounded-3xl bg-slate-900 border border-white/15 p-4 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="font-bold mb-3">החייל הגיע לסוף! למה להפוך אותו?</div>
            <div className="flex gap-2">
              {promo.map((m) => (
                <button key={m.promo} onClick={() => send(m)} className="rounded-2xl bg-[#f0d9b5] w-16 h-20 flex flex-col items-center justify-center active:scale-95">
                  <Piece p={state.white ? m.promo!.toUpperCase() : m.promo!} className="text-4xl" />
                  <span className="text-[10px] text-slate-700 font-bold">{PIECE_NAME[m.promo!]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {res && <ResultCard {...res} onAgain={online ? undefined : onAgain} onBack={onBack} extra={online?.extra} />}
    </GameFrame>
  )
}
