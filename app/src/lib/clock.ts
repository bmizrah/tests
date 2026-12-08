/**
 * ⏩ The app's clock. Normally the real time. In test mode the parents can jump days ahead ("next day",
 * "a week ahead") – then every "what day is it?" in the app (tasks, streaks, rotation, savings…) moves too.
 * Shared by browser and server: both call syncClock(state) whenever the state changes.
 */
import type { AppState } from '../types'

const DAY = 864e5
let offset = 0

export const clockNow = () => Date.now() + offset
export const clockDate = () => new Date(clockNow())
export const clockOffsetDays = () => Math.round(offset / DAY)

export function syncClock(state: Pick<AppState, 'sandbox'> | null | undefined) {
  offset = (state?.sandbox?.daysAdvanced ?? 0) * DAY
}
