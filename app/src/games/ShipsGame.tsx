import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { FLEET, N, SHIP_NAMES, bestShot, cellsOf, randomFleet, replay, rotate, shotsAt, waterAround, type Ship } from './ships'
import { GameFrame, IconBtn, ResultCard, levelLabel, recordResult, resultText, type Online, type Player, type Setup } from './shell'
import { boom, buzz, nope, setSoundOn, soundOn, splash, unlock, whistle } from './sfx'

/**
 * 🚢 Submarines – hide your fleet, then take turns firing at the other's sea.
 * Against the computer, phone to phone, or two on one phone (a curtain hides each sea while the phone is passed).
 * Every shot: a crosshair, a falling shell, then an explosion (a burning patch – the submarine shows only once sunk) or a splash.
 */

type Fleets = [Ship[] | null, Ship[] | null]
/** The shot being animated: aiming (crosshair), then the impact. */
type Fx = { cell: number; n: number; phase: 'aim' | 'hit' } | null

const AIM_MS = 450

// ---------------- the submarine ----------------

/**
 * A submarine seen from above, drawn along its squares (bow at the end). `show` = only these segments
 * (the hit parts of an enemy submarine); `hit` = segments that are burnt.
 */
function Sub({ ship, show, hit = [], cls = '' }: { ship: Ship; show?: number[]; hit?: number[]; cls?: string }) {
  const id = 'sub' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const L = ship.size * 100
  const vert = ship.dir === 'v'
  const sail = Math.round(L * 0.42) - 20
  const hatches: number[] = []
  for (let x = 62; x < L - 60; x += 46) if (x < sail - 12 || x > sail + 70) hatches.push(x)
  return (
    <svg viewBox={vert ? `0 0 100 ${L}` : `0 0 ${L} 100`} className={`w-full h-full overflow-visible ${cls}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cbd5e1" /><stop offset=".35" stopColor="#64748b" /><stop offset=".75" stopColor="#334155" /><stop offset="1" stopColor="#0f172a" />
        </linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e2e8f0" /><stop offset=".5" stopColor="#94a3b8" /><stop offset="1" stopColor="#334155" />
        </linearGradient>
        <radialGradient id={`${id}c`}>
          <stop offset="0" stopColor="#0c0a09" stopOpacity=".95" /><stop offset=".45" stopColor="#292524" stopOpacity=".8" /><stop offset=".8" stopColor="#7c2d12" stopOpacity=".35" /><stop offset="1" stopColor="#7c2d12" stopOpacity="0" />
        </radialGradient>
        {show && <clipPath id={`${id}k`}>{show.map((k) => <rect key={k} x={k * 100 - (k === 0 ? 20 : 2)} y="-20" width={k === 0 || k === ship.size - 1 ? 122 : 104} height="140" />)}</clipPath>}
      </defs>
      <g transform={vert ? 'translate(100 0) rotate(90)' : undefined}>
        <g clipPath={show ? `url(#${id}k)` : undefined}>
          <ellipse cx={L / 2 + 4} cy="60" rx={L / 2 - 10} ry="30" fill="#020617" opacity=".35" />
          <path d="M20 50 L2 26 Q8 50 2 74 Z" fill="#1e293b" stroke="#0f172a" strokeWidth="2" />
          <ellipse cx="6" cy="50" rx="4" ry="12" fill="#94a3b8" />
          <path d={`M12 50 C12 27 34 21 62 21 L${L - 72} 21 C${L - 28} 21 ${L - 6} 35 ${L - 4} 50 C${L - 6} 65 ${L - 28} 79 ${L - 72} 79 L62 79 C34 79 12 73 12 50Z`} fill={`url(#${id}h)`} stroke="#0f172a" strokeWidth="2.5" />
          <path d={`M62 29 L${L - 74} 29`} stroke="#fff" strokeOpacity=".4" strokeWidth="3.5" strokeLinecap="round" />
          <path d={`M40 50 L${L - 40} 50`} stroke="#0f172a" strokeOpacity=".35" strokeWidth="1.5" strokeDasharray="10 8" />
          {hatches.map((x) => <circle key={x} cx={x} cy="50" r="5" fill="#1e293b" stroke="#94a3b8" strokeOpacity=".5" strokeWidth="1.5" />)}
          <rect x={sail} y="34" width="64" height="32" rx="16" fill={`url(#${id}s)`} stroke="#0f172a" strokeWidth="2.5" />
          <rect x={sail + 44} y="18" width="7" height="64" rx="3" fill="#475569" stroke="#0f172a" strokeWidth="1.5" />
          <circle cx={sail + 20} cy="50" r="4" fill="#fbbf24" />
          {hit.map((k) => <circle key={k} cx={k * 100 + 50} cy="50" r="44" fill={`url(#${id}c)`} />)}
        </g>
      </g>
    </svg>
  )
}

// ---------------- shot effects ----------------

const SPARKS = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * Math.PI * 2 + 0.3
  const d = 90 + (i % 3) * 45
  return { x: `${Math.cos(a) * d}%`, y: `${Math.sin(a) * d}%` }
})

