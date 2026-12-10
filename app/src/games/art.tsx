/** 🎨 Card illustrations for the games room – vector drawings, sharp at any size. */

const SQ = 21
const O = 18 // board origin inside the frame

function PieceSvg({ cx, cy, side, king }: { cx: number; cy: number; side: 1 | -1; king?: boolean }) {
  const face = side === 1 ? 'url(#art-pc-light)' : 'url(#art-pc-dark)'
  const edge = side === 1 ? '#a3865a' : '#45050a'
  const groove = side === 1 ? 'rgba(120,90,50,.35)' : 'rgba(0,0,0,.4)'
  const disc = (y: number) => (
    <g>
      <circle cx={cx} cy={y + 1.8} r={8.2} fill={edge} />
      <circle cx={cx} cy={y} r={8.2} fill={face} />
      <circle cx={cx} cy={y} r={5.8} fill="none" stroke={groove} strokeWidth={0.7} />
      <circle cx={cx} cy={y} r={3.4} fill="none" stroke={groove} strokeWidth={0.6} />
      <ellipse cx={cx - 2.6} cy={y - 3.2} rx={2.6} ry={1.5} fill="rgba(255,255,255,.55)" />
    </g>
  )
  return (
    <g>
      <ellipse cx={cx + 1} cy={cy + (king ? 6.5 : 4.5)} rx={8.6} ry={3.2} fill="rgba(0,0,0,.35)" />
      {king ? <>{disc(cy + 2)}{disc(cy - 2.6)}
        <path transform={`translate(${cx - 6} ${cy - 9.6}) scale(.5)`} d="M3 8.5 7.5 12 12 5l4.5 7L21 8.5 19 18H5L3 8.5Z" fill="url(#art-gold)" stroke="#7c4a03" strokeWidth="1.4" strokeLinejoin="round" />
      </> : disc(cy)}
    </g>
  )
}

export function CheckersArt() {
  const pieces: [number, number, 1 | -1, boolean?][] = [[0, 1, -1], [0, 3, -1], [1, 0, -1], [2, 1, -1], [3, 0, 1], [3, 2, 1], [2, 3, 1], [1, 2, 1, true]]
  return (
    <svg viewBox="0 0 120 120" className="w-full h-full block" aria-hidden>
      <defs>
        <linearGradient id="art-bg-c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fde68a" /><stop offset="1" stopColor="#f59e0b" /></linearGradient>
        <linearGradient id="art-wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7c4a1e" /><stop offset=".6" stopColor="#4a2a10" /><stop offset="1" stopColor="#2c1705" /></linearGradient>
        <radialGradient id="art-pc-light" cx=".4" cy=".35" r=".75"><stop offset="0" stopColor="#fffdf6" /><stop offset=".55" stopColor="#f0e2c4" /><stop offset="1" stopColor="#bea372" /></radialGradient>
        <radialGradient id="art-pc-dark" cx=".4" cy=".35" r=".75"><stop offset="0" stopColor="#ef5a5e" /><stop offset=".5" stopColor="#b4171e" /><stop offset="1" stopColor="#56070b" /></radialGradient>
        <linearGradient id="art-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff3b0" /><stop offset=".45" stopColor="#f5c542" /><stop offset="1" stopColor="#b7791f" /></linearGradient>
      </defs>
      <rect width="120" height="120" fill="url(#art-bg-c)" />
      <circle cx="100" cy="18" r="30" fill="rgba(255,255,255,.25)" />
      <g transform="rotate(-9 60 62)">
        <rect x="9" y="13" width="102" height="102" rx="9" fill="rgba(0,0,0,.25)" />
        <rect x="9" y="9" width="102" height="102" rx="9" fill="url(#art-wood)" />
        <rect x="14" y="14" width="92" height="92" rx="4" fill="#f3e2bf" stroke="rgba(212,175,55,.55)" strokeWidth="1" />
        {Array.from({ length: 16 }, (_, i) => {
          const r = Math.floor(i / 4), c = i % 4
          return (r + c) % 2 === 1 ? <rect key={i} x={O + c * SQ} y={O + r * SQ} width={SQ} height={SQ} fill="#7a4b27" /> : null
        })}
        {pieces.map(([r, c, side, king], i) => <PieceSvg key={i} cx={O + c * SQ + SQ / 2} cy={O + r * SQ + SQ / 2} side={side} king={king} />)}
      </g>
    </svg>
  )
}

