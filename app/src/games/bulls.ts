/**
 * 🎯 Bul Pgia (bulls & cows): each player hides a 4-digit code (no digit twice). Players take turns guessing
 * the other's code; every guess gets "bul" = right digit in the right place, "pgia" = right digit, wrong place.
 * Who cracks it first wins – but the second player always gets the same number of guesses (both cracked = a draw).
 */

export type Level = 'easy' | 'medium' | 'hard'
export const LEN = 4
export const MAX_ROUNDS = 20

export const validCode = (s: unknown): s is string => typeof s === 'string' && /^\d{4}$/.test(s) && new Set(s).size === LEN

export function score(secret: string, guess: string) {
  let bulls = 0, hits = 0
  for (let i = 0; i < LEN; i++) {
    if (guess[i] === secret[i]) bulls++
    else if (secret.includes(guess[i])) hits++
  }
  return { bulls, hits }
}

let ALL: string[] | null = null
export function allCodes(): string[] {
  if (ALL) return ALL
  ALL = []
  for (let n = 0; n < 10000; n++) { const s = String(n).padStart(4, '0'); if (validCode(s)) ALL.push(s) }
  return ALL
}
export const randomCode = () => { const a = allCodes(); return a[Math.floor(Math.random() * a.length)] }

export type Guess = { guess: string; bulls: number; hits: number }

/** A game between two: secrets = [code of player 0, code of player 1]; moves alternate, player 0 first. */
export function replay(secrets: [string, string], moves: string[]) {
  const guesses: [Guess[], Guess[]] = [[], []]
  let over = false
  let winner: 0 | 1 | null = null
  for (let i = 0; i < moves.length; i++) {
    if (over || !validCode(moves[i])) return null
    const p = (i % 2) as 0 | 1
    guesses[p].push({ guess: moves[i], ...score(secrets[p === 0 ? 1 : 0], moves[i]) })
    if (p === 1) { // end of a round
      const s0 = guesses[0].some((g) => g.bulls === LEN), s1 = guesses[1].some((g) => g.bulls === LEN)
      if (s0 || s1 || guesses[1].length >= MAX_ROUNDS) { over = true; winner = s0 && !s1 ? 0 : s1 && !s0 ? 1 : null }
    }
  }
  return { guesses, over, winner, turn: (moves.length % 2) as 0 | 1 }
}

/** The computer's next guess, from what it learned so far. */
export function aiGuess(history: Guess[], level: Level): string {
  const all = allCodes()
  const fits = all.filter((c) => history.every((h) => { const s = score(c, h.guess); return s.bulls === h.bulls && s.hits === h.hits }))
  const tried = new Set(history.map((h) => h.guess))
  const pool = fits.filter((c) => !tried.has(c))
  if (!pool.length) return all.find((c) => !tried.has(c))!
  if (level === 'easy' && history.length < 7 && Math.random() < 0.45) {
    const free = all.filter((c) => !tried.has(c))
    return free[Math.floor(Math.random() * free.length)]
  }
  if (level !== 'hard' || pool.length === 1) return pool[Math.floor(Math.random() * pool.length)]
  // hard: the guess that leaves the fewest possibilities on average (checked on a sample)
  const sample = pool.length > 300 ? pool.filter(() => Math.random() < 300 / pool.length) : pool
  let best = pool[0], bestScore = Infinity
  for (const g of sample) {
    const buckets = new Map<number, number>()
    for (const c of pool) { const s = score(c, g); const k = s.bulls * 10 + s.hits; buckets.set(k, (buckets.get(k) ?? 0) + 1) }
    let sum = 0
    for (const v of buckets.values()) sum += v * v
    if (sum < bestScore) { bestScore = sum; best = g }
  }
  return best
}
