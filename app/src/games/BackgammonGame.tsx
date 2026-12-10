import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { applyStep, bestTurn, diceList, legalSteps, pips, replay, turnCode, type From, type Pos, type Side, type Step, type To } from './backgammon'
import { randomSeed } from './rng'
import { clack, diceRoll, setSoundOn, soundOn, unlock } from './sfx'
import { GameFrame, IconBtn, ResultCard, levelLabel, recordResult, resultText, type Online, type Setup } from './shell'

/**
 * 🎲 Backgammon (שש בש) – against the computer, two on one phone, or each on their own phone.
 * Tap a checker, then where it goes; "✅ סיום תור" sends the turn (↩ takes it back before that).
 * The board is drawn from the viewer's side: your home is bottom right, you move counter-clockwise.
 */

const W = 1380, H = 1100, BAR_X = 600, RIGHT_X = 690, TRAY_X = 1290

/** Where a point (in the viewer's numbering 0..23) is drawn. */
function place(d: number) {
  if (d >= 18) return { x: RIGHT_X + (d - 18) * 100, top: true }
  if (d >= 12) return { x: (d - 12) * 100, top: true }
  if (d >= 6) return { x: (11 - d) * 100, top: false }
  return { x: RIGHT_X + (5 - d) * 100, top: false }
}

function Die({ n, used, rolling, delay = 0 }: { n: number; used?: boolean; rolling?: boolean; delay?: number }) {
  const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
  return (
    <span className={`bg-die ${used ? 'bg-die-used' : ''} ${rolling ? 'bg-die-roll' : ''}`} style={{ animationDelay: `${delay}ms` }}>
      {Array.from({ length: 9 }, (_, i) => <span key={i} className={PIPS[n].includes(i) ? 'bg-pip' : ''} />)}
    </span>
  )
}

