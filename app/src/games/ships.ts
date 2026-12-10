/**
 * 🚢 Submarines (hidden fleets): each player hides a fleet on a 10×10 sea and takes turns firing at the other's.
 * A ship sinks when all its squares are hit; the first to sink the whole enemy fleet wins.
 * Pure logic + a computer player (hunts on a checkerboard, then finishes off a ship it found; hard uses probabilities).
 */

export const N = 10
export type Level = 'easy' | 'medium' | 'hard'
export interface Ship { size: number; r: number; c: number; dir: 'h' | 'v' }
export const FLEET = [5, 4, 3, 3, 2]
export const SHIP_NAMES: Record<number, string> = { 5: 'צוללת ענק', 4: 'צוללת תקיפה', 3: 'צוללת', 2: 'צוללת קטנה' }

export const cellsOf = (s: Ship) => Array.from({ length: s.size }, (_, k) => (s.dir === 'h' ? s.r * N + s.c + k : (s.r + k) * N + s.c))
const inside = (s: Ship) => s.r >= 0 && s.c >= 0 && (s.dir === 'h' ? s.r < N && s.c + s.size <= N : s.c < N && s.r + s.size <= N)

/** A legal fleet: the right ship sizes, inside the sea, not overlapping. */
export function validFleet(fleet: unknown): fleet is Ship[] {
  if (!Array.isArray(fleet) || fleet.length !== FLEET.length) return false
  const sizes = fleet.map((s) => s?.size).sort()
  if (sizes.join() !== [...FLEET].sort().join()) return false
  const used = new Set<number>()
  for (const s of fleet as Ship[]) {
    if (![s.r, s.c].every(Number.isInteger) || (s.dir !== 'h' && s.dir !== 'v') || !inside(s)) return false
    for (const c of cellsOf(s)) { if (used.has(c)) return false; used.add(c) }
  }
  return true
}

/** A random fleet where ships don't touch each other (nicer to play). */
export function randomFleet(): Ship[] {
  for (;;) {
    const blocked = new Set<number>()
    const fleet: Ship[] = []
    let ok = true
    for (const size of FLEET) {
      let placed = false
      for (let tries = 0; tries < 200 && !placed; tries++) {
        const s: Ship = { size, dir: Math.random() < 0.5 ? 'h' : 'v', r: Math.floor(Math.random() * N), c: Math.floor(Math.random() * N) }
        if (!inside(s) || cellsOf(s).some((c) => blocked.has(c))) continue
        fleet.push(s)
        for (const c of cellsOf(s)) {
          const r0 = Math.floor(c / N), c0 = c % N
          for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
            const r = r0 + dr, cc = c0 + dc
            if (r >= 0 && r < N && cc >= 0 && cc < N) blocked.add(r * N + cc)
          }
        }
        placed = true
      }
      if (!placed) { ok = false; break }
    }
    if (ok) return fleet
  }
}

/** The squares touching a ship (also diagonally), inside the sea, not counting the ship itself. */
export function around(s: Ship): number[] {
  const own = new Set(cellsOf(s)), out = new Set<number>()
  for (const c of own) {
    const r0 = Math.floor(c / N), c0 = c % N
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const r = r0 + dr, cc = c0 + dc
      if (r >= 0 && r < N && cc >= 0 && cc < N && !own.has(r * N + cc)) out.add(r * N + cc)
    }
  }
  return [...out]
}

/**
 * Ships never touch, so the water around a sunk ship is known: these squares show as empty sea
 * without wasting a shot on them (only squares not fired at yet, and never a ship's square).
 */
export function waterAround(fleet: Ship[], shots: number[]): Set<number> {
  const { sunk, shipAt } = shotsAt(fleet, shots)
  const tried = new Set(shots)
  return new Set(fleet.flatMap((s, i) => (sunk[i] ? around(s) : [])).filter((c) => !tried.has(c) && !shipAt.has(c)))
}

