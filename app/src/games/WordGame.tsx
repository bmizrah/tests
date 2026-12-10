import { useEffect, useRef, useState } from 'react'
import { LETTERS, MAX_WRONG, TOPICS, base, cleanWord, pickWord, replay, shown, status } from './word'
import { GameFrame, IconBtn, ResultCard, resultText, type Online, type Setup } from './shell'

/**
 * 🔤 Guess the word – letters, and 7 balloons: every wrong letter pops one.
 * Alone (a word by topic), two on one phone (one writes, the other guesses), or each on their own phone
 * (each writes a word for the other; take turns guessing a letter – who opens their word first wins).
 */

const HUES = [0, 40, 95, 170, 210, 265, 315]

function Balloons({ wrong, small }: { wrong: number; small?: boolean }) {
  return (
    <div dir="ltr" className={`flex justify-center ${small ? 'gap-0.5' : 'gap-1.5'}`}>
      {Array.from({ length: MAX_WRONG }, (_, i) => {
        const popped = i >= MAX_WRONG - wrong
        return (
          <span key={i} className={`balloon ${small ? 'text-base' : 'text-[2.1rem]'} ${popped ? 'balloon-popped' : ''}`} style={{ filter: `hue-rotate(${HUES[i]}deg) saturate(1.3)`, animationDelay: `${i * 0.23}s` }}>
            {popped ? <span className="balloon-pop">💥</span> : '🎈'}
          </span>
        )
      })}
    </div>
  )
}

function Slots({ word, guessed, reveal, small }: { word: string; guessed: string[]; reveal?: boolean; small?: boolean }) {
  return (
    <div className="flex flex-wrap justify-center gap-1.5">
      {shown(word, guessed, reveal).map((s, i) => s.space ? <span key={i} className={small ? 'w-2' : 'w-4'} /> : s.mark ? <span key={i} className="text-xl -mx-1 self-start">׳</span> : (
        <span key={i} className={`wd-slot ${small ? 'w-6 h-8 text-base' : 'w-9 h-12 text-2xl'} ${s.open ? 'wd-slot-open' : ''} ${reveal && !guessed.includes(base(s.ch)) ? 'text-rose-300' : ''}`}>{s.open ? s.ch : ''}</span>
      ))}
    </div>
  )
}

function Keyboard({ word, guessed, onKey, disabled }: { word: string; guessed: string[]; onKey: (l: string) => void; disabled?: boolean }) {
  const inWord = new Set([...word].map(base))
  return (
    <div className="grid grid-cols-8 gap-1.5 w-full max-w-md mx-auto">
      {LETTERS.map((l) => {
        const used = guessed.includes(l)
        return (
          <button key={l} disabled={disabled || used} onClick={() => onKey(l)}
            className={`wd-key ${used ? (inWord.has(l) ? 'wd-key-good' : 'wd-key-bad') : ''}`}>{l}</button>
        )
      })}
    </div>
  )
}

/** Writing a word for the other player. */
function WriteWord({ title, who, onDone, onBack }: { title: string; who: string; onDone: (w: string) => void; onBack: () => void }) {
  const [text, setText] = useState('')
  const w = cleanWord(text)
  return (
    <GameFrame title={title} onBack={onBack}>
      <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center">
        <div className="text-5xl">✍️</div>
        <div className="text-xl font-extrabold">{who}</div>
        <div className="text-sm text-white/70">מילה בעברית (אפשר גם שתי מילים) · 2–12 אותיות · שלא יציצו 🙈</div>
        <input value={text} onChange={(e) => setText(e.target.value)} type="password" autoComplete="off" inputMode="text" dir="rtl"
          className="w-full max-w-xs rounded-2xl bg-white text-slate-900 text-center text-2xl font-bold py-3 px-4 outline-none ring-4 ring-white/10 focus:ring-amber-300" placeholder="המילה הסודית" />
        <div className="text-xs h-4 text-white/60">{text && !w ? 'רק אותיות בעברית, 2–12' : w ? `${w.replace(/[ ׳]/g, '').length} אותיות ✓` : ''}</div>
        <button disabled={!w} onClick={() => w && onDone(w)} className="w-full max-w-xs rounded-2xl bg-gradient-to-l from-amber-400 to-orange-500 text-slate-900 font-extrabold text-lg py-3 disabled:opacity-40">🔒 זו המילה</button>
      </div>
    </GameFrame>
  )
}

