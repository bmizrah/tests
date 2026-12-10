import { useEffect, useRef, useState } from 'react'
import { LEN, aiGuess, randomCode, replay, score, validCode, type Guess } from './bulls'
import { GameFrame, IconBtn, ResultCard, levelLabel, recordResult, resultText, type Online, type Setup } from './shell'

/**
 * 🎯 Bul Pgia – crack the code. Alone (crack the computer's code in as few guesses as you can),
 * against the computer (both hide a code, take turns), or each on their own phone.
 */

const bestKey = (memberId: string | undefined) => `bulls-best-${memberId ?? 'guest'}`

/** Four digit tiles. */
function Code({ code, size = 'md', hidden }: { code: string; size?: 'sm' | 'md' | 'lg'; hidden?: boolean }) {
  const cls = size === 'lg' ? 'w-14 h-16 text-4xl' : size === 'md' ? 'w-10 h-12 text-2xl' : 'w-6 h-7 text-sm'
  return (
    <span dir="ltr" className="inline-flex gap-1.5">
      {Array.from({ length: LEN }, (_, i) => (
        <span key={i} className={`bp-digit ${cls} ${code[i] ? 'bp-digit-on' : ''}`}>{hidden && code[i] ? '•' : code[i] ?? ''}</span>
      ))}
    </span>
  )
}

/** Bul (green) and pgia (yellow) lamps, with words. */
function Result({ g, small }: { g: Guess; small?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span dir="ltr" className="inline-grid grid-cols-2 gap-[3px]">
        {Array.from({ length: LEN }, (_, i) => (
          <span key={i} className={`rounded-full ${small ? 'w-2 h-2' : 'w-3 h-3'} ${i < g.bulls ? 'bp-lamp-bul' : i < g.bulls + g.hits ? 'bp-lamp-hit' : 'bg-black/40'}`} />
        ))}
      </span>
      {!small && (
        <span className="text-xs leading-tight text-right">
          <span className={g.bulls ? 'text-emerald-300 font-bold' : 'text-white/40'}>{g.bulls} בול</span><br />
          <span className={g.hits ? 'text-amber-300 font-bold' : 'text-white/40'}>{g.hits} פגיעה</span>
        </span>
      )}
    </span>
  )
}

/** The keypad: digits already in the code are off (no digit twice). */
function Keypad({ value, onChange, onOk, okLabel, disabled }: { value: string; onChange: (v: string) => void; onOk: () => void; okLabel: string; disabled?: boolean }) {
  const key = (d: string) => (
    <button key={d} disabled={disabled || value.includes(d) || value.length >= LEN} onClick={() => onChange(value + d)} className="bp-key">{d}</button>
  )
  return (
    <div dir="ltr" className="grid grid-cols-5 gap-1.5 w-full max-w-sm mx-auto">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map(key)}
      <button onClick={() => onChange(value.slice(0, -1))} disabled={disabled || !value} className="bp-key col-span-2 text-lg">⌫</button>
      <button onClick={onOk} disabled={disabled || value.length !== LEN} className="bp-key bp-key-ok col-span-3 text-lg font-extrabold">{okLabel}</button>
    </div>
  )
}

/** Notes: tap a digit – ✗ not in the code, ✓ in the code, again – back. */
function Notes() {
  const [marks, setMarks] = useState<Record<string, 0 | 1 | 2>>({})
  return (
    <div dir="ltr" className="flex justify-center gap-1 mb-2">
      {['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => {
        const m = marks[d] ?? 0
        return (
          <button key={d} onClick={() => setMarks({ ...marks, [d]: ((m + 1) % 3) as 0 | 1 | 2 })}
            className={`w-7 h-8 rounded-lg text-sm font-bold relative ${m === 1 ? 'bg-rose-500/20 text-white/30' : m === 2 ? 'bg-emerald-400/30 text-emerald-200 ring-1 ring-emerald-300' : 'bg-white/10 text-white/80'}`}>
            {d}{m === 1 && <span className="absolute inset-0 flex items-center justify-center text-rose-400 text-lg">✕</span>}
          </button>
        )
      })}
    </div>
  )
}