/** 💥 An explosion on a square. */
function Boom({ big, delay = 0 }: { big?: boolean; delay?: number }) {
  return (
    <span className={`boom ${big ? 'boom-big' : ''}`} style={{ animationDelay: `${delay}ms`, ['--d' as string]: `${delay}ms` }}>
      <span className="boom-flash" />
      <span className="boom-ring" />
      <span className="boom-fire" />
      <span className="boom-smoke" />
      {SPARKS.map((s, i) => <span key={i} className="boom-spark" style={{ ['--x' as string]: s.x, ['--y' as string]: s.y }} />)}
    </span>
  )
}

/** 🌊 A shell falling into the water. */
function Splash() {
  return (
    <span className="splash">
      <span className="splash-ring" /><span className="splash-ring splash-ring2" />
      {[-30, -12, 8, 26].map((x, i) => <span key={i} className="splash-drop" style={{ ['--x' as string]: `${x}%`, animationDelay: `${i * 40}ms` }} />)}
      <span className="splash-col" />
    </span>
  )
}

/** A burning square (smoke only once the submarine sank). */
function Fire({ smolder }: { smolder?: boolean }) {
  return (
    <span className={`fire ${smolder ? 'fire-smolder' : ''}`}>
      {!smolder && <><span className="flame" /><span className="flame flame2" /></>}
      <span className="smoke" /><span className="smoke smoke2" />
    </span>
  )
}

// ---------------- the sea ----------------

const ROWS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט', 'י']

/**
 * A 10×10 sea. Mine: all my submarines. The enemy's: only what was hit (burning parts), whole ones once sunk,
 * and – when the game is over – the ones that survived, faded.
 */
