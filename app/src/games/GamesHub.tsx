import { useState, type ReactNode } from 'react'
import { useStore } from '../store'
import { clockNow } from '../lib/clock'
import type { Match, Member } from '../types'
import { GAME_TITLE, myIndex, needsSetup, rematchAfter, seriesScore, turnOf } from './matches'
import { DEFAULT_RULES, type Rules } from './checkers'
import { CheckersGame } from './CheckersGame'
import { BackgammonArt, BullsArt, CheckersArt, ChessArt, FourRowArt, MemoryArt, ReversiArt, ShipsArt, TttArt, WordArt } from './art'
import { BullsGame } from './BullsGame'
import { WordGame } from './WordGame'
import { BackgammonGame } from './BackgammonGame'
import { ChessGame } from './ChessGame'
import { TttGame } from './TttGame'
import { ReversiGame } from './ReversiGame'
import { ShipsGame } from './ShipsGame'
import { MemoryGame } from './MemoryGame'
import { FourRowGame } from './FourRowGame'
import { LEVELS, SetupSheet, asPlayer, readStats, type Online, type Player, type Setup } from './shell'

/** 🎮 The games room: games for the whole family – against each other on one phone, or against the computer. */

type GameId = Match['game']
type Mode = Setup['mode']
const GAMES: { id: GameId; title: string; blurb: string; art: () => ReactNode; tint: string; modes?: Mode[]; levelNames?: Partial<Record<'easy' | 'medium' | 'hard', string>>; levelTitle?: string; levelIn?: Mode[] }[] = [
  { id: 'chess', title: 'שחמט', blurb: 'מלך המשחקים – מט למלך של היריב', art: () => <ChessArt />, tint: 'from-slate-400/30 to-slate-800/40' },
  { id: 'backgammon', title: 'שש בש', blurb: 'קוביות, אבנים ומרוץ הביתה', art: () => <BackgammonArt />, tint: 'from-amber-700/30 to-red-900/30' },
  { id: 'checkers', title: 'דמקה', blurb: 'הקלאסיקה – לאכול, להגיע לסוף ולהפוך למלך', art: () => <CheckersArt />, tint: 'from-amber-500/30 to-orange-700/30' },
  { id: 'ships', title: 'צוללות', blurb: 'מסתירים צי ויורים – מי יטביע ראשון?', art: () => <ShipsArt />, tint: 'from-cyan-500/30 to-blue-800/30' },
  { id: 'reversi', title: 'רברסי', blurb: 'סוגרים שורה – והאבנים מתהפכות לצבע שלך', art: () => <ReversiArt />, tint: 'from-emerald-500/30 to-green-800/30' },
  { id: 'fourRow', title: 'ארבע בשורה', blurb: 'מפילים דסקיות – ארבע בשורה מנצח', art: () => <FourRowArt />, tint: 'from-sky-500/30 to-blue-700/30' },
  { id: 'ttt', title: 'איקס-עיגול', blurb: 'שלושה בשורה – קצר, מהיר ומתאים לכולם', art: () => <TttArt />, tint: 'from-violet-500/30 to-purple-800/30' },
  { id: 'memory', title: 'זיכרון', blurb: 'הופכים קלפים ומחפשים זוגות', art: () => <MemoryArt />, tint: 'from-pink-500/30 to-rose-800/30', modes: ['solo', 'two', 'online'], levelNames: { easy: '12 קלפים', medium: '16 קלפים', hard: '24 קלפים' }, levelTitle: 'כמה קלפים?', levelIn: ['solo', 'two', 'online'] },
  { id: 'bulls', title: 'בול פגיעה', blurb: 'מפצחים קוד סודי של 4 ספרות', art: () => <BullsArt />, tint: 'from-teal-400/30 to-teal-900/40', modes: ['solo', 'ai', 'online'], levelIn: ['ai'] },
  { id: 'word', title: 'נחש את המילה', blurb: 'אות אחרי אות – לפני שהבלונים מתפוצצים', art: () => <WordArt />, tint: 'from-amber-400/30 to-orange-700/30', modes: ['solo', 'two', 'online'], levelNames: { easy: 'מילים קצרות', medium: 'בינוניות', hard: 'ארוכות' }, levelTitle: 'איזה מילים?', levelIn: ['solo'] },
]