export function FourRowArt() {
  // rows top → bottom, 0 empty, 1 red, 2 yellow
  const grid = [
    [0, 0, 0, 0, 0],
    [0, 0, 2, 0, 0],
    [0, 1, 1, 2, 0],
    [2, 1, 2, 1, 1],
  ]
  const hole = (c: number, r: number) => ({ cx: 26 + c * 17, cy: 52 + r * 16 })
  return (
    <svg viewBox="0 0 120 120" className="w-full h-full block" aria-hidden>
      <defs>
        <linearGradient id="art-bg-f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a5f3fc" /><stop offset="1" stopColor="#6366f1" /></linearGradient>
        <linearGradient id="art-board" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3b82f6" /><stop offset="1" stopColor="#1e40af" /></linearGradient>
        <radialGradient id="art-red" cx=".38" cy=".32" r=".75"><stop offset="0" stopColor="#fecaca" /><stop offset=".3" stopColor="#ef4444" /><stop offset="1" stopColor="#991b1b" /></radialGradient>
        <radialGradient id="art-yellow" cx=".38" cy=".32" r=".75"><stop offset="0" stopColor="#fef9c3" /><stop offset=".35" stopColor="#facc15" /><stop offset="1" stopColor="#a16207" /></radialGradient>
      </defs>
      <rect width="120" height="120" fill="url(#art-bg-f)" />
      <circle cx="18" cy="16" r="26" fill="rgba(255,255,255,.25)" />
      {/* the falling disc */}
      <g opacity=".5"><rect x="58" y="10" width="2" height="12" rx="1" fill="#fff" /><rect x="66" y="6" width="2" height="10" rx="1" fill="#fff" /></g>
      <circle cx="60" cy="30" r="7.2" fill="url(#art-red)" stroke="rgba(0,0,0,.2)" strokeWidth=".6" />
      <rect x="12" y="42" width="96" height="70" rx="9" fill="rgba(0,0,0,.25)" transform="translate(0 4)" />
      <rect x="12" y="42" width="96" height="70" rx="9" fill="url(#art-board)" />
      <rect x="12" y="42" width="96" height="4" rx="2" fill="rgba(255,255,255,.25)" />
      {grid.map((row, r) => row.map((v, c) => {
        const { cx, cy } = hole(c, r)
        return (
          <g key={`${r}-${c}`}>
            <circle cx={cx} cy={cy} r={6.8} fill="#0b1440" />
            {v !== 0 && <circle cx={cx} cy={cy} r={6.4} fill={v === 1 ? 'url(#art-red)' : 'url(#art-yellow)'} />}
            {v !== 0 && <ellipse cx={cx - 1.8} cy={cy - 2.2} rx={1.8} ry={1.1} fill="rgba(255,255,255,.55)" />}
          </g>
        )
      }))}
    </svg>
  )
}

