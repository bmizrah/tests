import { useEffect, useMemo, useRef, useState } from 'react'
import { FLEET, N, SHIP_NAMES, bestShot, randomFleet, replay, rotate, shotsAt, type Ship } from './ships'
import { GameFrame, IconBtn, ResultCard, levelLabel, recordResult, resultText, type Online, type Player, type Setup } from './shell'

/**
 * 🚢 Submarines – hide your fleet, then take turns firing at the other's sea.
 * Against the computer, phone to phone, or two on one phone (a curtain hides each sea while the phone is passed).
 */

type Fleets = [Ship[] | null, Ship[] | null]

/** A 10×10 sea. `fleet` = show these ships (my own sea, or sunk enemy ships). */
function Sea({ fleet, shots, hitsOn, sunkOnly, onTap, last, small, selectable, onShip }: {
  fleet: Ship[] | null; shots: number[]; hitsOn: Ship[] | null; sunkOnly?: boolean; onTap?: (i: number) => void
  last?: number; small?: boolean; selectable?: boolean; onShip?: (shipIndex: number) => void
}) {
  const res = hitsOn ? shotsAt(hitsOn, shots) : null
  const shotSet = new Set(shots)
  // Ships to draw: all of mine; on the enemy's sea only the sunk ones.
  const drawn = (fleet ?? []).map((s, i) => ({ s, i })).filter(({ i }) => !sunkOnly || res?.sunk[i])
  return (
    <div dir="ltr" className={`sea relative aspect-square w-full rounded-xl overflow-hidden ${small ? '' : 'shadow-[0_20px_40px_-14px_rgba(0,0,0,.7)]'}`}>
      <div className="absolute inset-0 grid grid-cols-10 grid-rows-10">
        {Array.from({ length: N * N }, (_, i) => (
          <button key={i} onClick={() => onTap?.(i)} disabled={!onTap || shotSet.has(i)} aria-label={`${Math.floor(i / N) + 1},${(i % N) + 1}`}
            className={`border-[0.5px] border-white/10 ${onTap && !shotSet.has(i) ? 'hover:bg-white/15 active:bg-white/25' : ''}`} />
        ))}
      </div>
      {drawn.map(({ s, i }) => (
        <button key={i} onClick={() => onShip?.(i)} disabled={!selectable}
          className={`absolute ship ${res?.sunk[i] ? 'ship-sunk' : ''} ${selectable ? 'cursor-pointer active:scale-[.97]' : 'pointer-events-none'}`}
          style={{ left: `${s.c * 10 + 0.8}%`, top: `${s.r * 10 + 0.8}%`, width: `${(s.dir === 'h' ? s.size : 1) * 10 - 1.6}%`, height: `${(s.dir === 'v' ? s.size : 1) * 10 - 1.6}%` }}>
          <span className="ship-deck" />
        </button>
      ))}
      {shots.map((c) => {
        const hit = res?.hits.has(c)
        return (
          <span key={c} className="absolute pointer-events-none flex items-center justify-center" style={{ left: `${(c % N) * 10}%`, top: `${Math.floor(c / N) * 10}%`, width: '10%', height: '10%' }}>
            {hit ? <span className={`shot-hit ${c === last ? 'shot-new' : ''}`} /> : <span className={`shot-miss ${c === last ? 'shot-new' : ''}`} />}
          </span>
        )
      })}
    </div>
  )
}