function Sea({ fleet, shots, enemy, over, onTap, fx, small, selectable, onShip, labels }: {
  fleet: Ship[] | null; shots: number[]; enemy?: boolean; over?: boolean; onTap?: (i: number) => void
  fx?: Fx; small?: boolean; selectable?: boolean; onShip?: (shipIndex: number) => void; labels?: boolean
}) {
  const pending = fx?.phase === 'aim' ? fx.cell : -1
  const shown = pending >= 0 ? shots.filter((c) => c !== pending) : shots
  const res = fleet ? shotsAt(fleet, shown) : null
  // the water around sunk submarines is known (they never touch) – no need to fire there
  const clear = fleet ? waterAround(fleet, shown) : new Set<number>()
  const shotSet = new Set([...shots, ...clear])
  const impact = fx?.phase === 'hit' ? fx.cell : -1
  const freshHit = impact >= 0 && !!res?.hits.has(impact)
  const sinking = freshHit && fleet ? fleet.findIndex((s, i) => res!.sunk[i] && cellsOf(s).includes(impact)) : -1
  const sunkCells = new Set((fleet ?? []).flatMap((s, i) => (res?.sunk[i] ? cellsOf(s) : [])))
  const box = (c: number) => ({ left: `${(c % N) * 10}%`, top: `${Math.floor(c / N) * 10}%`, width: '10%', height: '10%' })

  const sea = (
    <div dir="ltr" className={`sea relative aspect-square w-full rounded-xl ${small ? 'sea-small' : 'shadow-[0_20px_40px_-14px_rgba(0,0,0,.7)]'} ${freshHit ? (sinking >= 0 ? 'sea-quake' : 'sea-shake') : ''}`}>
      <div className="sea-waves" />
      <div className="absolute inset-0 grid grid-cols-10 grid-rows-10">
        {Array.from({ length: N * N }, (_, i) => (
          <button key={i} onClick={() => onTap?.(i)} disabled={!onTap || shotSet.has(i)} aria-label={`${ROWS[Math.floor(i / N)]}${(i % N) + 1}`}
            className={`sea-cell ${onTap && !shotSet.has(i) ? 'sea-target' : ''}`} />
        ))}
      </div>
      {(fleet ?? []).map((s, i) => {
        const cells = cellsOf(s)
        const hitSeg = cells.map((c, k) => (res?.hits.has(c) ? k : -1)).filter((k) => k >= 0)
        const sunk = !!res?.sunk[i]
        // the enemy's submarines stay hidden until they sink – a hit shows only a burning patch, not which way it lies
        if (enemy && !sunk && !over) return null
        const cls = sunk ? (i === sinking ? 'sub-sinking' : 'sub-sunk') : enemy && over ? 'sub-ghost' : ''
        return (
          <button key={i} onClick={() => onShip?.(i)} disabled={!selectable}
            className={`absolute ${selectable ? 'cursor-pointer active:scale-[.97] transition-transform' : 'pointer-events-none'}`}
            style={{ left: `${s.c * 10 + 0.4}%`, top: `${s.r * 10 + 0.4}%`, width: `${(s.dir === 'h' ? s.size : 1) * 10 - 0.8}%`, height: `${(s.dir === 'v' ? s.size : 1) * 10 - 0.8}%` }}>
            <Sub ship={s} hit={hitSeg} cls={cls} />
            {i === sinking && cells.map((_, k) => <span key={k} className="bubble" style={{ left: `${s.dir === 'h' ? (k + 0.5) * (100 / s.size) : 50}%`, top: `${s.dir === 'v' ? (k + 0.5) * (100 / s.size) : 50}%`, animationDelay: `${300 + k * 120}ms` }} />)}
          </button>
        )
      })}
      {shown.map((c) => (
        <span key={c} className="absolute pointer-events-none flex items-center justify-center z-10" style={box(c)}>
          {res?.hits.has(c) ? <>{enemy && !over && !sunkCells.has(c) && <span className="wreck" />}<Fire smolder={sunkCells.has(c)} /></> : <span className={`miss ${c === impact ? 'miss-new' : ''}`} />}
        </span>
      ))}
      {[...clear].map((c) => (
        <span key={'w' + c} className="absolute pointer-events-none flex items-center justify-center" style={box(c)}>
          <span className={`clear-dot ${sinking >= 0 ? 'clear-new' : ''}`} style={sinking >= 0 ? { animationDelay: `${700 + ((c * 7) % 11) * 45}ms` } : undefined} />
        </span>
      ))}
      {impact >= 0 && (
        sinking >= 0
          ? cellsOf(fleet![sinking]).map((c, k) => <span key={c} className="absolute pointer-events-none z-20" style={box(c)}><Boom big delay={c === impact ? 0 : 120 + k * 110} /></span>)
          : <span className="absolute pointer-events-none z-20" style={box(impact)}>{freshHit ? <Boom /> : <Splash />}</span>
      )}
      {pending >= 0 && <span className="absolute pointer-events-none z-20" style={box(pending)}><span className="aim" /></span>}
    </div>
  )
  if (!labels) return sea
  return (
    <div className="relative pt-4 pr-4">
      <div dir="ltr" className="absolute top-0 left-0 right-4 h-4 flex text-[9px] text-cyan-100/50 font-bold">
        {Array.from({ length: N }, (_, i) => <span key={i} className="flex-1 text-center">{i + 1}</span>)}
      </div>
      <div className="absolute top-4 bottom-0 right-0 w-4 flex flex-col text-[9px] text-cyan-100/50 font-bold">
        {ROWS.map((r) => <span key={r} className="flex-1 flex items-center justify-center">{r}</span>)}
      </div>
      {sea}
    </div>
  )
}

/**
 * The enemy fleet (or mine): each submarine drawn over its squares, with the number of squares beside it,
 * so it's clear how long a submarine is – sunk ones dark and crossed out. Biggest first.
 */
