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