/** Choosing my secret code. */
function SecretEntry({ who, onDone, onBack, title }: { who: string; onDone: (code: string) => void; onBack: () => void; title: string }) {
  const [code, setCode] = useState('')
  return (
    <GameFrame title={title} onBack={onBack}>
      <div className="flex-1 flex flex-col items-center justify-center gap-5">
        <div className="text-center">
          <div className="text-5xl mb-2">🔐</div>
          <div className="text-xl font-extrabold">{who}בחר/י קוד סודי</div>
          <div className="text-sm text-white/70">4 ספרות, כל ספרה פעם אחת · שאף אחד לא יציץ 🙈</div>
        </div>
        <div className="bp-safe px-5 py-4"><Code code={code} size="lg" /></div>
        <button onClick={() => setCode(randomCode())} className="rounded-full bg-white/10 px-4 py-1.5 text-sm font-semibold">🎲 קוד אקראי</button>
        <Keypad value={code} onChange={setCode} onOk={() => validCode(code) && onDone(code)} okLabel="🔒 נעילה" />
      </div>
    </GameFrame>
  )
}

export function BullsGame({ setup, onBack, onAgain, online }: { setup: Setup; onBack: () => void; onAgain: () => void; online?: Online }) {
  const solo = setup.mode === 'solo'
  const ai = setup.mode === 'ai'
  const humanIdx: 0 | 1 = online ? online.me : ai ? (setup.players.findIndex((p) => !p.ai) as 0 | 1) : 0
  const aiIdx: 0 | 1 = humanIdx === 0 ? 1 : 0
  // codes: [player 0's, player 1's]. Alone: the computer's code is the one to crack.
  const [localSecrets, setLocalSecrets] = useState<[string | null, string | null]>(() => {
    const s: [string | null, string | null] = [null, null]
    if (solo) s[1] = randomCode()
    if (ai) s[aiIdx] = randomCode()
    return s
  })
  const secrets = online ? (online.secrets ?? [null, null]) : localSecrets
  const [localMoves, setLocalMoves] = useState<string[]>([])
  const moves = online ? (online.moves as string[]) : localMoves
  const [entry, setEntry] = useState('')
  const [showResult, setShowResult] = useState(false)
  const recorded = useRef(false)
  const listEnd = useRef<HTMLDivElement>(null)

  // alone: every move is my guess
  const soloGuesses: Guess[] = solo ? moves.map((g) => ({ guess: g, ...score(secrets[1]!, g) })) : []
  const both = secrets[0] && secrets[1] ? (secrets as [string, string]) : null
  const rep = !solo && both ? replay(both, moves) : null
  const over = online?.status === 'over' || (solo ? soloGuesses.some((g) => g.bulls === LEN) : !!rep?.over)
  const winner = online?.status === 'over' && online.winner !== undefined ? online.winner : rep?.winner ?? null
  const turn = solo ? humanIdx : rep?.turn ?? 0
  const myTurn = !over && (solo || (!!both && turn === humanIdx && (!online || online.status === 'playing')))
  const mine: Guess[] = solo ? soloGuesses : rep?.guesses[humanIdx] ?? []
  const theirs: Guess[] = solo ? [] : rep?.guesses[aiIdx] ?? []

  const guess = () => {
    if (!myTurn || !validCode(entry)) return
    if (online) online.send(entry)
    else setLocalMoves([...moves, entry])
    setEntry('')
  }

  // the computer guesses
  useEffect(() => {
    if (!ai || !both || over || turn !== aiIdx) return
    const t = setTimeout(() => setLocalMoves((ms) => [...ms, aiGuess(theirs, setup.players[aiIdx].ai ?? 'medium')]), 1100)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves.length, !!both])

  useEffect(() => { listEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [moves.length])

  // the end
  const [best, setBest] = useState<number | null>(() => { try { return JSON.parse(localStorage.getItem(bestKey(setup.players[0].memberId)) ?? 'null') } catch { return null } })
  const newBest = useRef(false)
  useEffect(() => {
    if (!over) return
    if (!recorded.current) {
      recorded.current = true
      if (ai) recordResult(setup.players[humanIdx].memberId, 'bulls', setup.level, winner === null ? 'd' : winner === humanIdx ? 'w' : 'l')
      if (solo && (best === null || moves.length < best)) {
        newBest.current = true
        setBest(moves.length)
        try { localStorage.setItem(bestKey(setup.players[0].memberId), JSON.stringify(moves.length)) } catch { /* ignore */ }
      }
    }
    const t = setTimeout(() => setShowResult(true), 1100)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over])

  const title = '🎯 בול פגיעה'
  const actions = online ? <IconBtn label="לוותר" onClick={online.leave} disabled={over}>🏳️</IconBtn> : <IconBtn label="משחק חדש" onClick={onAgain}>🔁</IconBtn>

  // ---- my code first ----
  if (!solo && !secrets[humanIdx] && !over) {
    return <SecretEntry title={title} who="" onBack={onBack} onDone={(code) => {
      if (online) online.sendSecret?.(code)
      else { const s: [string | null, string | null] = [...localSecrets]; s[humanIdx] = code; setLocalSecrets(s) }
    }} />
  }
  // ---- waiting for the other phone ----
  if (!solo && !both && !over) {
    const other = setup.players[aiIdx]
    return (
      <GameFrame title={title} onBack={onBack} actions={actions}>
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-3">
          <div className="bp-safe px-5 py-4"><Code code={secrets[humanIdx]!} size="md" /></div>
          <div className="text-white/60 text-sm">הקוד שלך נעול 🔒</div>
          <div className="text-5xl animate-bounce mt-4">{other.emoji}</div>
          <div className="text-lg font-bold thinking">{other.name} בוחר/ת קוד</div>
        </div>
      </GameFrame>
    )
  }

  let res: { text: string; sub?: string; emoji: string; celebrate: boolean } | null = null
  if (showResult) {
    if (solo) res = { text: newBest.current ? 'שיא חדש! 🏆' : 'פיצחת! 🔓', sub: `ב־${moves.length} ניחושים${best !== null && !newBest.current ? ` · השיא שלך: ${best}` : ''} · הקוד: ${secrets[1]}`, emoji: newBest.current ? '🏆' : '🔓', celebrate: true }
    else {
      res = resultText(setup, winner, online)
      if (both) res = { ...res, sub: `${res.sub ? res.sub + ' · ' : ''}הקוד של ${setup.players[aiIdx].name}: ${both[aiIdx]}` }
    }
  }
  const other = setup.players[aiIdx]
  const status = over ? '🏁 נגמר!' : myTurn ? '⭐ התור שלך – נחש/י קוד' : other.ai ? <span className="thinking">🤖 המחשב חושב</span> : <span className="thinking">⏳ {other.name} מנחש/ת</span>

  return (
    <GameFrame title={title} onBack={onBack} actions={actions}>
      <div className="w-full max-w-md mx-auto flex flex-col gap-3 flex-1">
        {!solo && (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-white/5 border border-white/10 px-2.5 py-1.5"><div className="text-white/60">הקוד שלי</div><Code code={secrets[humanIdx] ?? ''} size="sm" /></div>
            <div className="rounded-xl bg-white/5 border border-white/10 px-2.5 py-1.5"><div className="text-white/60">{other.emoji} {other.name}{other.ai ? ` (${levelLabel(other.ai)})` : ''}</div><div>ניחש/ה {theirs.length} פעמים{theirs.length ? ' · אחרון:' : ''} {theirs.length > 0 && <Result g={theirs[theirs.length - 1]} small />}</div></div>
          </div>
        )}
        <div className={`text-center text-sm font-bold rounded-full px-4 py-1.5 mx-auto ${myTurn ? 'bg-emerald-400 text-slate-900' : 'bg-white/10 text-white/80'}`}>{status}</div>
        <div className="bp-safe flex-1 min-h-[140px] max-h-[38vh] overflow-y-auto p-2.5">
          {!mine.length && <div className="text-center text-white/50 text-sm py-6">עוד לא ניחשת – נסה/י קוד ראשון!<br /><span className="text-xs">🟢 בול = ספרה נכונה במקום הנכון · 🟡 פגיעה = ספרה נכונה במקום אחר</span></div>}
          {mine.map((g, i) => (
            <div key={i} className={`flex items-center gap-3 py-1.5 px-1 ${i === mine.length - 1 ? 'animate-pop' : ''} ${g.bulls === LEN ? 'bg-emerald-400/20 rounded-xl' : ''}`}>
              <span className="w-6 text-white/40 text-xs text-center">{i + 1}</span>
              <Code code={g.guess} size="sm" />
              <span className="flex-1" />
              <Result g={g} />
            </div>
          ))}
          <div ref={listEnd} />
        </div>
        <Notes />
        <div className="flex justify-center"><Code code={entry} size="md" /></div>
        <Keypad value={entry} onChange={setEntry} onOk={guess} okLabel="🎯 לנחש" disabled={!myTurn} />
      </div>
      {res && <ResultCard {...res} onAgain={online ? undefined : onAgain} onBack={onBack} extra={online?.extra} />}
    </GameFrame>
  )
}
