export type Role = 'parent' | 'teen' | 'kid'

export interface Member {
  id: string
  name: string
  role: Role
  emoji: string
  /** Tailwind color family used for this member (e.g. "sky"). */
  color: string
  birthYear: number
}

/**
 * routine  – personal recurring task (make bed, pack bag)
 * rotation – shared chore whose owner rotates weekly between assignees
 * oneoff   – single task assigned by a parent
 * bounty   – open task, first child to complete it gets the points
 * homework – homework / test-prep item with a due date
 */
export type TaskKind = 'routine' | 'rotation' | 'oneoff' | 'bounty' | 'homework'
export type Recurrence = 'daily' | 'weekly' | 'once'

export interface Task {
  id: string
  title: string
  icon: string
  points: number
  kind: TaskKind
  recurrence: Recurrence
  /** For rotation: the rotation order. For bounty: empty = all children. */
  assignees: string[]
  needsApproval: boolean
  /** YYYY-MM-DD, homework only */
  dueDate?: string
  active: boolean
  createdBy: string
  createdAt: number
}

export type CompletionStatus = 'pending' | 'approved' | 'rejected'

export interface Completion {
  id: string
  /** task id, or "mentor" for a mentoring session */
  taskId: string
  title: string
  memberId: string
  /** Mentoring: the sibling who was helped – also gets the points. */
  partnerId?: string
  /** daily → YYYY-MM-DD, weekly → W:YYYY-MM-DD (week start), once → "once" */
  periodKey: string
  points: number
  status: CompletionStatus
  createdAt: number
}

export interface Reward {
  id: string
  title: string
  icon: string
  cost: number
  roles: Role[]
  /** Optional: restrict to specific members (e.g. the car → only Gal). */
  onlyFor?: string[]
}

export interface Purchase {
  id: string
  rewardId: string
  title: string
  memberId: string
  cost: number
  status: 'requested' | 'granted'
  createdAt: number
}

export interface FamilyGoal {
  title: string
  icon: string
  target: number
  /** Points earned from this timestamp onward count toward the goal. */
  since: number
}

export interface Settings {
  currencyName: string
  goal: FamilyGoal
}

export interface AppState {
  version: 1
  members: Member[]
  tasks: Task[]
  completions: Completion[]
  rewards: Reward[]
  purchases: Purchase[]
  settings: Settings
}