function Curtain({ text, onReady }: { text: string; onReady: () => void }) {
  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center bg-[radial-gradient(ellipse_at_center,_#4c1d95,_#1e1b4b_60%,_#020617)] text-white p-6">
      <div className="text-center">
        <div className="text-7xl mb-3">🙈</div>
        <div className="text-2xl font-extrabold mb-6">{text}</div>
        <button onClick={onReady} className="rounded-2xl bg-gradient-to-l from-amber-400 to-orange-500 text-slate-900 font-extrabold text-lg px-8 py-3">מוכן/ה!</button>
      </div>
    </div>
  )
}

const streakKey = (memberId?: string) => `word-streak-${memberId ?? 'guest'}`

export function WordGame({ setup, onBack, onAgain, online }: { setup: Setup; onBack: () => void; onAgain: () => void; online?: Online }) {
  const title = '🔤 נחש את המילה'
  if (online) return <WordOnline setup={setup} online={online} onBack={onBack} title={title} />
  return <WordLocal setup={setup} onBack={onBack} onAgain={onAgain} title={title} />
}

function WordLocal({ setup, onBack, onAgain, title }: { setup: Setup; onBack: () => void; onAgain: () => void; title: string }) {
  const solo = setup.mode === 'solo'
  const [puzzle, setPuzzle] = useState<{ word: string; topic?: number } | null>(() => (solo ? pickWord(setup.level) : null))
  const [curtain, setCurtain] = useState(false)
  const [guessed, setGuessed] = useState<string[]>([])
  const [showResult, setShowResult] = useState(false)
  const [streak, setStreak] = useState(() => Number(localStorage.getItem(streakKey(setup.players[0].memberId)) ?? 0))
  const st = puzzle ? status(puzzle.word, guessed) : null
  const over = !!st && (st.solved || st.dead)
  const [writer, guesser] = setup.players

  useEffect(() => {
    if (!over) return
    if (solo) {
      const s = st!.solved ? streak + 1 : 0
      setStreak(s)
      try { localStorage.setItem(streakKey(setup.players[0].memberId), String(s)) } catch { /* ignore */ }
    }
    const t = setTimeout(() => setShowResult(true), 1300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over])

  const actions = <IconBtn label="משחק חדש" onClick={onAgain}>🔁</IconBtn>
  if (!puzzle) return <WriteWord title={title} who={`${writer.name}, כתוב/כתבי מילה ש${guesser.name} ינחש/תנחש`} onBack={onBack} onDone={(word) => { setPuzzle({ word }); setCurtain(true) }} />
  if (curtain) return <Curtain text={`עכשיו ${guesser.name} מנחש/ת!`} onReady={() => setCurtain(false)} />

  let res: { text: string; sub?: string; emoji: string; celebrate: boolean } | null = null
  if (showResult && st) {
    res = solo
      ? st.solved ? { text: 'ניחשת! 🎉', sub: `${puzzle.word}${streak > 1 ? ` · רצף של ${streak} 🔥` : ''}`, emoji: '🎉', celebrate: true } : { text: 'הבלונים נגמרו', sub: `המילה הייתה: ${puzzle.word}`, emoji: '🎈', celebrate: false }
      : st.solved ? { text: `${guesser.name} ניחש/ה!`, sub: `${puzzle.word} · נשארו ${MAX_WRONG - st.wrong} בלונים`, emoji: '🎉', celebrate: true } : { text: `${writer.name} ניצח/ה!`, sub: `המילה הייתה: ${puzzle.word}`, emoji: '🏆', celebrate: true }
  }
  return (
    <GameFrame title={title} onBack={onBack} actions={actions}>
      <div className="w-full max-w-md mx-auto flex flex-col gap-5 flex-1">
        <div className="text-center text-sm text-white/70">
          {solo ? <>נושא: <span className="font-bold text-white">{TOPICS[puzzle.topic!].icon} {TOPICS[puzzle.topic!].name}</span>{streak > 0 && <span> · רצף {streak} 🔥</span>}</> : <>{guesser.emoji} {guesser.name} מנחש/ת את המילה של {writer.emoji} {writer.name}</>}
        </div>
        <Balloons wrong={st!.wrong} />
        <div className="flex-1 flex items-center justify-center"><Slots word={puzzle.word} guessed={guessed} reveal={over} /></div>
        <Keyboard word={puzzle.word} guessed={guessed} disabled={over} onKey={(l) => setGuessed([...guessed, l])} />
      </div>
      {res && <ResultCard {...res} onAgain={onAgain} onBack={onBack} />}
    </GameFrame>
  )
}

function WordOnline({ setup, online, onBack, title }: { setup: Setup; online: Online; onBack: () => void; title: string }) {
  const me = online.me, them: 0 | 1 = me === 0 ? 1 : 0
  const secrets = online.secrets ?? [null, null]
  const both = secrets[0] && secrets[1] ? (secrets as [string, string]) : null
  const moves = online.moves as string[]
  // the word I guess = the one the other player wrote
  const words: [string, string] | null = both ? [both[1], both[0]] : null
  const rep = words ? replay(words, moves) : null
  const over = online.status === 'over' || !!rep?.over
  const myTurn = !over && !!rep && online.status === 'playing' && rep.turn === me
  const [showResult, setShowResult] = useState(false)
  const lastSeen = useRef(moves.length)
  const [flash, setFlash] = useState<'good' | 'bad' | null>(null)
  useEffect(() => {
    if (moves.length > lastSeen.current && words && rep && (moves.length - 1) % 2 === me) {
      const l = moves[moves.length - 1]
      setFlash(status(words[me], [l]).wrong ? 'bad' : 'good')
      const t = setTimeout(() => setFlash(null), 700)
      lastSeen.current = moves.length
      return () => clearTimeout(t)
    }
    lastSeen.current = moves.length
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves.length])
  useEffect(() => {
    if (!over) return
    const t = setTimeout(() => setShowResult(true), 1400)
    return () => clearTimeout(t)
  }, [over])

  const other = setup.players[them]
  const actions = <IconBtn label="לוותר" onClick={online.leave} disabled={over}>🏳️</IconBtn>
  if (!secrets[me] && !over) return <WriteWord title={title} who={`כתוב/כתבי מילה ש${other.name} ינחש/תנחש`} onBack={onBack} onDone={(w) => online.sendSecret?.(w)} />
  if (!both || !rep || !words) {
    return (
      <GameFrame title={title} onBack={onBack} actions={actions}>
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-2">
          <div className="text-white/60 text-sm">המילה שלך נעולה 🔒</div>
          <div className="text-5xl animate-bounce mt-4">{other.emoji}</div>
          <div className="text-lg font-bold thinking">{other.name} כותב/ת מילה</div>
        </div>
      </GameFrame>
    )
  }
  const mine = status(words[me], rep.guessed[me])
  const theirs = status(words[them], rep.guessed[them])
  let res = showResult ? resultText(setup, online.winner ?? rep.winner, online) : null
  if (res) res = { ...res, sub: `${res.sub ? res.sub + ' · ' : ''}המילה שלך: ${words[me]}` }
  return (
    <GameFrame title={title} onBack={onBack} actions={actions}>
      <div className="w-full max-w-md mx-auto flex flex-col gap-4 flex-1">
        <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5">
          <div className="flex items-center justify-between text-xs text-white/70 mb-1.5"><span>{other.emoji} {other.name} מנחש/ת את המילה שכתבת</span><Balloons wrong={theirs.wrong} small /></div>
          <Slots word={words[them]} guessed={rep.guessed[them]} reveal small />
        </div>
        <div className={`text-center text-sm font-bold rounded-full px-4 py-1.5 mx-auto ${myTurn ? 'bg-emerald-400 text-slate-900' : 'bg-white/10 text-white/80'}`}>
          {over ? '🏁 נגמר!' : myTurn ? '⭐ התור שלך – בחר/י אות' : <span className="thinking">⏳ {other.name} בוחר/ת אות</span>}
        </div>
        <Balloons wrong={mine.wrong} />
        <div className={`flex-1 flex items-center justify-center rounded-2xl transition ${flash === 'good' ? 'bg-emerald-400/15' : flash === 'bad' ? 'bg-rose-500/15' : ''}`}><Slots word={words[me]} guessed={rep.guessed[me]} reveal={over} /></div>
        <Keyboard word={words[me]} guessed={rep.guessed[me]} disabled={!myTurn} onKey={(l) => online.send(l)} />
      </div>
      {res && <ResultCard {...res} onBack={onBack} extra={online.extra} />}
    </GameFrame>
  )
}