export function TttArt() {
  const X = (x: number, y: number) => <path d={`M${x - 8} ${y - 8} L${x + 8} ${y + 8} M${x + 8} ${y - 8} L${x - 8} ${y + 8}`} stroke="url(#art-tx)" strokeWidth="6" strokeLinecap="round" />
  const O = (x: number, y: number) => <circle cx={x} cy={y} r="9" stroke="url(#art-to)" strokeWidth="6" fill="none" />
  const c = [30, 60, 90]
  return (
    <svg viewBox="0 0 120 120" className="w-full h-full block" aria-hidden>
      <defs>
        <linearGradient id="art-bg-t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c4b5fd" /><stop offset="1" stopColor="#6d28d9" /></linearGradient>
        <linearGradient id="art-tx" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#bae6fd" /><stop offset="1" stopColor="#2563eb" /></linearGradient>
        <linearGradient id="art-to" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fbcfe8" /><stop offset="1" stopColor="#db2777" /></linearGradient>
      </defs>
      <rect width="120" height="120" fill="url(#art-bg-t)" />
      <circle cx="100" cy="20" r="28" fill="rgba(255,255,255,.18)" />
      <rect x="14" y="14" width="92" height="92" rx="16" fill="rgba(255,255,255,.14)" stroke="rgba(255,255,255,.3)" />
      {[45, 75].map((v) => <g key={v}><rect x={v - 1.5} y="20" width="3" height="80" rx="1.5" fill="rgba(255,255,255,.55)" /><rect x="20" y={v - 1.5} width="80" height="3" rx="1.5" fill="rgba(255,255,255,.55)" /></g>)}
      {X(c[0], c[0])}{O(c[1], c[0])}{X(c[1], c[1])}{O(c[2], c[1])}{X(c[2], c[2])}{O(c[0], c[2])}
      <line x1="24" y1="24" x2="96" y2="96" stroke="#fde047" strokeWidth="3.5" strokeLinecap="round" opacity=".9" />
    </svg>
  )
}

export function ReversiArt() {
  const cells: [number, number, 1 | 2][] = [[1, 1, 1], [1, 2, 2], [2, 1, 2], [2, 2, 1], [0, 2, 1], [3, 1, 2], [1, 3, 1], [2, 0, 2], [0, 1, 2]]
  return (
    <svg viewBox="0 0 120 120" className="w-full h-full block" aria-hidden>
      <defs>
        <linearGradient id="art-bg-r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#86efac" /><stop offset="1" stopColor="#15803d" /></linearGradient>
        <radialGradient id="art-felt" cx=".4" cy=".3" r=".9"><stop offset="0" stopColor="#22a06b" /><stop offset="1" stopColor="#0b5c3a" /></radialGradient>
        <radialGradient id="art-rd" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#6b7280" /><stop offset=".4" stopColor="#27272a" /><stop offset="1" stopColor="#09090b" /></radialGradient>
        <radialGradient id="art-rl" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#fff" /><stop offset=".45" stopColor="#f4f4f5" /><stop offset="1" stopColor="#b4b4bc" /></radialGradient>
      </defs>
      <rect width="120" height="120" fill="url(#art-bg-r)" />
      <g transform="rotate(8 60 60)">
        <rect x="14" y="18" width="92" height="92" rx="8" fill="rgba(0,0,0,.25)" />
        <rect x="14" y="14" width="92" height="92" rx="8" fill="#27272a" />
        <rect x="19" y="19" width="82" height="82" rx="3" fill="url(#art-felt)" />
        {[1, 2, 3].map((k) => <g key={k}><line x1={19 + k * 20.5} y1="19" x2={19 + k * 20.5} y2="101" stroke="rgba(0,0,0,.3)" /><line x1="19" y1={19 + k * 20.5} x2="101" y2={19 + k * 20.5} stroke="rgba(0,0,0,.3)" /></g>)}
        {cells.map(([r, c, p], i) => (
          <g key={i}>
            <circle cx={29.25 + c * 20.5} cy={31.5 + r * 20.5} r="8" fill="rgba(0,0,0,.35)" />
            <circle cx={29.25 + c * 20.5} cy={29.25 + r * 20.5} r="8" fill={p === 1 ? 'url(#art-rd)' : 'url(#art-rl)'} />
          </g>
        ))}
        {/* a disc mid-flip */}
        <ellipse cx={29.25 + 3 * 20.5} cy={29.25 + 3 * 20.5 - 6} rx="3.2" ry="8.5" fill="url(#art-rl)" stroke="#3f3f46" strokeWidth=".8" />
      </g>
    </svg>
  )
}