function Board({ pos, viewer, sources, selected, targets, onPoint, onBar, onTray, lastTo }: {
  pos: Pos; viewer: Side; sources: Set<From>; selected: From | null; targets: Set<To>
  onPoint: (i: number) => void; onBar: () => void; onTray: () => void; lastTo: Set<number>
}) {
  const actual = (d: number) => (viewer === 0 ? d : 23 - d)
  const sideOf = (v: number): Side => (v > 0 ? 0 : 1)
  const them: Side = viewer === 0 ? 1 : 0
  const checker = (key: string, cx: number, cy: number, side: Side, opts: { ring?: 'src' | 'sel'; ghost?: boolean; label?: number; fresh?: boolean } = {}) => (
    <g key={key} className={opts.fresh ? 'bg-fresh' : undefined} style={{ transformOrigin: `${cx}px ${cy}px` }}>
      {!opts.ghost && <ellipse cx={cx + 4} cy={cy + 8} rx="44" ry="40" fill="rgba(0,0,0,.35)" />}
      <circle cx={cx} cy={cy} r="45" fill={opts.ghost ? 'rgba(74,222,128,.35)' : `url(#bg-${side === 0 ? 'ivory' : 'ruby'})`} stroke={opts.ghost ? '#4ade80' : side === 0 ? '#9a8458' : '#2a0a0a'} strokeWidth={opts.ghost ? 5 : 3} strokeDasharray={opts.ghost ? '12 8' : undefined} />
      {!opts.ghost && <>
        <circle cx={cx} cy={cy} r="31" fill="none" stroke={side === 0 ? 'rgba(120,95,50,.45)' : 'rgba(0,0,0,.45)'} strokeWidth="3" />
        <circle cx={cx} cy={cy} r="17" fill="none" stroke={side === 0 ? 'rgba(120,95,50,.3)' : 'rgba(0,0,0,.35)'} strokeWidth="2.5" />
        <ellipse cx={cx - 14} cy={cy - 18} rx="14" ry="8" fill="rgba(255,255,255,.45)" />
      </>}
      {opts.ring && <circle cx={cx} cy={cy} r="49" fill="none" stroke={opts.ring === 'sel' ? '#fff' : '#fde047'} strokeWidth={opts.ring === 'sel' ? 8 : 6} className={opts.ring === 'src' ? 'bg-glow' : undefined} />}
      {opts.label !== undefined && <text x={cx} y={cy + 13} textAnchor="middle" fontSize="38" fontWeight="900" fill={side === 0 ? '#3f2d12' : '#fde68a'}>{opts.label}</text>}
    </g>
  )
  const items: ReactElement[] = []
  for (let d = 0; d < 24; d++) {
    const i = actual(d)
    const v = pos.pts[i]
    const n = Math.abs(v)
    const { x, top } = place(d)
    const cx = x + 50
    const step = n > 5 ? 400 / (n - 1) : 100
    const isTarget = targets.has(i)
    for (let k = 0; k < n; k++) {
      const cy = top ? 50 + k * step : H - 50 - k * step
      const isTop = k === n - 1
      items.push(checker(`p${i}-${k}`, cx, cy, sideOf(v), {
        ring: isTop && selected === i ? 'sel' : isTop && sources.has(i) && selected === null ? 'src' : undefined,
        label: isTop && n > 5 ? n : undefined, fresh: isTop && lastTo.has(i),
      }))
    }
    if (isTarget) {
      const k = sideOf(v) === viewer || !n ? n : 0 // a hit lands on the blot
      const cy = top ? 50 + Math.min(k, 4) * 100 : H - 50 - Math.min(k, 4) * 100
      items.push(checker(`t${i}`, cx, cy, viewer, { ghost: true }))
    }
  }
  // the bar: mine in the bottom half, theirs in the top
  for (const s of [viewer, them] as Side[]) {
    for (let k = 0; k < pos.bar[s]; k++) {
      const cy = s === viewer ? H / 2 + 60 + k * 70 : H / 2 - 60 - k * 70
      items.push(checker(`bar${s}-${k}`, BAR_X + 45, cy, s, { ring: s === viewer && k === pos.bar[s] - 1 ? (selected === 'bar' ? 'sel' : sources.has('bar') ? 'src' : undefined) : undefined }))
    }
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block rounded-xl bg-board select-none">
      <defs>
        <radialGradient id="bg-ivory" cx=".38" cy=".32" r=".8"><stop offset="0" stopColor="#fffdf5" /><stop offset=".55" stopColor="#f1e4c6" /><stop offset="1" stopColor="#bfa478" /></radialGradient>
        <radialGradient id="bg-ruby" cx=".38" cy=".32" r=".8"><stop offset="0" stopColor="#7f1d1d" /><stop offset=".5" stopColor="#450a0a" /><stop offset="1" stopColor="#1c0505" /></radialGradient>
        <linearGradient id="bg-felt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#14532d" /><stop offset=".5" stopColor="#166534" /><stop offset="1" stopColor="#14532d" /></linearGradient>
        <linearGradient id="bg-tri-a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fef3c7" /><stop offset="1" stopColor="#d6b97a" /></linearGradient>
        <linearGradient id="bg-tri-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b91c1c" /><stop offset="1" stopColor="#7f1d1d" /></linearGradient>
        <linearGradient id="bg-wood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#5b3412" /><stop offset=".5" stopColor="#7c4a1e" /><stop offset="1" stopColor="#5b3412" /></linearGradient>
      </defs>
      <rect x="0" y="0" width={BAR_X} height={H} fill="url(#bg-felt)" />
      <rect x={RIGHT_X} y="0" width={TRAY_X - RIGHT_X} height={H} fill="url(#bg-felt)" />
      {Array.from({ length: 24 }, (_, d) => {
        const { x, top } = place(d)
        const fill = (d % 2 === 0) === top ? 'url(#bg-tri-a)' : 'url(#bg-tri-b)'
        const pts = top ? `${x + 5},0 ${x + 95},0 ${x + 50},440` : `${x + 5},${H} ${x + 95},${H} ${x + 50},${H - 440}`
        const t = targets.has(actual(d))
        return <polygon key={d} points={pts} fill={fill} stroke={t ? '#4ade80' : 'rgba(0,0,0,.25)'} strokeWidth={t ? 6 : 2} />
      })}
      <rect x={BAR_X} y="0" width={RIGHT_X - BAR_X} height={H} fill="url(#bg-wood)" />
      <rect x={TRAY_X} y="0" width={W - TRAY_X} height={H} fill="#3b2410" />
      <rect x={TRAY_X + 8} y={H / 2 + 10} width={W - TRAY_X - 16} height={H / 2 - 20} rx="12" fill={targets.has('off') ? 'rgba(74,222,128,.35)' : 'rgba(0,0,0,.35)'} stroke={targets.has('off') ? '#4ade80' : 'none'} strokeWidth="5" />
      <rect x={TRAY_X + 8} y="10" width={W - TRAY_X - 16} height={H / 2 - 20} rx="12" fill="rgba(0,0,0,.35)" />
      {([viewer, them] as Side[]).map((s) => Array.from({ length: pos.off[s] }, (_, k) => (
        <rect key={`off${s}${k}`} x={TRAY_X + 14} width={W - TRAY_X - 28} height="22" rx="6" y={s === viewer ? H - 40 - k * 30 : 18 + k * 30}
          fill={s === 0 ? '#efe2c2' : '#5f1313'} stroke={s === 0 ? '#9a8458' : '#1c0505'} strokeWidth="2" />
      )))}
      {items}
      {/* tap areas */}
      {Array.from({ length: 24 }, (_, d) => {
        const { x, top } = place(d)
        return <rect key={`hit${d}`} x={x} y={top ? 0 : H / 2} width="100" height={H / 2} fill="transparent" onClick={() => onPoint(actual(d))} />
      })}
      <rect x={BAR_X} y="0" width={RIGHT_X - BAR_X} height={H} fill="transparent" onClick={onBar} />
      <rect x={TRAY_X} y={H / 2} width={W - TRAY_X} height={H / 2} fill="transparent" onClick={onTray} />
      {/* point numbers from the viewer's side */}
      {[0, 5, 6, 11, 12, 17, 18, 23].map((d) => { const { x, top } = place(d); return <text key={`n${d}`} x={x + 50} y={top ? 470 : H - 450} textAnchor="middle" fontSize="26" fill="rgba(255,255,255,.35)">{d + 1}</text> })}
    </svg>
  )
}

