import { createContext, useContext, useEffect, useReducer, type ReactNode } from 'react'
import { addDays, dayKey, homeworkPoints, periodKey } from './lib/game'
import { createSeed } from './seed'
import type { AppState, Completion, FamilyGoal, Task } from './types'

/**
 * Storage is local to this device for now. Everything goes through `load`/`save`,
 * so swapping in a shared backend (see docs/DECISIONS.md) touches only this file.
 */
const KEY = 'family-app-v1'

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as AppState
      if (parsed.version === 1) return parsed
    }
  } catch {
    /* fall through to seed */
  }
  return createSeed()
}

function save(state: AppState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* storage unavailable – app still works for this session */
  }
}

const uid = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).slice(0, 12)

export const MENTOR_POINTS = 20
export const STUDY_SESSION_POINTS = 20

export type Action =
  | { type: 'complete'; taskId: string; memberId: string }
  | { type: 'undo'; completionId: string }
  | { type: 'mentor'; teenId: string; kidId: string; note: string }
  | { type: 'review'; completionId: string; approve: boolean }
  | { type: 'addTask'; task: Omit<Task, 'id' | 'active' | 'createdAt'> }
  | { type: 'archiveTask'; taskId: string }
  | { type: 'addTest'; memberId: string; subject: string; date: string }
  | { type: 'buy'; rewardId: string; memberId: string }
  | { type: 'grant'; purchaseId: string }
  | { type: 'cancelPurchase'; purchaseId: string }
  | { type: 'setGoal'; goal: Omit<FamilyGoal, 'since'>; reset: boolean }
  | { type: 'reset' }

function reducer(state: AppState, a: Action): AppState {
  switch (a.type) {
    case 'complete': {
      const task = state.tasks.find((t) => t.id === a.taskId)
      if (!task) return state
      const pk = periodKey(task)
      const taken = state.completions.some(
        (c) => c.taskId === task.id && c.periodKey === pk && c.status !== 'rejected' &&
          (task.kind === 'bounty' || c.memberId === a.memberId),
      )
      if (taken) return state
      const c: Completion = {
        id: uid(),
        taskId: task.id,
        title: task.title,
        memberId: a.memberId,
        periodKey: pk,
        points: task.kind === 'homework' ? homeworkPoints(task) : task.points,
        status: task.needsApproval ? 'pending' : 'approved',
        createdAt: Date.now(),
      }
      return { ...state, completions: [...state.completions, c] }
    }
    case 'undo':
      return { ...state, completions: state.completions.filter((c) => c.id !== a.completionId) }
    case 'mentor': {
      const c: Completion = {
        id: uid(),
        taskId: 'mentor',
        title: a.note ? `שעת מנטור: ${a.note}` : 'שעת מנטור',
        memberId: a.teenId,
        partnerId: a.kidId,
        periodKey: dayKey(),
        points: MENTOR_POINTS,
        status: 'pending',
        createdAt: Date.now(),
      }
      return { ...state, completions: [...state.completions, c] }
    }
    case 'review':
      return {
        ...state,
        completions: state.completions.map((c) =>
          c.id === a.completionId ? { ...c, status: a.approve ? 'approved' : 'rejected' } : c,
        ),
      }
    case 'addTask':
      return { ...state, tasks: [...state.tasks, { ...a.task, id: uid(), active: true, createdAt: Date.now() }] }
    case 'archiveTask':
      return { ...state, tasks: state.tasks.map((t) => (t.id === a.taskId ? { ...t, active: false } : t)) }
    case 'addTest': {
      // Split preparation into up to 3 sessions on the days before the test.
      const today = dayKey()
      const sessions = [3, 2, 1].map((d) => addDays(a.date, -d)).filter((d) => d >= today)
      const total = sessions.length
      const tasks: Task[] = sessions.map((due, i) => ({
        id: uid(),
        title: `הכנה למבחן ב${a.subject} (${i + 1}/${total})`,
        icon: '📖',
        points: STUDY_SESSION_POINTS,
        kind: 'homework',
        recurrence: 'once',
        assignees: [a.memberId],
        needsApproval: false,
        dueDate: due,
        active: true,
        createdBy: a.memberId,
        createdAt: Date.now(),
      }))
      return { ...state, tasks: [...state.tasks, ...tasks] }
    }
    case 'buy': {
      const r = state.rewards.find((x) => x.id === a.rewardId)
      if (!r) return state
      return {
        ...state,
        purchases: [
          ...state.purchases,
          { id: uid(), rewardId: r.id, title: r.title, memberId: a.memberId, cost: r.cost, status: 'requested', createdAt: Date.now() },
        ],
      }
    }
    case 'grant':
      return { ...state, purchases: state.purchases.map((p) => (p.id === a.purchaseId ? { ...p, status: 'granted' } : p)) }
    case 'cancelPurchase':
      return { ...state, purchases: state.purchases.filter((p) => p.id !== a.purchaseId) }
    case 'setGoal':
      return {
        ...state,
        settings: { ...state.settings, goal: { ...a.goal, since: a.reset ? Date.now() : state.settings.goal.since } },
      }
    case 'reset':
      return createSeed()
  }
}

const Ctx = createContext<{ state: AppState; dispatch: (a: Action) => void } | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load)
  useEffect(() => save(state), [state])
  return <Ctx.Provider value={{ state, dispatch }}>{children}</Ctx.Provider>
}

export function useStore() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useStore outside StoreProvider')
  return v
}
