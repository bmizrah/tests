import type { Task } from './types'

type NewTask = Omit<Task, 'id' | 'active' | 'createdAt'>

/**
 * Age-appropriate chores (decision 12). Younger kids get simpler tasks, teens get "real household" responsibilities.
 * Shared tasks give the younger kids more points for the same job – it's a bigger effort for them.
 */
export function agePack(teens: string[], kids: string[], createdBy: string): NewTask[] {
  const t = (x: Omit<NewTask, 'createdBy'>): NewTask => ({ ...x, createdBy })
  const pts = (teen: number, kid: number) => Object.fromEntries([...teens.map((id) => [id, teen]), ...kids.map((id) => [id, kid])])
  return [
    // younger kids
    t({ title: 'לסדר צעצועים ושולחן כתיבה', icon: '🧸', points: 5, kind: 'routine', recurrence: 'daily', assignees: kids, needsApproval: false }),
    t({ title: 'לערוך ולפנות את השולחן בארוחת ערב', icon: '🍽️', points: 10, kind: 'rotation', recurrence: 'daily', assignees: kids, needsApproval: false }),
    t({ title: 'להשקות את העציצים', icon: '🌱', points: 10, kind: 'rotation', recurrence: 'weekly', assignees: kids, needsApproval: false }),
    // teens
    t({ title: 'לבשל ארוחת ערב', icon: '🍳', points: 40, kind: 'rotation', recurrence: 'weekly', assignees: teens, needsApproval: true }),
    t({ title: 'כביסה: להפעיל, לתלות ולקפל', icon: '🧺', points: 25, kind: 'rotation', recurrence: 'weekly', assignees: teens, needsApproval: true }),
    t({ title: 'לאסוף אח או אחות מחוג', icon: '🚶', points: 20, kind: 'bounty', recurrence: 'once', assignees: teens, needsApproval: true }),
    // everyone, age-adjusted points
    t({ title: 'לעזור לפרוק קניות', icon: '🛍️', points: 10, pointsFor: pts(10, 15), kind: 'bounty', recurrence: 'once', assignees: [], needsApproval: false }),
    t({ title: 'לנקות את המקלחת', icon: '🧽', points: 25, pointsFor: pts(25, 35), kind: 'rotation', recurrence: 'weekly', assignees: [...teens, ...kids], needsApproval: true }),
  ]
}
