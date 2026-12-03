import type { AppState, Reward, Task, WalletSettings } from './types'

const now = Date.now()
const KIDS = ['gal', 'bar', 'shai', 'harel']

let n = 0
const task = (t: Omit<Task, 'id' | 'active' | 'createdBy' | 'createdAt'>): Task => ({
  id: `seed-t${++n}`,
  active: true,
  createdBy: 'ben',
  createdAt: now,
  ...t,
})

const routine = (title: string, icon: string, points: number) =>
  task({ title, icon, points, kind: 'routine', recurrence: 'daily', assignees: KIDS, needsApproval: false })

const reward = (id: string, title: string, icon: string, cost: number, roles: Reward['roles'] = ['teen', 'kid']): Reward =>
  ({ id, title, icon, cost, roles })

/** Approved defaults (docs/DECISIONS.md, W3–W10); parents can change them in Settings. */
export function defaultWallet(): WalletSettings {
  return {
    coinsPerShekel: 10,
    annualRate: 0.1,
    depositCap: 500,
    doubleAtEnd: true,
    members: {
      gal: { base: 200, bonusCap: 100, termMonths: 6 },
      bar: { base: 200, bonusCap: 100, termMonths: 6 },
      shai: { base: 50, bonusCap: 30, termMonths: 3 },
      harel: { base: 40, bonusCap: 30, termMonths: 3 },
    },
  }
}

export function createSeed(): AppState {
  n = 0 // stable ids (seed-t1…) every time the seed is built
  return {
    version: 1,
    members: [
      { id: 'ben', name: 'בן', role: 'parent', emoji: '🧔', color: 'indigo', birthYear: 1980 },
      { id: 'lior', name: 'ליאור', role: 'parent', emoji: '👩', color: 'rose', birthYear: 1982 },
      { id: 'gal', name: 'גל', role: 'teen', emoji: '🎧', color: 'sky', birthYear: 2009 },
      { id: 'bar', name: 'בר', role: 'teen', emoji: '🌸', color: 'emerald', birthYear: 2011 },
      { id: 'shai', name: 'שי', role: 'kid', emoji: '🦊', color: 'amber', birthYear: 2016 },
      { id: 'harel', name: 'הראל', role: 'kid', emoji: '🚀', color: 'violet', birthYear: 2017 },
    ],
    tasks: [
      routine('לסדר את המיטה', '🛏️', 5),
      routine('להכין תיק למחר', '🎒', 5),
      routine('בגדים לסל הכביסה', '🧺', 3),
      task({ title: 'לפרוק את המדיח', icon: '🍽️', points: 15, kind: 'rotation', recurrence: 'daily', assignees: KIDS, needsApproval: false }),
      task({ title: 'להוריד את הזבל', icon: '🗑️', points: 10, kind: 'rotation', recurrence: 'daily', assignees: ['shai', 'harel', 'gal', 'bar'], needsApproval: false }),
      task({ title: 'לערוך שולחן לשישי', icon: '🕯️', points: 25, kind: 'rotation', recurrence: 'weekly', assignees: ['bar', 'gal', 'harel', 'shai'], needsApproval: true }),
      task({ title: 'לסדר את החדר', icon: '🧹', points: 20, kind: 'routine', recurrence: 'weekly', assignees: KIDS, needsApproval: true }),
      task({ title: 'לשטוף את הרכב', icon: '🚗', points: 50, kind: 'bounty', recurrence: 'once', assignees: [], needsApproval: true }),
    ],
    completions: [],
    rewards: [
      reward('r-screen', '30 דקות מסך נוספות', '📱', 50),
      reward('r-movie', 'בחירת הסרט בשישי', '🎬', 80),
      reward('r-skip', 'פטור מתורנות אחת', '🎟️', 120),
      reward('r-dinner', 'ארוחת ערב לבחירתי', '🍕', 150),
      reward('r-curfew', 'הארכת שעת חזרה בשעה', '🌙', 200, ['teen']),
      { ...reward('r-car', 'הרכב לערב אחד', '🔑', 300, ['teen']), onlyFor: ['gal'] },
      reward('r-candy', 'ממתק לבחירה', '🍭', 30, ['kid']),
      reward('r-date', 'יום כיף אחד על אחד עם אבא או אמא', '💛', 400),
    ],
    purchases: [],
    settings: {
      currencyName: 'מטבעות',
      goal: { title: 'יום בפארק המים', icon: '🌊', target: 1500, since: now },
      wallet: defaultWallet(),
    },
    shopping: { items: [], orders: [] },
    ledger: [],
    deposits: [],
  }
}