export function ShipsArt() {
  return (
    <svg viewBox="0 0 120 120" className="w-full h-full block" aria-hidden>
      <defs>
        <linearGradient id="art-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#38bdf8" /><stop offset=".5" stopColor="#0369a1" /><stop offset="1" stopColor="#082f49" /></linearGradient>
        <linearGradient id="art-hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e2e8f0" /><stop offset=".55" stopColor="#64748b" /><stop offset="1" stopColor="#1e293b" /></linearGradient>
        <radialGradient id="art-boom" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#fff7ae" /><stop offset=".35" stopColor="#f97316" /><stop offset=".7" stopColor="#dc2626" /><stop offset="1" stopColor="rgba(220,38,38,0)" /></radialGradient>
      </defs>
      <rect width="120" height="120" fill="url(#art-sea)" />
      {Array.from({ length: 9 }, (_, k) => <g key={k} stroke="rgba(255,255,255,.12)"><line x1={k * 13.3} y1="0" x2={k * 13.3} y2="120" /><line x1="0" y1={k * 13.3} x2="120" y2={k * 13.3} /></g>)}
      {/* the submarine */}
      <g transform="translate(14 58)">
        <rect x="0" y="12" width="78" height="20" rx="10" fill="url(#art-hull)" />
        <rect x="30" y="2" width="20" height="14" rx="4" fill="url(#art-hull)" />
        <rect x="38" y="-6" width="3" height="10" rx="1.5" fill="#94a3b8" />
        {[14, 26, 58].map((x) => <circle key={x} cx={x} cy="22" r="3" fill="#fde68a" stroke="#334155" strokeWidth="1" />)}
      </g>
      {/* splashes and a hit */}
      <circle cx="98" cy="28" r="5" fill="#fff" opacity=".9" /><circle cx="98" cy="28" r="9" fill="none" stroke="#fff" strokeOpacity=".5" />
      <circle cx="26" cy="30" r="4" fill="#fff" opacity=".85" />
      <circle cx="80" cy="76" r="15" fill="url(#art-boom)" />
      {/* a target */}
      <g stroke="#fde047" strokeWidth="2.5" fill="none" opacity=".95"><circle cx="58" cy="26" r="11" /><line x1="58" y1="9" x2="58" y2="43" /><line x1="41" y1="26" x2="75" y2="26" /></g>
    </svg>
  )
}

export function MemoryArt() {
  const card = (x: number, y: number, rot: number, face?: string) => (
    <g transform={`rotate(${rot} ${x + 17} ${y + 22})`}>
      <rect x={x + 1} y={y + 3} width="34" height="44" rx="6" fill="rgba(0,0,0,.25)" />
      <rect x={x} y={y} width="34" height="44" rx="6" fill={face ? '#ffffff' : 'url(#art-mback)'} stroke={face ? '#a7f3d0' : 'rgba(255,255,255,.4)'} strokeWidth="2" />
      {face ? <text x={x + 17} y={y + 29} fontSize="20" textAnchor="middle">{face}</text> : <circle cx={x + 17} cy={y + 22} r="6" fill="rgba(255,255,255,.3)" />}
    </g>
  )
  return (
    <svg viewBox="0 0 120 120" className="w-full h-full block" aria-hidden>
      <defs>
        <linearGradient id="art-bg-m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fbcfe8" /><stop offset="1" stopColor="#be185d" /></linearGradient>
        <linearGradient id="art-mback" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8b5cf6" /><stop offset="1" stopColor="#312e81" /></linearGradient>
      </defs>
      <rect width="120" height="120" fill="url(#art-bg-m)" />
      <circle cx="20" cy="100" r="30" fill="rgba(255,255,255,.15)" />
      {card(10, 12, -10)}{card(44, 8, 0, '🦊')}{card(78, 14, 10)}
      {card(14, 62, -6, '🦊')}{card(48, 64, 4)}{card(80, 62, 12)}
    </svg>
  )
}

