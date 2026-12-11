import type { Recurrence, TaskKind } from './types'

/**
 * The parents' task library (decision 17): ready-made chores and routines to pick from and assign to each child.
 * `for` = who it suits: kid (9–12), teen (13+), all. Points: [teen, kid] – younger kids get more for the same job.
 */
export interface LibraryItem {
  title: string
  icon: string
  cat: string
  kind: TaskKind
  recurrence: Recurrence
  for: 'kid' | 'teen' | 'all'
  points: [teen: number, kid: number]
  needsApproval?: boolean
  /** Daily routines that only apply on some days (0 = Sunday). */
  days?: number[]
}

const SCHOOL_DAYS = [0, 1, 2, 3, 4]
const FRIDAY = [5]

export const LIBRARY_CATS = ['☀️ שגרת בוקר', '🌙 שגרת ערב', '🛏️ החדר שלי', '🍽️ מטבח', '🧺 כביסה', '🏠 הבית', '🌳 חוץ ובחוץ', '🐾 חיות', '📚 לימודים והתפתחות', '❤️ עזרה במשפחה', '🕯️ הכנה לשבת'] as const

const L = (cat: (typeof LIBRARY_CATS)[number], items: Omit<LibraryItem, 'cat'>[]): LibraryItem[] => items.map((i) => ({ ...i, cat }))