function FleetStatus({ fleet, shots, label }: { fleet: Ship[] | null; shots: number[]; label: string }) {
  const sunk = fleet ? shotsAt(fleet, shots).sunk : FLEET.map(() => false)
  return (
    <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-white/70">
      <span className="font-semibold">{label}</span>
      {(fleet ?? FLEET.map((size) => ({ size }) as Ship)).map((s, i) => (
        <span key={i} className={`flex gap-[2px] px-1 py-0.5 rounded ${sunk[i] ? 'opacity-30 line-through' : ''}`} title={SHIP_NAMES[s.size]}>
          {Array.from({ length: s.size }, (_, k) => <span key={k} className={`w-1.5 h-2.5 rounded-sm ${sunk[i] ? 'bg-rose-400' : 'bg-slate-300'}`} />)}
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
  const myTurn = !!both && !over && (online ? online.status === 'playing' && turn === online.me : !current.ai && (!two || seat === turn)) && !curtain
  const last = moves[moves.length - 1]
  const lastShooter = moves.length ? (((moves.length - 1) % 2) as 0 | 1) : null

  // What the last shot did – shown as a banner.
  const lastResult = useMemo(() => {
    if (!both || lastShooter === null) return null
    const target = both[lastShooter === 0 ? 1 : 0]
    const g = (m: string, x: string) => (setup.players[lastShooter].ai ? m : x)
    const before = shotsAt(target, shots[lastShooter].slice(0, -1))
    const after = shotsAt(target, shots[lastShooter])
    const newlySunk = after.sunk.findIndex((s, i) => s && !before.sunk[i])
    if (newlySunk >= 0) return { kind: 'sunk' as const, text: `🔥 ${setup.players[lastShooter].name} ${g('הטביע', 'הטביע/ה')} ${SHIP_NAMES[target[newlySunk].size]}!` }
    return after.hits.has(last) ? { kind: 'hit' as const, text: `💥 פגיעה של ${setup.players[lastShooter].name}!` } : { kind: 'miss' as const, text: `🌊 ${setup.players[lastShooter].name} ${g('פספס', 'פספס/ה')}` }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves.length, !!both])

  const fire = (i: number) => {
    if (!myTurn || shots[turn].includes(i)) return
    if (online) online.send(i)
    else {
      setLocalMoves([...moves, i])
      // Shared phone: show the result, then hide the phone for the other player.
      if (two) setTimeout(() => setCurtain(`turn`), 1400)
    }
  }
  const ready = () => {
    if (online) { online.sendFleet?.(draft); return }
    const idx = placingIdx!
    const next: Fleets = [...localFleets] as Fleets
    next[idx] = draft
    setLocalFleets(next)
    setDraft(randomFleet())
    if (two) setCurtain(idx === 0 ? 'place-1' : 'turn')
  }

  // The computer fires.
  useEffect(() => {
    if (online || !both || over || !current.ai) return
    const t = setTimeout(() => {
      setLocalMoves((ms) => [...ms, bestShot(both[turn === 0 ? 1 : 0], shots[turn], current.ai!)])
    }, 900)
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
    const t = setTimeout(() => setShowResult(true), 1300)
    return () => clearTimeout(t)
  }, [over, winner, setup, ai, humanIdx])

  const res = showResult ? resultText(setup, winner, online) : null
  const actions = online
    ? <IconBtn label="לוותר" onClick={online.leave} disabled={over}>🏳️</IconBtn>
    : <IconBtn label="משחק חדש" onClick={onAgain}>🔁</IconBtn>

  // ---- curtains on a shared phone ----
  if (two && curtain && !over) {
    const who = curtain === 'place-0' ? 0 : curtain === 'place-1' ? 1 : turn
    return <Curtain who={setup.players[who]} text={curtain === 'turn' ? `התור של ${setup.players[who].name} לירות` : `${setup.players[who].name} מסתיר/ה את הצי`} onReady={() => { if (curtain === 'turn') setSeat(turn); setCurtain(null) }} />
  }

  // ---- placing the fleet ----
  if (placingIdx !== null && !over) {
    return (
      <GameFrame title="🚢 צוללות" onBack={onBack} actions={actions}>
        <div className="text-center mb-3">
          <div className="text-lg font-extrabold">{two ? `${setup.players[placingIdx].name}, ` : ''}סדר/י את הצי שלך</div>
          <div className="text-sm text-white/70">לחיצה על ספינה מסובבת אותה · 🎲 מערבב סידור חדש</div>
        </div>
        <div className="w-full max-w-md mx-auto">
          <Sea fleet={draft} shots={[]} hitsOn={null} selectable onShip={(i) => setDraft(rotate(draft, i))} />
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
          <div className="text-6xl mb-3 animate-bounce">{other.emoji}</div>
          <div className="text-lg font-bold thinking">{other.name} מסדר/ת את הצי</div>
          <div className="text-white/60 text-sm mt-2">כשיסיים/תסיים – תקבל/י הודעה, ומתחילים</div>
        </div>
      </GameFrame>
    )
  }

  // ---- the battle ----
  const status = over ? '' : myTurn ? '🎯 התור שלך – בחר/י משבצת בים של היריב' : current.ai ? <span className="thinking">🤖 המחשב מכוון</span> : <span className="thinking">⏳ מחכים ל{current.name}</span>
  return (
    <GameFrame title="🚢 צוללות" onBack={onBack} actions={actions}>
      <div className="w-full max-w-md mx-auto flex flex-col gap-3">
        <div className={`text-center text-sm font-bold rounded-full px-4 py-1.5 mx-auto ${lastResult?.kind === 'sunk' ? 'bg-rose-500 text-white animate-pop' : lastResult?.kind === 'hit' ? 'bg-amber-400 text-slate-900 animate-pop' : 'bg-white/10 text-white/80'}`}>
          {lastResult ? lastResult.text : 'מי יטביע ראשון? 🚢'}
        </div>
        <div>
          <div className="flex items-baseline justify-between mb-1.5 px-1">
            <div className="font-bold">{setup.players[enemy].emoji} הים של {setup.players[enemy].name}{setup.players[enemy].ai ? ` (${levelLabel(setup.players[enemy].ai!)})` : ''}</div>
            <FleetStatus fleet={both![enemy]} shots={shots[viewer]} label="" />
          </div>
          <Sea fleet={over ? both![enemy] : both![enemy]} sunkOnly={!over} shots={shots[viewer]} hitsOn={both![enemy]} onTap={myTurn ? fire : undefined} last={lastShooter === viewer ? last : undefined} />
        </div>
        <div className="text-center text-sm h-5 text-white/80">{status}</div>
        <div className="grid grid-cols-[38%_1fr] gap-3 items-center">
          <Sea fleet={both![viewer]} shots={shots[enemy]} hitsOn={both![viewer]} small last={lastShooter === enemy ? last : undefined} />
          <div>
            <div className="font-bold text-sm mb-1">🛟 הים שלי</div>
            <FleetStatus fleet={both![viewer]} shots={shots[enemy]} label="" />
            <div className="text-[11px] text-white/50 mt-1">יריות שלי: {shots[viewer].length} · פגיעות: {shotsAt(both![enemy], shots[viewer]).hits.size}</div>
          </div>
        </div>
      </div>
      {res && <ResultCard {...res} onAgain={online ? undefined : onAgain} onBack={onBack} extra={online?.extra} />}
    </GameFrame>
  )
}