export function BullsArt() {
  return (
    <svg viewBox="0 0 120 120" className="w-full h-full block" aria-hidden>
      <defs>
        <linearGradient id="art-bg-b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#99f6e4" /><stop offset="1" stopColor="#0f766e" /></linearGradient>
        <linearGradient id="art-safe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#475569" /><stop offset="1" stopColor="#0f172a" /></linearGradient>
        <linearGradient id="art-tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fefce8" /><stop offset="1" stopColor="#d6d3d1" /></linearGradient>
      </defs>
      <rect width="120" height="120" fill="url(#art-bg-b)" />
      <circle cx="100" cy="18" r="26" fill="rgba(255,255,255,.18)" />
      <rect x="12" y="22" width="96" height="78" rx="12" fill="url(#art-safe)" stroke="#94a3b8" strokeWidth="2.5" />
      <rect x="14" y="88" width="92" height="10" rx="5" fill="rgba(0,0,0,.25)" />
      {['4', '7', '1', '9'].map((d, i) => (
        <g key={i}>
          <rect x={20 + i * 21} y="34" width="17" height="24" rx="4" fill="url(#art-tile)" stroke="#78716c" strokeWidth="1" />
          <text x={28.5 + i * 21} y="52" fontSize="17" fontWeight="900" textAnchor="middle" fill="#1c1917">{d}</text>
        </g>
      ))}
      {[0, 1, 2, 3].map((i) => <circle key={i} cx={34 + i * 17} cy="74" r="6" fill={i < 2 ? '#22c55e' : i === 2 ? '#facc15' : '#1e293b'} stroke="rgba(0,0,0,.4)" />)}
      {[0, 1].map((i) => <circle key={`g${i}`} cx={34 + i * 17} cy="74" r="9" fill="#22c55e" opacity=".25" />)}
    </svg>
  )
}

export function WordArt() {
  const balloon = (x: number, y: number, c1: string, c2: string, r: number) => (
    <g>
      <path d={`M${x} ${y + 14} q -3 10 2 20 q 3 8 -1 16`} stroke="rgba(255,255,255,.7)" strokeWidth="1.2" fill="none" />
      <ellipse cx={x} cy={y} rx="11" ry="14" fill={c1} transform={`rotate(${r} ${x} ${y})`} />
      <ellipse cx={x - 4} cy={y - 5} rx="3" ry="5" fill="rgba(255,255,255,.55)" transform={`rotate(${r} ${x} ${y})`} />
      <path d={`M${x - 3} ${y + 14} l3 4 l3 -4 z`} fill={c2} />
    </g>
  )
  return (
    <svg viewBox="0 0 120 120" className="w-full h-full block" aria-hidden>
      <defs><linearGradient id="art-bg-w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fde68a" /><stop offset="1" stopColor="#ea580c" /></linearGradient></defs>
      <rect width="120" height="120" fill="url(#art-bg-w)" />
      {balloon(26, 26, '#ef4444', '#b91c1c', -10)}{balloon(50, 20, '#3b82f6', '#1d4ed8', 0)}{balloon(74, 26, '#22c55e', '#15803d', 8)}{balloon(97, 22, '#a855f7', '#7e22ce', 14)}
      {['ת', '', 'ו', 'ל'].map((ch, i) => (
        <g key={i}>
          <rect x={14 + i * 24} y="76" width="20" height="26" rx="5" fill={ch ? '#fff' : 'rgba(255,255,255,.35)'} stroke="#9a3412" strokeWidth="1.5" />
          <text x={24 + i * 24} y="95" fontSize="17" fontWeight="900" textAnchor="middle" fill="#7c2d12">{ch}</text>
        </g>
      ))}
    </svg>
  )
}