function FleetStatus({ fleet, shots, cell = 11 }: { fleet: Ship[] | null; shots: number[]; cell?: number }) {
  const sunk = fleet ? shotsAt(fleet, shots).sunk : FLEET.map(() => false)
  const ships = (fleet ?? FLEET.map((size) => ({ size, r: 0, c: 0, dir: 'h' }) as Ship)).map((s, i) => ({ s, i })).sort((a, b) => b.s.size - a.s.size)
  return (
    <div className="flex items-center gap-x-2.5 gap-y-1.5 flex-wrap">
      {ships.map(({ s, i }) => (
        <span key={i} title={`${SHIP_NAMES[s.size]} – ${s.size} משבצות`} className={`inline-flex items-center gap-1 ${sunk[i] ? 'opacity-45' : ''}`}>
          <span dir="ltr" className="relative inline-flex rounded-[3px] overflow-hidden ring-1 ring-cyan-200/25" style={{ height: cell }}>
            {Array.from({ length: s.size }, (_, k) => <span key={k} className="fleet-cell" style={{ width: cell, height: cell }} />)}
            <span className="absolute inset-0 px-[1px]"><Sub ship={{ ...s, r: 0, c: 0, dir: 'h' }} cls={sunk[i] ? 'sub-sunk' : ''} /></span>
            {sunk[i] && <span className="absolute inset-x-0 top-1/2 h-[1.5px] bg-rose-400 -rotate-6" />}
          </span>
          <b className={`text-[11px] leading-none tabular-nums ${sunk[i] ? 'line-through text-rose-300' : 'text-cyan-100'}`}>{s.size}</b>
        </span>
      ))}
    </div>
  )
}

