/**
 * 🔤 Guess the word (Hebrew): guess letters; a wrong letter pops a balloon – 7 balloons.
 * Alone (a word from the list, by topic), two on one phone (one writes a word, the other guesses),
 * or phone to phone: each writes a word for the other, and they take turns guessing a letter.
 */

export type Level = 'easy' | 'medium' | 'hard'
export const MAX_WRONG = 7
export const LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ', 'ק', 'ר', 'ש', 'ת']
const FINALS: Record<string, string> = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' }
/** A letter in its plain form (final forms ך ם ן ף ץ count as כ מ נ פ צ). */
export const base = (ch: string) => FINALS[ch] ?? ch

/** A word written by a player: Hebrew letters only, 2–12 of them (spaces between words are kept). */
export function cleanWord(s: unknown): string | null {
  if (typeof s !== 'string') return null
  // drop niqqud; an apostrophe counts as a geresh (ג׳)
  const w = s.trim().replace(/\s+/g, ' ').replace(/[֑-ׇ]/g, '').replace(/['׳]/g, '׳')
  if (!/^[א-ת ׳]+$/.test(w) || !/[א-ת]/.test(w)) return null
  const n = w.replace(/[ ׳]/g, '').length
  return n >= 2 && n <= 12 ? w : null
}

export const validLetter = (s: unknown): s is string => typeof s === 'string' && LETTERS.includes(s)

/** How a puzzle stands after these guessed letters. */
export function status(word: string, guessed: string[]) {
  const need = new Set([...word].map(base).filter((l) => LETTERS.includes(l)))
  const wrong = guessed.filter((l) => !need.has(l))
  const solved = [...need].every((l) => guessed.includes(l))
  return { wrong: wrong.length, wrongLetters: wrong, solved, dead: wrong.length >= MAX_WRONG }
}

/**
 * Phone to phone: words[p] = the word player p must guess. Moves alternate (player 0 first); each = one letter.
 * Decided at the end of a round: solved beats not solved; out of balloons loses; both = a draw.
 */
export function replay(words: [string, string], moves: string[]) {
  const guessed: [string[], string[]] = [[], []]
  let over = false
  let winner: 0 | 1 | null = null
  for (let i = 0; i < moves.length; i++) {
    const p = (i % 2) as 0 | 1
    if (over || !validLetter(moves[i]) || guessed[p].includes(moves[i])) return null
    guessed[p].push(moves[i])
    if (p === 1) {
      const a = status(words[0], guessed[0]), b = status(words[1], guessed[1])
      if (a.solved || b.solved) { over = true; winner = a.solved && !b.solved ? 0 : b.solved && !a.solved ? 1 : null }
      else if (a.dead || b.dead) { over = true; winner = a.dead && !b.dead ? 1 : b.dead && !a.dead ? 0 : null }
    }
  }
  return { guessed, over, winner, turn: (moves.length % 2) as 0 | 1 }
}

// ---------------- words for playing alone ----------------

export const TOPICS: { name: string; icon: string; words: string[] }[] = [
  { name: 'חיות', icon: '🦁', words: ['כלב', 'חתול', 'סוס', 'פרה', 'דוב', 'אריה', 'נמר', 'זברה', 'ג׳ירפה', 'פיל', 'קוף', 'ארנב', 'צב', 'נחש', 'תנין', 'דולפין', 'לוויתן', 'כריש', 'תמנון', 'פינגווין', 'תוכי', 'ינשוף', 'נשר', 'יונה', 'ברווז', 'תרנגול', 'עכבר', 'סנאי', 'קיפוד', 'גמל', 'כבשה', 'עז', 'זאב', 'שועל', 'פרפר', 'דבורה', 'נמלה', 'צפרדע', 'חמור', 'קנגורו'] },
  { name: 'אוכל', icon: '🍕', words: ['פיצה', 'פלאפל', 'חומוס', 'שניצל', 'פסטה', 'אורז', 'לחם', 'גבינה', 'ביצה', 'עוגה', 'עוגייה', 'גלידה', 'שוקולד', 'במבה', 'ביסלי', 'תפוח', 'בננה', 'ענבים', 'אבטיח', 'מלון', 'תות', 'אפרסק', 'מלפפון', 'עגבנייה', 'גזר', 'תירס', 'מרק', 'סלט', 'פנקייק', 'ופל', 'קציצות', 'שקשוקה', 'חביתה', 'פופקורן', 'סופגנייה', 'ממתק', 'קרואסון', 'בורקס', 'פירה', 'צ׳יפס'] },
  { name: 'בבית', icon: '🏠', words: ['שולחן', 'כיסא', 'מיטה', 'ספה', 'מקרר', 'תנור', 'כרית', 'שמיכה', 'מנורה', 'חלון', 'דלת', 'מראה', 'מקלחת', 'אמבטיה', 'כביסה', 'מטבח', 'מזלג', 'סכין', 'כפית', 'צלחת', 'כוס', 'סיר', 'מחבת', 'טלוויזיה', 'מחשב', 'טלפון', 'שעון', 'ארון', 'מגבת', 'סבון', 'מברשת', 'מפתח', 'מדף', 'שטיח', 'וילון', 'מזגן'] },
  { name: 'מקומות', icon: '🗺️', words: ['ירושלים', 'תל אביב', 'חיפה', 'אילת', 'טבריה', 'הכנרת', 'ים המלח', 'הגליל', 'הנגב', 'החרמון', 'מצדה', 'נתניה', 'אשדוד', 'באר שבע', 'צפת', 'עכו', 'יפו', 'פריז', 'לונדון', 'רומא', 'יוון', 'אמריקה', 'אפריקה', 'סין', 'יפן', 'מצרים', 'הודו', 'שווייץ', 'ספרד', 'הולנד'] },
  { name: 'בטבע', icon: '🌳', words: ['עץ', 'פרח', 'שמש', 'ירח', 'כוכב', 'ענן', 'גשם', 'שלג', 'ברק', 'רעם', 'קשת', 'הר', 'ים', 'נהר', 'מדבר', 'יער', 'חול', 'אבן', 'עלה', 'שורש', 'דשא', 'מפל', 'אגם', 'מערה', 'הר געש', 'רוח', 'זריחה', 'שקיעה', 'חוף', 'צדף'] },
  { name: 'ספורט ותחביבים', icon: '⚽', words: ['כדורגל', 'כדורסל', 'טניס', 'שחייה', 'ריצה', 'אופניים', 'סקייטבורד', 'גלישה', 'ריקוד', 'ציור', 'גיטרה', 'פסנתר', 'תופים', 'שחמט', 'קריאה', 'בישול', 'צילום', 'טיפוס', 'קפיצה', 'התעמלות', 'יוגה', 'קראטה', 'ג׳ודו', 'כדורעף', 'בייסבול', 'שירה', 'נגינה', 'לגו', 'פאזל', 'קלפים'] },
  { name: 'בבית הספר', icon: '🎒', words: ['מורה', 'כיתה', 'מחברת', 'ספר', 'עיפרון', 'מחק', 'סרגל', 'תיק', 'לוח', 'הפסקה', 'צלצול', 'מבחן', 'שיעורים', 'חשבון', 'אנגלית', 'מדעים', 'היסטוריה', 'ספרייה', 'טיול', 'חבר', 'מנהלת', 'קלמר', 'מספריים', 'דבק', 'צבעים', 'טוש', 'מחשבון', 'תעודה', 'חופש', 'מסיבה'] },
]

/** A random word for playing alone. Easy = short words, hard = long ones. */
export function pickWord(level: Level, topic?: number): { word: string; topic: number } {
  const len = (w: string) => w.replace(/[ ׳]/g, '').length
  const fits = (w: string) => (level === 'easy' ? len(w) <= 4 : level === 'medium' ? len(w) >= 4 && len(w) <= 6 : len(w) >= 6)
  const ts = topic !== undefined ? [topic] : TOPICS.map((_, i) => i)
  const options = ts.flatMap((t) => TOPICS[t].words.filter(fits).map((word) => ({ word, topic: t })))
  return options[Math.floor(Math.random() * options.length)]
}

/** The letters to show for a word: the word's own characters, guessed ones revealed. */
export const shown = (word: string, guessed: string[], reveal = false) =>
  [...word].map((ch) => ({ ch, space: ch === ' ', mark: ch === '׳', open: reveal || ch === ' ' || ch === '׳' || guessed.includes(base(ch)) }))