export const LIBRARY: LibraryItem[] = [
  ...L('☀️ שגרת בוקר', [
    { title: 'לסדר את המיטה', icon: '🛏️', kind: 'routine', recurrence: 'daily', for: 'all', points: [5, 5] },
    { title: 'לצחצח שיניים ולהתארגן לבד', icon: '🪥', kind: 'routine', recurrence: 'daily', for: 'kid', points: [5, 5] },
    { title: 'להיות מוכן ליציאה בזמן', icon: '⏰', kind: 'routine', recurrence: 'daily', for: 'all', points: [5, 5], days: SCHOOL_DAYS },
    { title: 'להכין כריך / אוכל לבית ספר', icon: '🥪', kind: 'routine', recurrence: 'daily', for: 'all', points: [5, 10], days: SCHOOL_DAYS },
  ]),
  ...L('🌙 שגרת ערב', [
    { title: 'להכין תיק למחר', icon: '🎒', kind: 'routine', recurrence: 'daily', for: 'all', points: [5, 5], days: [6, 0, 1, 2, 3] },
    { title: 'בגדים מלוכלכים לסל', icon: '🧦', kind: 'routine', recurrence: 'daily', for: 'all', points: [3, 3] },
    { title: 'להכין בגדים למחר', icon: '👕', kind: 'routine', recurrence: 'daily', for: 'kid', points: [5, 5], days: [6, 0, 1, 2, 3] },
    { title: 'מקלחת והולכים לישון בזמן', icon: '🌙', kind: 'routine', recurrence: 'daily', for: 'kid', points: [5, 5] },
    { title: 'טלפון בטעינה מחוץ לחדר בלילה', icon: '📵', kind: 'routine', recurrence: 'daily', for: 'teen', points: [10, 10] },
  ]),
  ...L('🛏️ החדר שלי', [
    { title: 'לסדר את החדר', icon: '🧹', kind: 'routine', recurrence: 'weekly', for: 'all', points: [20, 20], needsApproval: true },
    { title: 'להחליף מצעים', icon: '🛏️', kind: 'routine', recurrence: 'weekly', for: 'teen', points: [15, 20], needsApproval: true },
    { title: 'לסדר את הארון', icon: '👚', kind: 'routine', recurrence: 'weekly', for: 'all', points: [15, 20], needsApproval: true },
    { title: 'לפנות כלים מהחדר למטבח', icon: '🥤', kind: 'routine', recurrence: 'daily', for: 'teen', points: [5, 5] },
  ]),
  ...L('🍽️ מטבח', [
    { title: 'לפרוק את המדיח', icon: '🍽️', kind: 'rotation', recurrence: 'daily', for: 'all', points: [10, 15] },
    { title: 'להעמיס את המדיח', icon: '🫧', kind: 'rotation', recurrence: 'daily', for: 'all', points: [10, 15] },
    { title: 'לערוך את השולחן לארוחת ערב', icon: '🍴', kind: 'rotation', recurrence: 'daily', for: 'kid', points: [5, 10] },
    { title: 'לפנות ולנגב את השולחן', icon: '🧽', kind: 'rotation', recurrence: 'daily', for: 'all', points: [10, 10] },
    { title: 'לשטוף כלים בכיור', icon: '🚰', kind: 'rotation', recurrence: 'daily', for: 'teen', points: [15, 20] },
    { title: 'לבשל ארוחת ערב', icon: '🍳', kind: 'rotation', recurrence: 'weekly', for: 'teen', points: [40, 40], needsApproval: true },
    { title: 'לנקות את המקרר', icon: '🧊', kind: 'bounty', recurrence: 'once', for: 'teen', points: [30, 30], needsApproval: true },
  ]),
  ...L('🧺 כביסה', [
    { title: 'להפעיל מכונת כביסה ולתלות', icon: '🧺', kind: 'rotation', recurrence: 'weekly', for: 'teen', points: [20, 25], needsApproval: true },
    { title: 'לקפל כביסה ולחלק לחדרים', icon: '👕', kind: 'rotation', recurrence: 'weekly', for: 'all', points: [15, 20] },
    { title: 'להתאים זוגות גרביים', icon: '🧦', kind: 'bounty', recurrence: 'once', for: 'kid', points: [10, 10] },
  ]),
  ...L('🏠 הבית', [
    { title: 'להוריד את הזבל', icon: '🗑️', kind: 'rotation', recurrence: 'daily', for: 'all', points: [10, 10] },
    { title: 'מחזור: בקבוקים, קרטונים, פלסטיק', icon: '♻️', kind: 'rotation', recurrence: 'weekly', for: 'all', points: [10, 15] },
    { title: 'לשאוב אבק בסלון', icon: '🧹', kind: 'rotation', recurrence: 'weekly', for: 'all', points: [15, 20], needsApproval: true },
    { title: 'לשטוף רצפה', icon: '🪣', kind: 'rotation', recurrence: 'weekly', for: 'teen', points: [25, 30], needsApproval: true },
    { title: 'לנקות את המקלחת והכיור', icon: '🛁', kind: 'rotation', recurrence: 'weekly', for: 'all', points: [25, 35], needsApproval: true },
    { title: 'לנגב אבק מהמדפים', icon: '🪶', kind: 'rotation', recurrence: 'weekly', for: 'kid', points: [10, 15] },
    { title: 'לסדר נעליים בכניסה', icon: '👟', kind: 'rotation', recurrence: 'daily', for: 'kid', points: [5, 5] },
  ]),
  ...L('🌳 חוץ ובחוץ', [
    { title: 'להשקות את העציצים והגינה', icon: '🌱', kind: 'rotation', recurrence: 'weekly', for: 'all', points: [10, 10] },
    { title: 'לטאטא את המרפסת / החצר', icon: '🍂', kind: 'rotation', recurrence: 'weekly', for: 'all', points: [15, 20] },
    { title: 'לשטוף את הרכב', icon: '🚗', kind: 'bounty', recurrence: 'once', for: 'all', points: [50, 50], needsApproval: true },
    { title: 'לנקות את הרכב מבפנים', icon: '🧼', kind: 'bounty', recurrence: 'once', for: 'all', points: [30, 40], needsApproval: true },
    { title: 'להביא משהו מהמכולת', icon: '🛒', kind: 'bounty', recurrence: 'once', for: 'teen', points: [15, 15] },
  ]),
  ...L('🐾 חיות', [
    { title: 'להאכיל את החיה ולמלא מים', icon: '🐶', kind: 'rotation', recurrence: 'daily', for: 'all', points: [5, 10] },
    { title: 'לטייל עם הכלב', icon: '🦮', kind: 'rotation', recurrence: 'daily', for: 'all', points: [10, 15] },
    { title: 'לנקות כלוב / ארגז חול', icon: '🐈', kind: 'rotation', recurrence: 'weekly', for: 'teen', points: [15, 20], needsApproval: true },
  ]),
  ...L('📚 לימודים והתפתחות', [
    { title: '20 דקות קריאה', icon: '📖', kind: 'routine', recurrence: 'daily', for: 'kid', points: [10, 10] },
    { title: 'לבדוק מערכת ושיעורים למחר', icon: '🗓️', kind: 'routine', recurrence: 'daily', for: 'all', points: [5, 5], days: [6, 0, 1, 2, 3] },
    { title: 'אימון / תרגול בכלי נגינה', icon: '🎸', kind: 'routine', recurrence: 'daily', for: 'all', points: [10, 10] },
    { title: '30 דקות פעילות גופנית', icon: '🏃', kind: 'routine', recurrence: 'daily', for: 'all', points: [10, 10] },
    { title: 'לתרגל אנגלית באפליקציה', icon: '🔤', kind: 'routine', recurrence: 'daily', for: 'kid', points: [5, 5] },
  ]),
  ...L('❤️ עזרה במשפחה', [
    { title: 'לעזור לפרוק קניות', icon: '🛍️', kind: 'bounty', recurrence: 'once', for: 'all', points: [10, 15] },
    { title: 'לעזור לאח/אחות בשיעורי בית', icon: '🤝', kind: 'bounty', recurrence: 'once', for: 'teen', points: [20, 20], needsApproval: true },
    { title: 'לאסוף אח או אחות מחוג', icon: '🚶', kind: 'bounty', recurrence: 'once', for: 'teen', points: [20, 20], needsApproval: true },
    { title: 'להכין ארוחת בוקר לכולם בשבת', icon: '🥞', kind: 'bounty', recurrence: 'once', for: 'all', points: [30, 40], needsApproval: true },
    { title: 'להתקשר לסבא / סבתא', icon: '☎️', kind: 'routine', recurrence: 'weekly', for: 'all', points: [10, 10] },
  ]),
  // Friday chores: once a week, shown on Friday; turns move between the children every week.
  ...L('🕯️ הכנה לשבת', [
    { title: 'לערוך את שולחן השבת (מפה, צלחות, כוסות)', icon: '🍽️', kind: 'rotation', recurrence: 'weekly', for: 'all', points: [15, 20], days: FRIDAY },
    { title: 'לפתוח את השולחן ולהוסיף כיסאות', icon: '🪑', kind: 'rotation', recurrence: 'weekly', for: 'all', points: [10, 10], days: FRIDAY },
    { title: 'להכין את הפמוטים והנרות להדלקה', icon: '🕯️', kind: 'rotation', recurrence: 'weekly', for: 'all', points: [10, 10], days: FRIDAY },
    { title: 'להדליק נרות שבת יחד', icon: '🕯️', kind: 'routine', recurrence: 'weekly', for: 'all', points: [5, 5], days: FRIDAY },
    { title: 'להכין את הקידוש: גביע, יין, חלות וכיסוי', icon: '🍷', kind: 'rotation', recurrence: 'weekly', for: 'all', points: [10, 10], days: FRIDAY },
    { title: 'להביא הדס לקידוש', icon: '🌿', kind: 'rotation', recurrence: 'weekly', for: 'all', points: [5, 10], days: FRIDAY },
    { title: 'לשטוף את הסלון', icon: '🪣', kind: 'rotation', recurrence: 'weekly', for: 'teen', points: [25, 30], needsApproval: true, days: FRIDAY },
    { title: 'לסדר את הסלון לפני שבת', icon: '🛋️', kind: 'rotation', recurrence: 'weekly', for: 'all', points: [15, 20], days: FRIDAY },
    { title: 'לנקות את השירותים לפני שבת', icon: '🚽', kind: 'rotation', recurrence: 'weekly', for: 'teen', points: [20, 25], needsApproval: true, days: FRIDAY },
    { title: 'לעזור בבישולים לשבת', icon: '🍲', kind: 'rotation', recurrence: 'weekly', for: 'all', points: [20, 25], days: FRIDAY },
    { title: 'להכין פלטה ומיחם', icon: '♨️', kind: 'rotation', recurrence: 'weekly', for: 'teen', points: [10, 10], days: FRIDAY },
    { title: 'לכוון שעון שבת ואורות', icon: '💡', kind: 'rotation', recurrence: 'weekly', for: 'teen', points: [5, 5], days: FRIDAY },
    { title: 'להתקלח ולהתלבש לשבת בזמן', icon: '👔', kind: 'routine', recurrence: 'weekly', for: 'all', points: [5, 5], days: FRIDAY },
    { title: 'לפנות את השולחן אחרי סעודת שבת', icon: '🧽', kind: 'rotation', recurrence: 'weekly', for: 'all', points: [15, 20], days: [6] },
  ]),
]

/** Titles compared loosely, so "לסדר את המיטה" matches "לסדר את המיטה " etc. */
export const sameTitle = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim()