function readRules(): Rules {
  try { return { ...DEFAULT_RULES, ...JSON.parse(localStorage.getItem('checkers-rules') ?? '{}') } } catch { return DEFAULT_RULES }
}

/** A card in the family tab that opens the games room. */
export function GamesEntry({ member }: { member: Member }) {
  const { state } = useStore()
  const [open, setOpen] = useState(false)
  const waiting = (state.matches ?? []).filter((m) => needsMe(m, member.id)).length
  return (
    <>
      <button onClick={() => setOpen(true)}
        className="w-full mb-6 rounded-3xl p-4 text-right text-white bg-[radial-gradient(ellipse_at_top_left,_#6366f1,_#312e81_55%,_#1e1b4b)] shadow-lg shadow-indigo-900/30 flex items-center gap-4 active:scale-[.99]">
        <div className="flex -space-x-3 space-x-reverse shrink-0">
          <div className="w-14 h-14 rounded-2xl overflow-hidden ring-2 ring-white/30 rotate-[-6deg]"><CheckersArt /></div>
          <div className="w-14 h-14 rounded-2xl overflow-hidden ring-2 ring-white/30 rotate-[6deg]"><FourRowArt /></div>
        </div>
        <div className="flex-1">
          <div className="text-xl font-extrabold">🎮 משחקים {waiting > 0 && <span className="align-middle text-xs font-bold bg-amber-400 text-slate-900 rounded-full px-2 py-0.5 animate-pulse">{waiting} מחכים לך</span>}</div>
          <div className="text-sm text-white/80">{GAMES.length} משחקים – שחמט, שש בש, דמקה, צוללות ועוד · לבד, יחד או נגד המחשב</div>
        </div>
        <span className="text-2xl">‹</span>
      </button>
      {open && <GamesHub member={member} onClose={() => setOpen(false)} />}
    </>
  )
}