/** Hides the phone between turns when two play on one phone. */
function Curtain({ who, text, onReady }: { who: Player; text: string; onReady: () => void }) {
  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center bg-[radial-gradient(ellipse_at_center,_#0c4a6e,_#082f49_60%,_#020617)] text-white p-6">
      <div className="text-center">
        <div className="text-7xl mb-3">{who.emoji}</div>
        <div className="text-2xl font-extrabold mb-1">{text}</div>
        <div className="text-white/60 text-sm mb-6">שאף אחד אחר לא יציץ 🙈</div>
        <button onClick={onReady} className="rounded-2xl bg-gradient-to-l from-amber-400 to-orange-500 text-slate-900 font-extrabold text-lg px-8 py-3">אני {who.name} – מוכן/ה</button>
      </div>
    </div>
  )
}

export function ShipsGame({ setup, onBack, onAgain, online }: { setup: Setup; onBack: () => void; onAgain: () => void; online?: Online }) {
  const ai = setup.mode === 'ai'
  const two = setup.mode === 'two'
  const humanIdx = ai ? (setup.players.findIndex((p) => !p.ai) as 0 | 1) : 0
  // Fleets: online from the match; locally – the computer's is ready at once.
  const [localFleets, setLocalFleets] = useState<Fleets>(() => [setup.players[0].ai ? randomFleet() : null, setup.players[1].ai ? randomFleet() : null])
  const fleets: Fleets = online ? (online.fleets ?? [null, null]) : localFleets
  const [localMoves, setLocalMoves] = useState<number[]>([])
  const moves = online ? (online.moves as number[]) : localMoves
  // Placing a fleet (mine, or – on a shared phone – whoever's turn it is to place).
  const placingIdx: 0 | 1 | null = online ? (fleets[online.me] ? null : online.me) : !fleets[0] && !setup.players[0].ai ? 0 : !fleets[1] && !setup.players[1].ai ? 1 : null
  const [draft, setDraft] = useState<Ship[]>(randomFleet)
  const [curtain, setCurtain] = useState<string | null>(two ? 'place-0' : null)
  // On a shared phone: whose eyes are on the screen now (changes only behind the curtain).
  const [seat, setSeat] = useState<0 | 1>(0)
  const [showResult, setShowResult] = useState(false)
  const [sound, setSound] = useState(soundOn)
  const [fx, setFx] = useState<Fx>(null)
  const seen = useRef(moves.length)
  const recorded = useRef(false)

  const both = fleets[0] && fleets[1] ? (fleets as [Ship[], Ship[]]) : null
  const rep = both ? replay(both, moves) : null
  const shots: [number[], number[]] = rep?.shots ?? [[], []]
  const turn = (moves.length % 2) as 0 | 1
  const over = (online?.status === 'over') || !!rep?.over
  const winner: 0 | 1 | null = online?.status === 'over' && online.winner !== undefined ? online.winner : rep?.winner ?? null
  const current = setup.players[turn]
  const viewer: 0 | 1 = online ? online.me : ai ? humanIdx : seat
  const enemy: 0 | 1 = viewer === 0 ? 1 : 0
  const aiming = fx?.phase === 'aim'
  const myTurn = !!both && !over && !aiming && (online ? online.status === 'playing' && turn === online.me : !current.ai && (!two || seat === turn)) && !curtain
  const last = moves[moves.length - 1]
  const lastShooter = moves.length ? (((moves.length - 1) % 2) as 0 | 1) : null

  // What the last shot did.
  const lastResult = useMemo(() => {
    if (!both || lastShooter === null) return null
    const target = both[lastShooter === 0 ? 1 : 0]
    const p = setup.players[lastShooter]
    const g = (m: string, x: string) => (p.ai ? m : x)
    const mine = lastShooter === viewer && !two ? true : two ? null : false
    const before = shotsAt(target, shots[lastShooter].slice(0, -1))
    const after = shotsAt(target, shots[lastShooter])
    const newlySunk = after.sunk.findIndex((s, i) => s && !before.sunk[i])
    const name = SHIP_NAMES[target[Math.max(0, newlySunk)].size]
    if (newlySunk >= 0) return { kind: 'sunk' as const, big: 'טובעה! 🔥', text: mine ? `🔥 הטבעת ${name}!` : mine === false ? `🔥 ${p.name} ${g('הטביע', 'הטביע/ה')} לך ${name}` : `🔥 ${p.name} ${g('הטביע', 'הטביע/ה')} ${name}!` }
    if (after.hits.has(last)) return { kind: 'hit' as const, big: 'פגיעה! 💥', text: mine ? '💥 פגיעה! חפש/י את ההמשך שלה סביב' : mine === false ? `💥 ${p.name} ${g('פגע', 'פגע/ה')} לך בצוללת!` : `💥 פגיעה של ${p.name}!` }
    return { kind: 'miss' as const, big: 'פספוס 💧', text: mine ? '🌊 פספוס' : `🌊 ${p.name} ${g('פספס', 'פספס/ה')}` }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves.length, !!both, viewer])

  // Every new shot: crosshair + falling shell, then the boom or the splash (not for shots made before the screen opened).
  useEffect(() => {
    if (!both || moves.length <= seen.current) { seen.current = moves.length; return }
    seen.current = moves.length
    const n = moves.length, cell = moves[n - 1]
    const shooter = ((n - 1) % 2) as 0 | 1
    const target = both[shooter === 0 ? 1 : 0]
    const before = shotsAt(target, shots[shooter].slice(0, -1)), after = shotsAt(target, shots[shooter])
    const hit = after.hits.has(cell)
    const sank = after.sunk.some((s, i) => s && !before.sunk[i])
    setFx({ cell, n, phase: 'aim' })
    whistle()
    const t1 = setTimeout(() => {
      setFx({ cell, n, phase: 'hit' })
      if (hit) { boom(sank); buzz(sank ? [80, 50, 140, 50, 220] : [50, 30, 90]) } else splash()
    }, AIM_MS)
    const t2 = setTimeout(() => setFx((f) => (f?.n === n ? null : f)), AIM_MS + (sank ? 1900 : 1300))
    return () => { clearTimeout(t1); clearTimeout(t2) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves.length, !!both])

  const fire = (i: number) => {
    if (!myTurn || shots[turn].includes(i) || (both && waterAround(both[turn === 0 ? 1 : 0], shots[turn]).has(i))) return
    unlock()
    if (online) online.send(i)
    else {
      setLocalMoves([...moves, i])
      // Shared phone: show the result, then hide the phone for the other player.
      if (two) setTimeout(() => setCurtain(`turn`), 2300)
    }
  }
  // Tapping the enemy sea while it's the other player's turn: a soft "wait" sound + a note.
  const [waitNote, setWaitNote] = useState<{ n: number; who: string } | null>(null)
  const waitTap = () => { nope(); buzz(40); setWaitNote((w) => ({ n: (w?.n ?? 0) + 1, who: current.ai ? "המחשב" : current.name })) }
  useEffect(() => { if (!waitNote) return; const t = setTimeout(() => setWaitNote(null), 1600); return () => clearTimeout(t) }, [waitNote])
  const ready = () => {
    unlock()
    if (online) { online.sendFleet?.(draft); return }
    const idx = placingIdx!
    const next: Fleets = [...localFleets] as Fleets
    next[idx] = draft
    setLocalFleets(next)
    setDraft(randomFleet())
    if (two) setCurtain(idx === 0 ? 'place-1' : 'turn')
  }

  // The computer fires – after you've seen your own shot land.
  useEffect(() => {
    if (online || !both || over || !current.ai) return
    const t = setTimeout(() => {
      setLocalMoves((ms) => [...ms, bestShot(both[turn === 0 ? 1 : 0], shots[turn], current.ai!)])
    }, moves.length ? 1700 : 900)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves.length, !!both])

  useEffect(() => {
    if (!over) return
    setCurtain(null)
    if (!recorded.current && ai) {
      recorded.current = true
      recordResult(setup.players[humanIdx].memberId, 'ships', setup.level, winner === humanIdx ? 'w' : 'l')
    }
    const t = setTimeout(() => setShowResult(true), 2300)
    return () => clearTimeout(t)
  }, [over, winner, setup, ai, humanIdx])

  const res = showResult ? resultText(setup, winner, online) : null
  const soundBtn = <IconBtn label={sound ? 'בלי צלילים' : 'עם צלילים'} onClick={() => { setSoundOn(!sound); setSound(!sound); if (!sound) unlock() }}>{sound ? '🔊' : '🔇'}</IconBtn>
  const actions = <>
    {soundBtn}
    {online ? <IconBtn label="לוותר" onClick={online.leave} disabled={over}>🏳️</IconBtn> : <IconBtn label="משחק חדש" onClick={onAgain}>🔁</IconBtn>}
  </>

  // ---- curtains on a shared phone ----
  if (two && curtain && !over) {
    const who = curtain === 'place-0' ? 0 : curtain === 'place-1' ? 1 : turn
    return <Curtain who={setup.players[who]} text={curtain === 'turn' ? `התור של ${setup.players[who].name} לירות` : `${setup.players[who].name} מסתיר/ה את הצי`} onReady={() => { unlock(); if (curtain === 'turn') setSeat(turn); setCurtain(null) }} />
  }

  // ---- placing the fleet ----
  if (placingIdx !== null && !over) {
    return (
      <GameFrame title="🚢 צוללות" onBack={onBack} actions={actions}>
        <div className="text-center mb-3">
          <div className="text-lg font-extrabold">{two ? `${setup.players[placingIdx].name}, ` : ''}סדר/י את הצי שלך</div>
          <div className="text-sm text-white/70">לחיצה על צוללת מסובבת אותה · 🎲 מערבב סידור חדש</div>
        </div>
        <div className="w-full max-w-md mx-auto">
          <Sea fleet={draft} shots={[]} selectable onShip={(i) => setDraft(rotate(draft, i))} labels />
          <div className="flex flex-wrap gap-2 justify-center my-3 text-xs text-white/70">
            {FLEET.map((s, i) => <span key={i} className="rounded-full bg-white/10 px-2 py-0.5">{SHIP_NAMES[s]} · {s}</span>)}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setDraft(randomFleet())} className="rounded-2xl bg-white/10 font-bold py-3 active:scale-[.98]">🎲 לערבב</button>
            <button onClick={ready} className="rounded-2xl bg-gradient-to-l from-emerald-400 to-teal-500 text-slate-900 font-extrabold py-3 active:scale-[.98]">✅ מוכן/ה!</button>
          </div>
        </div>
      </GameFrame>
    )
  }

  // ---- waiting for the other phone to place their fleet ----
  if (!both && !over) {
    const other = setup.players[online && online.me === 0 ? 1 : 0]
    return (
      <GameFrame title="🚢 צוללות" onBack={onBack} actions={actions}>
        <div className="flex-1 flex flex-col items-center justify-center text-center">
          <div className="sonar mb-5"><span className="text-5xl">{other.emoji}</span></div>
          <div className="text-lg font-bold thinking">{other.name} מסדר/ת את הצי</div>
          <div className="text-white/60 text-sm mt-2">כשיסיים/תסיים – תקבל/י הודעה, ומתחילים</div>
        </div>
      </GameFrame>
    )
  }

  // ---- the battle ----
  const myShot = lastShooter === viewer
  const showLast = lastResult && !aiming
  const status = over ? '' : aiming ? <span className="text-amber-200">🎯 יורים…</span> : myTurn ? '🎯 התור שלך – בחר/י משבצת בים של היריב' : current.ai ? <span className="thinking">🤖 המחשב מכוון</span> : <span className="thinking">⏳ מחכים ל{current.name}</span>
  const myHits = shotsAt(both![enemy], shots[viewer]).hits.size
  return (
    <div onPointerDown={unlock}>
      <GameFrame title="🚢 צוללות" onBack={onBack} actions={actions}>
        <div className="w-full max-w-md mx-auto flex flex-col gap-3">
          <div className={`text-center text-sm font-bold rounded-full px-4 py-1.5 mx-auto transition-colors ${showLast && lastResult.kind === 'sunk' ? 'bg-rose-500 text-white animate-pop' : showLast && lastResult.kind === 'hit' ? 'bg-amber-400 text-slate-900 animate-pop' : 'bg-white/10 text-white/80'}`}>
            {showLast ? lastResult.text : aiming ? '🎯 …' : 'מי יטביע ראשון? 🚢'}
          </div>
          <div>
            <div className="mb-1.5 px-1">
              <div className="font-bold truncate">{setup.players[enemy].emoji} הים של {setup.players[enemy].name}{setup.players[enemy].ai ? ` (${levelLabel(setup.players[enemy].ai!)})` : ''}</div>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-[11px] text-white/55 shrink-0">מחפשים (משבצות):</span>
                <FleetStatus fleet={both![enemy]} shots={shots[viewer]} />
              </div>
            </div>
            <div className="relative">
              <Sea fleet={both![enemy]} enemy over={over} shots={shots[viewer]} onTap={myTurn ? fire : undefined} fx={myShot ? fx : null} labels />
              {myShot && fx?.phase === 'hit' && lastResult && <div key={fx.n} className={`sea-toast sea-toast-${lastResult.kind}`}>{lastResult.big}</div>}
              {!myTurn && !over && !aiming && !curtain && <button aria-label="עוד לא התור שלך" onClick={waitTap} className="absolute inset-0 z-30 cursor-not-allowed" />}
              {waitNote && <div key={waitNote.n} className="wait-note">⏳ רגע… עכשיו התור של {waitNote.who}</div>}
            </div>
          </div>
          <div className="text-center text-sm h-5 text-white/80">{status}</div>
          <div className="grid grid-cols-[40%_1fr] gap-3 items-center">
            <div className="relative">
              <Sea fleet={both![viewer]} shots={shots[enemy]} small fx={!myShot ? fx : null} />
              {!myShot && fx?.phase === 'hit' && lastResult && lastResult.kind !== 'miss' && <div key={fx.n} className="absolute inset-0 rounded-xl pointer-events-none hit-flash" />}
            </div>
            <div>
              <div className="font-bold text-sm mb-1.5">🛟 הצי שלי</div>
              <FleetStatus fleet={both![viewer]} shots={shots[enemy]} cell={9} />
              <div className="text-[11px] text-white/55 mt-2">יריות: {shots[viewer].length} · פגיעות: {myHits}{shots[viewer].length ? ` · דיוק ${Math.round((myHits / shots[viewer].length) * 100)}%` : ''}</div>
            </div>
          </div>
        </div>
        {res && <ResultCard {...res} onAgain={online ? undefined : onAgain} onBack={onBack} extra={online?.extra} />}
      </GameFrame>
    </div>
  )
}
