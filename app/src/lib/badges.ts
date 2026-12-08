/**
 * 🏅 Badges – worked out from what already happened (nothing extra is stored), so they can't be lost or doubled.
 * Effort and habits, never grades (DECISIONS).
 */
import type { AppState } from '../types'
import { bestStreak, dayKey, parseDay, weekStart } from './game'
import { clockNow } from './clock'

export interface Badge {
  id: string
  icon: string
  title: string
  /** How to get it – shown greyed until earned. */
  hint: string
  earned: boolean
  /** "7/10" while on the way. */
  progress?: string
}

export function badgesOf(state: AppState, memberId: string): Badge[] {
  const mine = state.completions.filter((c) => c.status === 'approved' && (c.memberId === memberId || c.partnerId === memberId))
  const done = mine.length
  const homework = mine.filter((c) => state.tasks.find((t) => t.id === c.taskId)?.kind === 'homework').length
  const photos = mine.filter((c) => c.photo).length
  const best = bestStreak(state, memberId)
  const deposits = state.deposits.filter((d) => d.memberId === memberId)
  const giftsGot = deposits.filter((d) => d.end <= clockNow() && (d.status === 'open' || (d.closedAt ?? 0) >= d.end)).length
  const granted = state.purchases.filter((p) => p.memberId === memberId && p.status === 'granted').length
  const kudosSent = (state.kudos ?? []).filter((k) => k.from === memberId).length
  const kudosGot = (state.kudos ?? []).filter((k) => k.to === memberId).length
  const mentor = state.completions.filter((c) => c.taskId === 'mentor' && c.status === 'approved' && (c.memberId === memberId || c.partnerId === memberId)).length
  // A full week: something done on all 7 days of one Sunday–Saturday week.
  const perWeek = new Map<string, Set<string>>()
  for (const c of mine) {
    const day = dayKey(new Date(c.createdAt))
    const wk = weekStart(parseDay(day))
    perWeek.set(wk, (perWeek.get(wk) ?? new Set()).add(day))
  }
  const fullWeeks = [...perWeek.values()].filter((s) => s.size === 7).length

  const steps = (n: number, goal: number) => ({ earned: n >= goal, progress: n >= goal ? undefined : `${n}/${goal}` })
  return [
    { id: 'first', icon: '🌱', title: 'צעד ראשון', hint: 'משימה ראשונה שאושרה', ...steps(done, 1) },
    { id: 'tasks10', icon: '⭐', title: '10 משימות', hint: '10 משימות שאושרו', ...steps(done, 10) },
    { id: 'tasks50', icon: '🌟', title: '50 משימות', hint: '50 משימות שאושרו', ...steps(done, 50) },
    { id: 'tasks100', icon: '💫', title: '100 משימות', hint: '100 משימות שאושרו', ...steps(done, 100) },
    { id: 'streak3', icon: '🔥', title: 'רצף 3', hint: '3 ימים ברצף', ...steps(best, 3) },
    { id: 'streak7', icon: '🔥', title: 'שבוע ברצף', hint: '7 ימים ברצף', ...steps(best, 7) },
    { id: 'streak30', icon: '🏆', title: 'חודש ברצף', hint: '30 ימים ברצף', ...steps(best, 30) },
    { id: 'fullweek', icon: '💯', title: 'שבוע מלא', hint: 'לעשות משהו בכל אחד מ-7 ימי השבוע (ראשון עד שבת)', ...steps(fullWeeks, 1) },
    { id: 'study10', icon: '📚', title: 'תלמיד/ה מתמיד/ה', hint: '10 שיעורי בית / הכנות למבחן', ...steps(homework, 10) },
    { id: 'photo', icon: '📸', title: 'הוכחה בתמונה', hint: 'משימה עם תמונה שאושרה', ...steps(photos, 1) },
    { id: 'saver', icon: '🐷', title: 'חוסך/ת מתחיל/ה', hint: 'השקעה ראשונה בחיסכון', ...steps(deposits.length, 1) },
    { id: 'patient', icon: '🏦', title: 'סבלנות משתלמת', hint: 'לחכות עד המתנה של אבא בלי למשוך', ...steps(giftsGot, 1) },
    { id: 'reward', icon: '🎁', title: 'פרס ראשון', hint: 'לקבל פרס מהחנות', ...steps(granted, 1) },
    { id: 'kind', icon: '💛', title: 'לב טוב', hint: 'לשלוח 5 מחמאות לבני המשפחה', ...steps(kudosSent, 5) },
    { id: 'loved', icon: '🥰', title: 'אהוב/ה', hint: 'לקבל 5 מחמאות', ...steps(kudosGot, 5) },
    { id: 'mentor', icon: '🤝', title: 'מנטור/ית', hint: 'לעזור לאח/ות (שעת מנטור שאושרה)', ...steps(mentor, 1) },
  ]
}

export const earnedBadges = (state: AppState, memberId: string) => badgesOf(state, memberId).filter((b) => b.earned)