/** Turn a ship around its first square, if it fits and doesn't touch the others. */
export function rotate(fleet: Ship[], i: number): Ship[] {
  const s = fleet[i]
  const t: Ship = { ...s, dir: s.dir === 'h' ? 'v' : 'h' }
  const others = new Set(fleet.filter((_, k) => k !== i).flatMap((x) => [...cellsOf(x), ...around(x)]))
  if (!inside(t) || cellsOf(t).some((c) => others.has(c))) return fleet
  return fleet.map((x, k) => (k === i ? t : x))
}

/** What the shots at a fleet did: per square hit / miss, and which ships sank. */
export function shotsAt(fleet: Ship[], shots: number[]) {
  const shipAt = new Map<number, number>()
  fleet.forEach((s, i) => cellsOf(s).forEach((c) => shipAt.set(c, i)))
  const hits = new Set(shots.filter((c) => shipAt.has(c)))
  const sunk = fleet.map((s) => cellsOf(s).every((c) => hits.has(c)))
  return { shipAt, hits, sunk, allSunk: sunk.every(Boolean) }
}

/**
 * Replay a game: shots alternate, players[0] shoots first; shooter k%2 fires at the other's fleet.
 * null if a shot isn't legal (outside the sea, or the same square twice).
 */
export function replay(fleets: [Ship[], Ship[]], moves: number[]) {
  const shots: [number[], number[]] = [[], []]
  let winner: 0 | 1 | null = null
  for (let k = 0; k < moves.length; k++) {
    const m = moves[k], me = (k % 2) as 0 | 1
    if (winner !== null || !Number.isInteger(m) || m < 0 || m >= N * N || shots[me].includes(m)) return null
    shots[me].push(m)
    if (shotsAt(fleets[me === 0 ? 1 : 0], shots[me]).allSunk) winner = me
  }
  return { shots, winner, over: winner !== null }
}

// ---------------- computer player ----------------

/** Where to fire next at a hidden fleet, from what my shots showed so far. */
export function bestShot(fleet: Ship[], shots: number[], level: Level): number {
  const { hits, sunk, shipAt } = shotsAt(fleet, shots)
  const tried = new Set([...shots, ...waterAround(fleet, shots)])
  const open = Array.from({ length: N * N }, (_, i) => i).filter((i) => !tried.has(i))
  const rnd = (xs: number[]) => xs[Math.floor(Math.random() * xs.length)]
  if (level === 'easy' && Math.random() < 0.6) return rnd(open)
  // Hits on ships that haven't sunk yet → finish them.
  const live = [...hits].filter((c) => !sunk[shipAt.get(c)!])
  if (live.length) {
    const nb = (c: number) => [c - N, c + N, c % N ? c - 1 : -1, c % N < N - 1 ? c + 1 : -1].filter((x) => x >= 0 && x < N * N && !tried.has(x))
    // Two hits in a line → keep going along that line.
    for (const a of live) for (const b of live) {
      if (a === b) continue
      const step = b - a
      if (step === 1 || step === N) {
        const ends = [a - step, b + step].filter((x) => x >= 0 && x < N * N && !tried.has(x) && (step === N || Math.floor(x / N) === Math.floor(a / N)))
        if (ends.length) return rnd(ends)
      }
    }
    const around = live.flatMap(nb)
    if (around.length) return rnd(around)
  }
  if (level === 'hard') {
    // Count how many ways each remaining ship could still lie across each square.
    const heat = Array(N * N).fill(0)
    const missed = new Set([...tried].filter((c) => !hits.has(c)))
    const sunkCells = new Set(fleet.filter((_, i) => sunk[i]).flatMap(cellsOf))
    for (const s of fleet.filter((_, i) => !sunk[i])) {
      for (const dir of ['h', 'v'] as const) for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const t: Ship = { size: s.size, r, c, dir }
        if (!inside(t)) continue
        const cs = cellsOf(t)
        if (cs.some((x) => missed.has(x) || sunkCells.has(x))) continue
        for (const x of cs) if (!tried.has(x)) heat[x]++
      }
    }
    const max = Math.max(...open.map((i) => heat[i]))
    return rnd(open.filter((i) => heat[i] === max))
  }
  // Hunt on a checkerboard (every ship covers at least one of these squares).
  const parity = open.filter((i) => (Math.floor(i / N) + (i % N)) % 2 === 0)
  return rnd(parity.length ? parity : open)
}