export function BackgammonArt() {
  const tri = (x: number, top: boolean, c: string) => <polygon points={top ? `${x},12 ${x + 14},12 ${x + 7},54` : `${x},108 ${x + 14},108 ${x + 7},66`} fill={c} />
  const chk = (cx: number, cy: number, light: boolean) => (
    <g><circle cx={cx + 1} cy={cy + 1.5} r="7" fill="rgba(0,0,0,.35)" /><circle cx={cx} cy={cy} r="7" fill={light ? 'url(#art-ivory)' : 'url(#art-ruby)'} stroke={light ? '#9a8458' : '#1c0505'} strokeWidth="1" /><circle cx={cx} cy={cy} r="4" fill="none" stroke="rgba(0,0,0,.25)" strokeWidth=".8" /></g>
  )
  return (
    <svg viewBox="0 0 120 120" className="w-full h-full block" aria-hidden>
      <defs>
        <linearGradient id="art-bg-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7c4a1e" /><stop offset="1" stopColor="#3b2410" /></linearGradient>
        <radialGradient id="art-ivory" cx=".35" cy=".3"><stop offset="0" stopColor="#fffdf5" /><stop offset="1" stopColor="#bfa478" /></radialGradient>
        <radialGradient id="art-ruby" cx=".35" cy=".3"><stop offset="0" stopColor="#991b1b" /><stop offset="1" stopColor="#1c0505" /></radialGradient>
      </defs>
      <rect width="120" height="120" fill="url(#art-bg-g)" />
      <rect x="8" y="10" width="104" height="100" rx="4" fill="#166534" />
      <rect x="57" y="10" width="6" height="100" fill="#5b3412" />
      {[0, 1, 2].map((i) => tri(10 + i * 15, true, i % 2 ? '#fef3c7' : '#b91c1c'))}
      {[0, 1, 2].map((i) => tri(65 + i * 15, true, i % 2 ? '#b91c1c' : '#fef3c7'))}
      {[0, 1, 2].map((i) => tri(10 + i * 15, false, i % 2 ? '#b91c1c' : '#fef3c7'))}
      {[0, 1, 2].map((i) => tri(65 + i * 15, false, i % 2 ? '#fef3c7' : '#b91c1c'))}
      {chk(17, 19, false)}{chk(17, 33, false)}{chk(87, 19, true)}{chk(102, 101, true)}{chk(102, 87, true)}{chk(102, 73, true)}{chk(32, 101, false)}
      <g transform="rotate(-12 40 60)"><rect x="28" y="49" width="22" height="22" rx="5" fill="#fff" stroke="#d6d3d1" /><circle cx="34" cy="55" r="2.2" fill="#111" /><circle cx="39" cy="60" r="2.2" fill="#111" /><circle cx="44" cy="65" r="2.2" fill="#111" /></g>
      <g transform="rotate(14 82 60)"><rect x="70" y="49" width="22" height="22" rx="5" fill="#fff" stroke="#d6d3d1" />{[[76, 55], [86, 55], [76, 65], [86, 65], [76, 60], [86, 60]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.1" fill="#111" />)}</g>
    </svg>
  )
}

export function ChessArt() {
  return (
    <svg viewBox="0 0 120 120" className="w-full h-full block" aria-hidden>
      <defs>
        <linearGradient id="art-bg-ch" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#cbd5e1" /><stop offset="1" stopColor="#334155" /></linearGradient>
      </defs>
      <rect width="120" height="120" fill="url(#art-bg-ch)" />
      <g transform="translate(14 44) skewX(-8)">
        {Array.from({ length: 16 }, (_, i) => <rect key={i} x={(i % 4) * 24} y={Math.floor(i / 4) * 16} width="24" height="16" fill={(i + Math.floor(i / 4)) % 2 ? '#b58863' : '#f0d9b5'} />)}
        <rect x="0" y="0" width="96" height="64" fill="none" stroke="#5b3412" strokeWidth="3" />
      </g>
      <text x="42" y="84" fontSize="54" textAnchor="middle" fill="#fff" stroke="#1f2937" strokeWidth="1.6" style={{ fontFamily: 'serif' }}>{'♞︎'}</text>
      <text x="80" y="72" fontSize="46" textAnchor="middle" fill="#1f2937" stroke="#e5e7eb" strokeWidth="1" style={{ fontFamily: 'serif' }}>{'♛︎'}</text>
    </svg>
  )
}