export function BackgammonGame({ setup, onBack, onAgain, online }: { setup: Setup; onBack: () => void; onAgain: () => void; online?: Online }) {
  const ai = setup.mode === 'ai'
  const [localSeed] = useState(randomSeed)
  const seed = online ? online.seed ?? 'x' : localSeed
  const [localMoves, setLocalMoves] = useState<string[]>([])
  const moves = online ? (online.moves as string[]) : localMoves
  const rep = useMemo(() => replay(seed, moves), [seed, moves])
  const humanIdx: Side = online ? online.me : ai ? (setup.players.findIndex((p) => !p.ai) as Side) : 0
  const viewer: Side = humanIdx
  const [pending, setPending] = useState<Step[]>([])
  const [selected, setSelected] = useState<From | null>(null)
  const [rolled, setRolled] = useState(-1) // the turn number whose dice I've rolled
  const [anim, setAnim] = useState<{ from: Pos; p: Side; steps: Step[]; k: number; n: number } | null>(null)
  const [showResult, setShowResult] = useState(false)
  const [sound, setSound] = useState(soundOn)
  const recorded = useRef(false)
  const seen = useRef(moves.length)

  const over = online?.status === 'over' || !!rep?.over
  const winner: Side | null = online?.status === 'over' && online.winner !== undefined ? online.winner : rep?.winner ?? null
  const turn: Side = rep?.turn ?? 0
  const current = setup.players[turn]
  const humanTurn = !!rep && !over && !anim && (online ? online.status === 'playing' && turn === online.me : !current.ai)

  // the other side's turn plays out checker by checker
  useEffect(() => {
    if (!rep) return
    const grew = moves.length > seen.current
    seen.current = moves.length
    if (!grew || setup.mode === 'two') return
    const last = [...rep.log].reverse().find((l) => l.steps)
    if (!last?.steps) return
    const byOther = online ? last.p !== online.me : !!setup.players[last.p].ai
    if (!byOther) return
    setAnim({ from: rep.positions[rep.positions.length - 2], p: last.p, steps: last.steps, k: 0, n: moves.length })
    diceRoll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves.length])
  useEffect(() => {
    if (!anim) return
    const t = setTimeout(() => {
      if (anim.k < anim.steps.length) clack()
      setAnim((a) => (!a || a.n !== anim.n ? a : a.k >= a.steps.length ? null : { ...a, k: a.k + 1 }))
    }, anim.k === 0 ? 950 : 420)
    return () => clearTimeout(t)
  }, [anim])

  // the computer plays
  useEffect(() => {
    if (online || !rep || over || !current.ai || anim) return
    const t = setTimeout(() => setLocalMoves((ms) => [...ms, turnCode(bestTurn(rep.pos, turn, rep.dice, current.ai!))]), 900)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves.length, !!anim])

  useEffect(() => {
    if (!over) return
    if (!recorded.current && ai) { recorded.current = true; recordResult(setup.players[humanIdx].memberId, 'backgammon', setup.level, winner === humanIdx ? 'w' : 'l') }
    const t = setTimeout(() => setShowResult(true), 1200)
    return () => clearTimeout(t)
  }, [over, winner, ai, humanIdx, setup])

  if (!rep) return <GameFrame title="🎲 שש בש" onBack={onBack}><div className="text-center text-white/70">המשחק לא נטען</div></GameFrame>

  // what's on the board now
  const startDice = diceList(rep.dice)
  let pos = rep.pos
  let dice = startDice
  let lastTo = new Set<number>()
  if (anim) {
    pos = anim.from
    for (const s of anim.steps.slice(0, anim.k)) pos = applyStep(pos, anim.p, s)
    lastTo = new Set(anim.steps.slice(0, anim.k).map((s) => s.to).filter((x): x is number => typeof x === 'number'))
  } else {
    for (const s of pending) { pos = applyStep(pos, turn, s); dice = without(dice, s.die) }
  }
  const myRoll = humanTurn && rolled === rep.turnNo
  const legal = myRoll ? legalSteps(pos, turn, dice, startDice) : []
  const sources = new Set<From>(legal.map((s) => s.from))
  const fromSel = selected === null ? [] : legal.filter((s) => s.from === selected).sort((a, b) => a.die - b.die)
  const targets = new Set<To>(fromSel.map((s) => s.to))
  // two on one phone: the board turns to whoever plays
  const view: Side = setup.mode === 'two' ? turn : viewer
  const done = myRoll && pending.length > 0 && !legal.length

  const pick = (from: From) => {
    if (!myRoll) return
    if (selected !== null) {
      const s = fromSel.find((x) => x.to === from)
      if (s) { play(s); return }
    }
    setSelected(sources.has(from) && selected !== from ? from : null)
  }
  const play = (s: Step) => { clack(); setPending([...pending, s]); setSelected(null) }
  const send = () => {
    const code = turnCode(pending)
    setPending([]); setSelected(null)
    if (online) online.send(code)
    else setLocalMoves([...moves, code])
  }

  // what happened lately (passes)
  const lastLog = rep.log[rep.log.length - 1]
  const passNote = rep.log.slice(-2).filter((l) => !l.steps).map((l) => `${setup.players[l.p].name} לא יכול/ה לזוז עם ${l.dice[0]}–${l.dice[1]} – התור עבר`)
  const res = showResult ? resultText(setup, winner, online) : null
  const actions = <>
    <IconBtn label={sound ? 'בלי צלילים' : 'עם צלילים'} onClick={() => { setSoundOn(!sound); setSound(!sound); if (!sound) unlock() }}>{sound ? '🔊' : '🔇'}</IconBtn>
    {online ? <IconBtn label="לוותר" onClick={online.leave} disabled={over}>🏳️</IconBtn> : <IconBtn label="משחק חדש" onClick={onAgain}>🔁</IconBtn>}
  </>
  const showDice = !over && (anim || !humanTurn || myRoll)
  const diceShown = anim ? rep.log.filter((l) => l.steps).slice(-1)[0]?.dice ?? rep.dice : rep.dice
  const usedCount = anim ? anim.k : startDice.length - dice.length

  return (
    <GameFrame title="🎲 שש בש" onBack={onBack} actions={actions}>
      <div className="w-full max-w-xl mx-auto flex flex-col gap-2.5">
        <div className="grid grid-cols-2 gap-2">
          {setup.players.map((p, i) => {
            const on = !over && turn === i && !anim
            return (
              <div key={i} className={`rounded-2xl p-2 flex items-center gap-2 border transition ${on ? 'bg-white/15 border-amber-300/60 shadow-[0_0_20px_rgba(251,191,36,.3)]' : 'bg-white/5 border-white/10 opacity-75'}`}>
                <span className={`w-5 h-5 rounded-full shrink-0 ${i === 0 ? 'bg-[radial-gradient(circle_at_35%_30%,#fffdf5,#bfa478)]' : 'bg-[radial-gradient(circle_at_35%_30%,#7f1d1d,#1c0505)]'} ring-1 ring-black/40`} />
                <span className="text-xl">{p.emoji}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm truncate">{p.name}{(online ? online.me : -1) === i ? ' (את/ה)' : ''}</div>
                  <div className="text-[11px] text-white/60">{p.ai && !on ? `רמה ${levelLabel(p.ai)} · ` : ''}נשאר: {pips(pos, i as Side)} · בחוץ {pos.off[i]}/15</div>
                </div>
              </div>
            )
          })}
        </div>

        <div className="relative">
          <Board pos={pos} viewer={view} sources={selected === null ? sources : new Set()} selected={selected} targets={targets}
            onPoint={(i) => pick(i)} onBar={() => pick('bar')} onTray={() => { const s = fromSel.find((x) => x.to === 'off'); if (s) play(s) }} lastTo={lastTo} />
          {showDice && (
            <div className="absolute top-1/2 -translate-y-1/2 flex gap-1.5 pointer-events-none" style={{ left: `${((RIGHT_X + 300) / W) * 100}%`, transform: 'translate(-50%, -50%)' }}>
              {diceList(diceShown).map((n, i) => <Die key={`${rep.turnNo}-${i}-${anim?.n ?? ''}`} n={n} used={i < usedCount} rolling={!!anim || humanTurn} delay={i * 60} />)}
            </div>
          )}
          {humanTurn && !myRoll && (
            <button onClick={() => { unlock(); diceRoll(); setRolled(rep.turnNo) }} className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-2xl bg-gradient-to-b from-amber-300 to-orange-500 text-slate-900 font-extrabold px-5 py-2.5 shadow-xl shadow-black/40 active:scale-95 animate-pop"
              style={{ left: `${((RIGHT_X + 300) / W) * 100}%` }}>🎲 להטיל</button>
          )}
        </div>

        <div className="min-h-[3rem] flex items-center justify-center gap-2 flex-wrap text-center">
          {over ? <span className="font-bold">🏁 {winner !== null ? `${setup.players[winner].name} ניצח/ה!` : ''}</span>
            : anim ? <span className="text-white/80 text-sm">{setup.players[anim.p].emoji} {setup.players[anim.p].name} משחק/ת…</span>
            : !humanTurn ? <span className="text-white/80 text-sm thinking">{current.ai ? '🤖 המחשב חושב' : `⏳ מחכים ל${current.name}`}</span>
            : !myRoll ? <span className="text-amber-200 text-sm font-bold">⭐ {setup.mode === 'two' ? `${current.name}, ` : ''}התור שלך – להטיל קוביות!</span>
            : (
              <>
                {done && <button onClick={send} className="rounded-xl bg-emerald-400 text-slate-900 font-extrabold px-5 py-2.5 animate-pop">✅ סיום תור</button>}
                {pending.length > 0 && <button onClick={() => { setPending([]); setSelected(null) }} className="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold">↩ ביטול</button>}
                {!done && <span className="text-sm text-white/80">{selected === null ? '👆 בחר/י אבן (מסומנות בצהוב)' : '👆 לאן? (מסומן בירוק)'}</span>}
              </>
            )}
        </div>
        {passNote.length > 0 && !over && lastLog && <div className="text-center text-xs text-amber-200/90">😮 {passNote.join(' · ')}</div>}
      </div>
      {res && <ResultCard {...res} onAgain={online ? undefined : onAgain} onBack={onBack} extra={online?.extra} />}
    </GameFrame>
  )
}

const without = (dice: number[], d: number) => { const i = dice.indexOf(d); return [...dice.slice(0, i), ...dice.slice(i + 1)] }