export function GamesHub({ member, onClose }: { member: Member; onClose: () => void }) {
  const { state, dispatch } = useStore()
  const [picking, setPicking] = useState<GameId | null>(null)
  /** An online game on screen: by id, or "the newest one I invited <rival> to" right after sending the invitation. */
  const [onlineOpen, setOnlineOpen] = useState<{ id?: string; rival?: string; game?: GameId; after?: number } | null>(null)
  const [playing, setPlaying] = useState<{ id: GameId; setup: Setup; round: number } | null>(null)
  const [rules, setRules] = useState<Rules>(readRules)
  const stats = readStats(member.id)
  const saveRules = (r: Rules) => { setRules(r); try { localStorage.setItem('checkers-rules', JSON.stringify(r)) } catch { /* ignore */ } }

  if (onlineOpen) {
    const all = state.matches ?? []
    let m = onlineOpen.id ? all.find((x) => x.id === onlineOpen.id)
      : all.filter((x) => x.by === member.id && x.game === onlineOpen.game && x.players.includes(onlineOpen.rival!) && x.at >= onlineOpen.after!).sort((a, b) => b.at - a.at)[0]
    // 🔁 once the next round has started, both phones move on to it
    for (let next = m && rematchAfter(all, m.id); next && (next.status === 'playing' || next.status === 'over'); next = rematchAfter(all, next.id)) m = next
    return <OnlineMatch key={m?.id ?? 'new'} match={m} member={member} rules={rules} onBack={() => setOnlineOpen(null)} />
  }

  if (playing) {
    const back = () => setPlaying(null)
    const again = () => setPlaying({ ...playing, round: playing.round + 1 })
    const p = { key: playing.round, setup: playing.setup, onBack: back, onAgain: again }
    switch (playing.id) {
      case 'checkers': return <CheckersGame {...p} rules={rules} />
      case 'fourRow': return <FourRowGame {...p} />
      case 'ttt': return <TttGame {...p} />
      case 'reversi': return <ReversiGame {...p} />
      case 'ships': return <ShipsGame {...p} />
      case 'memory': return <MemoryGame {...p} />
      case 'bulls': return <BullsGame {...p} />
      case 'word': return <WordGame {...p} />
      case 'backgammon': return <BackgammonGame {...p} />
      case 'chess': return <ChessGame {...p} />
    }
  }

  const game = GAMES.find((g) => g.id === picking)
  const toggle = (k: keyof Rules, label: string, hint: string) => (
    <button onClick={() => saveRules({ ...rules, [k]: !rules[k] })} className="w-full flex items-center gap-3 rounded-xl bg-white/5 border border-white/10 px-3 py-2 mb-1.5 text-right">
      <span className={`w-10 h-6 rounded-full p-0.5 transition ${rules[k] ? 'bg-emerald-400' : 'bg-white/20'}`}>
        <span className={`block w-5 h-5 rounded-full bg-white transition ${rules[k] ? '-translate-x-4' : ''}`} />
      </span>
      <span className="flex-1"><span className="block text-sm font-semibold">{label}</span><span className="block text-[11px] text-white/60">{hint}</span></span>
    </button>
  )

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[radial-gradient(ellipse_at_top,_#312e81_0%,_#1e1b4b_45%,_#0f172a_100%)] text-white">
      <div className="max-w-xl mx-auto px-4 pt-4 pb-12">
        <div className="flex items-center gap-2 mb-6">
          <button onClick={onClose} className="rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold active:scale-95">→ חזרה</button>
          <div className="flex-1" />
        </div>
        <div className="text-center mb-7">
          <div className="text-5xl mb-2">🎮</div>
          <h1 className="text-3xl font-extrabold">חדר המשחקים</h1>
          <p className="text-white/70 text-sm mt-1">משחקים לכל המשפחה – לטיולים, לערב, או סתם כשמשעמם</p>
        </div>

        <OnlineLobby member={member} onOpen={(id) => setOnlineOpen({ id })} />

        <div className="grid gap-4">
          {GAMES.map((g) => {
            const s = stats[g.id] ?? {}
            const wins = LEVELS.map((l) => ({ ...l, w: s[l.id]?.w ?? 0 })).filter((x) => x.w > 0)
            return (
              <button key={g.id} onClick={() => setPicking(g.id)}
                className={`rounded-3xl p-3 flex items-center gap-4 text-right bg-gradient-to-l ${g.tint} border border-white/15 backdrop-blur shadow-xl active:scale-[.99] transition`}>
                <div className="w-28 h-28 rounded-2xl overflow-hidden shrink-0 shadow-lg ring-1 ring-white/20">{g.art()}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-xl font-extrabold">{g.title}</div>
                  <div className="text-sm text-white/75 leading-snug">{g.blurb}</div>
                  <div className="text-xs text-amber-200 mt-1.5 h-4">
                    {wins.length ? `🏆 ניצחת את המחשב: ${wins.map((w) => `${w.icon} ${w.label} ×${w.w}`).join(' · ')}` : ''}
                  </div>
                </div>
                <span className="rounded-full bg-white text-indigo-900 font-extrabold w-10 h-10 flex items-center justify-center shrink-0">▶</span>
              </button>
            )
          })}
        </div>
        <p className="text-center text-xs text-white/40 mt-8">רוצים עוד משחק? תגידו להורים ✨</p>
      </div>

      {game && (
        <SetupSheet me={member} title={game.title} art={game.art()} onClose={() => setPicking(null)} modes={game.modes} levelNames={game.levelNames} levelTitle={game.levelTitle} levelIn={game.levelIn}
          onStart={(setup) => {
            setPicking(null)
            if (setup.mode === 'online') {
              const after = clockNow() - 60_000
              dispatch({ type: 'matchInvite', from: member.id, to: setup.rival!, game: game.id, fromFirst: setup.meFirst !== false, rules: game.id === 'checkers' ? rules : undefined, level: game.id === 'memory' ? setup.level : undefined })
              setOnlineOpen({ rival: setup.rival, game: game.id, after })
            } else setPlaying({ id: game.id, setup, round: 0 })
          }}
          extra={game.id === 'checkers' ? (
            <details className="mb-5">
              <summary className="text-sm text-white/70 cursor-pointer mb-2">⚙️ חוקי המשחק</summary>
              {toggle('mustCapture', 'חובת אכילה', 'אם אפשר לאכול – חייבים')}
              {toggle('menCaptureBack', 'המשך אכילה אחורה', 'חייל מתחיל לאכול רק קדימה; אחרי אכילה אפשר להמשיך גם אחורה')}
              {toggle('flyingKings', 'מלך עף', 'מלך זז כמה משבצות שרוצה באלכסון')}
            </details>
          ) : undefined} />
      )}
    </div>
  )
}

// ---------------- 📱 phone to phone ----------------

/** An invitation to me, or a game where it's my turn. */
const needsMe = (m: Match, me: string) => {
  const i = myIndex(m, me)
  return i >= 0 && ((m.status === 'invited' && m.by !== me) || needsSetup(m, me) || (m.status === 'playing' && turnOf(m) === i))
}

function OnlineLobby({ member, onOpen }: { member: Member; onOpen: (id: string) => void }) {
  const { state, dispatch } = useStore()
  const name = (id: string) => state.members.find((m) => m.id === id)
  const mine = (state.matches ?? [])
    .filter((m) => myIndex(m, member.id) >= 0 && (m.status === 'invited' || m.status === 'playing'))
    .sort((a, b) => Number(needsMe(b, member.id)) - Number(needsMe(a, member.id)) || b.updatedAt - a.updatedAt)
  if (!mine.length) return null
  return (
    <div className="mb-7">
      <div className="text-sm font-bold text-white/80 mb-2 px-1">📱 משחקים בין טלפונים</div>
      <div className="grid gap-2">
        {mine.map((m) => {
          const other = name(m.players.find((id) => id !== member.id)!)
          const me = myIndex(m, member.id)
          const invitedMe = m.status === 'invited' && m.by !== member.id
          const placing = needsSetup(m, member.id)
          const SETUP_TEXT: Partial<Record<GameId, [string, string]>> = { ships: ['🚢 סדר/י את הצי שלך', 'מסדר/ת את הצי'], bulls: ['🔐 בחר/י קוד סודי', 'בוחר/ת קוד'], word: ['✍️ כתוב/כתבי מילה', 'כותב/ת מילה'] }
          const myTurn = placing || (m.status === 'playing' && turnOf(m) === me)
          return (
            <div key={m.id} className={`rounded-2xl p-3 flex items-center gap-3 border ${invitedMe || myTurn ? 'bg-amber-400/15 border-amber-300/50' : 'bg-white/5 border-white/10'}`}>
              <span className="text-3xl">{other?.emoji}</span>
              <button className="flex-1 min-w-0 text-right" onClick={() => m.status === 'playing' && onOpen(m.id)} disabled={m.status !== 'playing'}>
                <div className="font-bold">{GAME_TITLE[m.game]} {invitedMe ? `– ${other?.name} ${m.rematchOf ? 'רוצה עוד סיבוב!' : 'מזמין/ה אותך!'}` : `נגד ${other?.name}`}</div>
                <div className={`text-xs ${myTurn ? 'text-amber-300 font-bold' : 'text-white/60'}`}>
                  {invitedMe ? 'רוצה לשחק?' : m.status === 'invited' ? 'מחכים שיאשר/תאשר…' : placing ? SETUP_TEXT[m.game]![0] : myTurn ? '⭐ התור שלך – לחצו לשחק' : SETUP_TEXT[m.game] && turnOf(m) === null ? `${other?.name} ${SETUP_TEXT[m.game]![1]}` : `התור של ${other?.name}`}
                </div>
              </button>
              {invitedMe ? (
                <div className="flex gap-1.5 shrink-0">
                  <button className="rounded-xl bg-emerald-400 text-slate-900 font-bold px-3 py-2 text-sm" onClick={() => { dispatch({ type: 'matchAnswer', id: m.id, memberId: member.id, accept: true }); onOpen(m.id) }}>▶ לשחק</button>
                  <button className="rounded-xl bg-white/10 px-2.5 py-2 text-sm" onClick={() => dispatch({ type: 'matchAnswer', id: m.id, memberId: member.id, accept: false })}>לא עכשיו</button>
                </div>
              ) : m.status === 'invited' ? (
                <button className="rounded-xl bg-white/10 px-3 py-2 text-sm shrink-0" onClick={() => dispatch({ type: 'matchLeave', id: m.id, memberId: member.id })}>ביטול</button>
              ) : (
                <button className="rounded-full bg-white text-indigo-900 font-extrabold w-10 h-10 shrink-0" onClick={() => onOpen(m.id)} aria-label="לשחק">▶</button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function OnlineMatch({ match, member, rules, onBack }: { match?: Match; member: Member; rules: Rules; onBack: () => void }) {
  const { state, dispatch } = useStore()
  const frame = (children: ReactNode) => (
    <div className="fixed inset-0 z-40 bg-[radial-gradient(ellipse_at_top,_#312e81_0%,_#1e1b4b_45%,_#0f172a_100%)] text-white flex items-center justify-center p-6">
      <div className="text-center max-w-xs">{children}<button onClick={onBack} className="mt-6 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold">→ למשחקים</button></div>
    </div>
  )
  if (!match) return frame(<div className="text-white/70 thinking">שולחים הזמנה</div>)
  const players = match.players.map((id) => {
    const m = state.members.find((x) => x.id === id)
    return m ? asPlayer(m) : ({ name: '?', emoji: '🙂' } as Player)
  }) as [Player, Player]
  const me = myIndex(match, member.id)
  const other = players[me === 0 ? 1 : 0]
  if (me < 0) return frame(<div>המשחק הזה לא שלך</div>)
  if (match.status === 'invited') {
    return frame(match.by === member.id ? (
      <>
        <div className="text-6xl mb-3 animate-bounce">{other.emoji}</div>
        <div className="text-xl font-extrabold mb-1">ההזמנה נשלחה ל{other.name}!</div>
        <div className="text-white/70 text-sm thinking">מחכים שיאשר/תאשר</div>
        <div className="text-white/50 text-xs mt-3">אפשר לחזור למשחקים – כשיאשרו, תקבל/י הודעה</div>
        <button onClick={() => { dispatch({ type: 'matchLeave', id: match.id, memberId: member.id }); onBack() }} className="mt-4 block mx-auto text-sm text-rose-300">לבטל את ההזמנה</button>
      </>
    ) : (
      <>
        <div className="text-6xl mb-3">{other.emoji}</div>
        <div className="text-xl font-extrabold mb-4">{other.name} מזמין/ה אותך ל{GAME_TITLE[match.game]}</div>
        <button onClick={() => dispatch({ type: 'matchAnswer', id: match.id, memberId: member.id, accept: true })} className="w-full rounded-2xl bg-gradient-to-l from-amber-400 to-orange-500 text-slate-900 font-extrabold py-3">▶ לשחק!</button>
      </>
    ))
  }
  if (match.status === 'declined' || match.status === 'cancelled') {
    return frame(<><div className="text-5xl mb-3">🙂</div><div className="text-lg font-bold">{match.status === 'declined' ? `${other.name} לא יכול/ה עכשיו` : 'ההזמנה בוטלה'}</div><div className="text-white/60 text-sm mt-1">אפשר לנסות שוב אחר כך</div></>)
  }
  const setup: Setup = { mode: 'online', level: 'medium', players }
  const online: Online = {
    moves: match.moves, me: me as 0 | 1, status: match.status, winner: match.winner, resigned: match.resigned, rules: match.rules,
    send: (move) => dispatch({ type: 'matchMove', id: match.id, memberId: member.id, move }),
    leave: () => { if (confirm('לוותר על המשחק? המשחק ייגמר ו' + other.name + ' ינצח/תנצח')) dispatch({ type: 'matchLeave', id: match.id, memberId: member.id }) },
    fleets: [match.fleets?.[match.players[0]] ?? null, match.fleets?.[match.players[1]] ?? null],
    sendFleet: (fleet) => dispatch({ type: 'matchSetup', id: match.id, memberId: member.id, fleet }),
    level: match.level, seed: match.seed ?? match.id,
    secrets: [match.secrets?.[match.players[0]] ?? null, match.secrets?.[match.players[1]] ?? null],
    sendSecret: (secret) => dispatch({ type: 'matchSetup', id: match.id, memberId: member.id, secret }),
    extra: <Rematch match={match} member={member} players={players} />,
  }
  const p = { setup, online, onBack, onAgain: onBack }
  const s = seriesScore(match)
  const pill = s.rounds > 0 && match.status === 'playing' && (
    <div className="fixed bottom-2 inset-x-0 z-50 flex justify-center pointer-events-none">
      <div className="rounded-full bg-black/60 backdrop-blur px-3 py-1 text-xs font-bold text-white shadow-lg">
        סיבוב {s.round} · {member.emoji} {s.wins[member.id] ?? 0} – {s.wins[match.players[me === 0 ? 1 : 0]] ?? 0} {other.emoji}
      </div>
    </div>
  )
  return <>{pill}<Game match={match} p={p} rules={rules} /></>
}

function Game({ match, p, rules }: { match: Match; p: { setup: Setup; online: Online; onBack: () => void; onAgain: () => void }; rules: Rules }) {
  switch (match.game) {
    case 'checkers': return <CheckersGame {...p} rules={(match.rules as Rules | undefined) ?? rules} />
    case 'fourRow': return <FourRowGame {...p} />
    case 'ttt': return <TttGame {...p} />
    case 'reversi': return <ReversiGame {...p} />
    case 'ships': return <ShipsGame {...p} />
    case 'memory': return <MemoryGame {...p} />
    case 'bulls': return <BullsGame {...p} />
    case 'word': return <WordGame {...p} />
    case 'backgammon': return <BackgammonGame {...p} />
    case 'chess': return <ChessGame {...p} />
  }
}

/** 🔁 On the result card of a phone-to-phone game: the score of this series, and "play again". */
function Rematch({ match, member, players }: { match: Match; member: Member; players: [Player, Player] }) {
  const { state, dispatch } = useStore()
  const me = myIndex(match, member.id) as 0 | 1
  const meP = players[me], otherP = players[me === 0 ? 1 : 0]
  const otherId = match.players[me === 0 ? 1 : 0]
  const s = seriesScore(match)
  const next = rematchAfter(state.matches, match.id)
  const again = () => dispatch({ type: 'matchRematch', id: match.id, memberId: member.id })
  const mine = s.wins[member.id] ?? 0, theirs = s.wins[otherId] ?? 0
  return (
    <div className="mt-3">
      <div className="rounded-2xl bg-slate-900 text-white px-3 py-2.5">
        <div className="text-[11px] text-white/60 mb-1">{s.rounds === 1 ? 'תוצאה' : `תוצאה אחרי ${s.rounds} סיבובים`}</div>
        <div className="flex items-center justify-center gap-3 font-extrabold">
          <span className="flex-1 truncate text-left text-sm">{meP.emoji} {meP.name}</span>
          <span className="text-3xl tabular-nums" dir="ltr">{theirs} : {mine}</span>
          <span className="flex-1 truncate text-right text-sm">{otherP.name} {otherP.emoji}</span>
        </div>
        {s.draws > 0 && <div className="text-[11px] text-white/60 mt-0.5">🤝 תיקו: {s.draws}</div>}
      </div>
      <div className="mt-3">
        {!next || next.status === 'declined' || next.status === 'cancelled' ? (
          <>
            {next?.status === 'declined' && <div className="text-xs text-slate-500 mb-1.5">{next.by === member.id ? `${otherP.name} לא יכול/ה עכשיו` : 'אמרת לא הפעם'}</div>}
            <button onClick={again} className="w-full rounded-2xl bg-gradient-to-l from-indigo-600 to-violet-600 text-white font-bold py-3 active:scale-[.98]">🔁 עוד סיבוב!</button>
          </>
        ) : next.status === 'invited' && next.by === member.id ? (
          <div className="rounded-2xl bg-indigo-50 text-indigo-900 py-3 text-sm font-bold">
            <span className="thinking">⏳ מחכים ש{otherP.name} י/תסכים</span>
            <button onClick={() => dispatch({ type: 'matchLeave', id: next.id, memberId: member.id })} className="block mx-auto mt-1 text-xs font-normal text-rose-500">ביטול</button>
          </div>
        ) : next.status === 'invited' ? (
          <div className="grid gap-1.5">
            <div className="text-sm font-bold text-indigo-700 animate-pulse">{otherP.emoji} {otherP.name} רוצה עוד סיבוב!</div>
            <button onClick={again} className="w-full rounded-2xl bg-gradient-to-l from-amber-400 to-orange-500 text-slate-900 font-extrabold py-3 active:scale-[.98]">▶ כן, עוד סיבוב!</button>
            <button onClick={() => dispatch({ type: 'matchAnswer', id: next.id, memberId: member.id, accept: false })} className="text-xs text-slate-500">לא עכשיו</button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
