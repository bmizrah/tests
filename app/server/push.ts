/**
 * 🔔 Phone notifications (Web Push). Each phone that turned notifications on is stored with the family member using it
 * and which kinds of notifications they want. The keys (VAPID) are made once and kept in the database – never in the repo.
 *
 * What is sent:
 *  - right after an action (diffing the state before/after): a task waits for approval, a reward was bought, a money /
 *    shopping request, "it ran out"; and to a child: approved / sent back, reward given, money given, a parent's note, kudos…
 *  - on a timer (real time, never in test mode): an hour before a class / event, rides nobody took yet (morning, parents),
 *    and an evening reminder of the day's tasks (kids).
 */
import webpush from 'web-push'
import { kvGet, kvSet } from './db'
import { addDays, dayKey, tasksFor, turnWord, weekSummary } from '../src/lib/game'
import { badgesOf } from '../src/lib/badges'
import { GAME_TITLE, SETUP_GAMES, lastMover, secretsOf, shipsFleets, turnOf } from '../src/games/matches'
import { dayActivities, missingRides, rideLabel } from '../src/lib/schedule'
import type { AppState, Match, Member } from '../src/types'

export type PushKind = 'approvals' | 'mine' | 'activities' | 'evening' | 'rides' | 'family'

/** Which kinds a parent / a child can choose, with the labels shown in the app (in the order shown). */
export const PUSH_KINDS: Record<'parent' | 'child', PushKind[]> = {
  parent: ['approvals', 'rides', 'activities', 'family'],
  child: ['mine', 'activities', 'evening', 'family'],
}

export interface PushSub {
  endpoint: string
  keys: { p256dh: string; auth: string }
  memberId: string
  off: PushKind[]
  at: number
}

interface Msg { title: string; body?: string; tag?: string }

const SUBJECT = 'mailto:notifications@example.com'
let ready = false

function setup() {
  if (ready) return
  let keys = kvGet<{ publicKey: string; privateKey: string }>('vapid')
  if (!keys) { keys = webpush.generateVAPIDKeys(); kvSet('vapid', keys) }
  webpush.setVapidDetails(SUBJECT, keys.publicKey, keys.privateKey)
  ready = true
}

export function publicKey() { setup(); return kvGet<{ publicKey: string }>('vapid')!.publicKey }

const subs = () => kvGet<PushSub[]>('pushSubs') ?? []
const saveSubs = (list: PushSub[]) => kvSet('pushSubs', list)

export function subscribe(sub: Omit<PushSub, 'at'>) {
  saveSubs([...subs().filter((s) => s.endpoint !== sub.endpoint), { ...sub, at: Date.now() }])
}
export function unsubscribe(endpoint: string) { saveSubs(subs().filter((s) => s.endpoint !== endpoint)) }
export const findSub = (endpoint: string) => subs().find((s) => s.endpoint === endpoint)

/** Send to these members' phones (those that didn't turn this kind off). Dead subscriptions are removed. */
export async function notify(memberIds: string[], kind: PushKind, msg: Msg) {
  const to = subs().filter((s) => memberIds.includes(s.memberId) && !s.off.includes(kind))
  if (!to.length) return 0
  setup()
  const payload = JSON.stringify({ ...msg, url: '/' })
  const dead: string[] = []
  let sent = 0
  await Promise.all(to.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, { TTL: 6 * 3600, urgency: 'normal' })
      sent++
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) dead.push(s.endpoint)
      else console.error('[push] failed', code ?? e)
    }
  }))
  if (dead.length) saveSubs(subs().filter((s) => !dead.includes(s.endpoint)))
  return sent
}

/** A test notification to one phone. */
export async function sendTest(endpoint: string) {
  const s = findSub(endpoint)
  if (!s) return false
  setup()
  await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify({ title: '🔔 זה עובד!', body: 'מעכשיו תקבלו כאן התראות מהבית שלנו', tag: 'test', url: '/' }))
  return true
}

// ---------- what an action changed ----------

const newOnes = <T extends { id: string }>(before: T[] | undefined, after: T[] | undefined) => {
  const had = new Set((before ?? []).map((x) => x.id))
  return (after ?? []).filter((x) => !had.has(x.id))
}
const changed = <T extends { id: string }>(before: T[] | undefined, after: T[] | undefined, was: (x: T) => boolean, now: (x: T) => boolean) => {
  const old = new Map((before ?? []).map((x) => [x.id, x]))
  return (after ?? []).filter((x) => { const o = old.get(x.id); return !!o && was(o) && now(x) })
}

/** Notifications for what one action did. */
export function afterAction(prev: AppState, next: AppState) {
  const name = (id: string) => next.members.find((m) => m.id === id)?.name ?? ''
  // A child's request goes to both parents – even when it was made on a phone where a parent is signed in (a shared phone).
  const parents = next.members.filter((m) => m.role === 'parent').map((m) => m.id)
  const cur = next.settings.currencyName
  const out: [string[], PushKind, Msg][] = []

  // → parents
  for (const c of newOnes(prev.completions, next.completions)) {
    if (c.status === 'pending') out.push([parents, 'approvals', { title: `✓ ${name(c.memberId)}: ${c.title}`, body: c.photo ? 'עם תמונה 📸 · מחכה לאישור' : 'מחכה לאישור', tag: `approve-${c.memberId}` }])
  }
  for (const p of newOnes(prev.purchases, next.purchases)) {
    out.push([parents, 'approvals', { title: `🎁 ${name(p.memberId)} קנה/תה פרס`, body: `${p.title} · ${p.cost} ${cur}`, tag: `reward-${p.id}` }])
  }
  for (const r of newOnes(prev.moneyRequests, next.moneyRequests)) {
    out.push([parents, 'approvals', { title: `💰 ${name(r.memberId)} מבקש/ת ₪${r.amount}`, body: r.reason, tag: `money-${r.id}` }])
  }
  for (const i of newOnes(prev.shopping.items, next.shopping.items)) {
    if (i.ranOut) out.push([parents, 'approvals', { title: `🔔 נגמר בבית: ${i.name}`, body: `${name(i.addedBy)} סימן/ה – נכנס לרשימת הקניות`, tag: `ranout-${i.id}` }])
    else if (i.pending) out.push([parents, 'approvals', { title: `🛒 ${name(i.addedBy)} מבקש/ת לקניות`, body: i.name, tag: `shop-${i.addedBy}` }])
  }

  // → a child
  for (const c of changed(prev.completions, next.completions, (x) => x.status === 'pending', (x) => x.status !== 'pending')) {
    if (c.status === 'approved') out.push([[c.memberId], 'mine', { title: `⭐ אושר: ${c.title}`, body: `+${c.points} ${cur}${c.note ? ` · "${c.note}"` : ''}`, tag: `approved-${c.memberId}` }])
    else if (c.status === 'rejected') out.push([[c.memberId], 'mine', { title: `↩️ ${c.title} – עוד לא`, body: c.note || 'כדאי לבדוק מה חסר ולסמן שוב', tag: `rejected-${c.id}` }])
  }
  // a parent changed their mind about something sent back
  for (const c of changed(prev.completions, next.completions, (x) => x.status === 'rejected', (x) => x.status === 'approved')) {
    out.push([[c.memberId], 'mine', { title: `⭐ אושר בכל זאת: ${c.title}`, body: `+${c.points} ${cur}`, tag: `approved-${c.memberId}` }])
  }
  // a parent recorded a mentoring session – both children get the coins
  for (const c of newOnes(prev.completions, next.completions)) {
    if (c.status === 'approved' && c.taskId === 'mentor') {
      out.push([[c.memberId], 'mine', { title: `🤝 ${c.title}`, body: `+${c.points} ${cur} על העזרה ל${name(c.partnerId ?? '')} – כל הכבוד!`, tag: `mentor-${c.id}` }])
      if (c.partnerId) out.push([[c.partnerId], 'mine', { title: `🤝 ${name(c.memberId)} עזר/ה לך`, body: `גם את/ה מקבל/ת +${c.partnerPoints ?? c.points} ${cur}`, tag: `mentor-${c.id}-p` }])
    }
  }
  for (const p of changed(prev.purchases, next.purchases, (x) => x.status === 'requested', (x) => x.status === 'granted')) {
    out.push([[p.memberId], 'mine', { title: `🎁 קיבלת: ${p.title}`, body: 'תהנו!', tag: `granted-${p.id}` }])
  }
  for (const r of changed(prev.moneyRequests, next.moneyRequests, (x) => x.status === 'requested', (x) => x.status !== 'requested')) {
    out.push([[r.memberId], 'mine', r.status === 'paid'
      ? { title: `👛 קיבלת ₪${r.amount}`, body: r.reason, tag: `money-${r.id}` }
      : { title: `💰 הבקשה ל-₪${r.amount} – לא עכשיו`, body: r.reason, tag: `money-${r.id}` }])
  }
  for (const e of newOnes(prev.ledger, next.ledger)) {
    if (e.kind === 'adjust') out.push([[e.memberId], 'mine', { title: e.amount >= 0 ? `🎁 +₪${e.amount} בארנק` : `➖ ₪${-e.amount} ירד מהארנק`, body: e.note, tag: `adjust-${e.id}` }])
  }
  for (const n of newOnes(prev.nudges, next.nudges)) {
    out.push([[n.memberId], 'mine', { title: `💬 ${name(n.by)}`, body: n.text, tag: `nudge-${n.id}` }])
  }

  // → everyone / one person
  for (const a of newOnes(prev.announcements, next.announcements)) {
    out.push([next.members.filter((m) => m.id !== a.by).map((m) => m.id), 'family', { title: `${a.icon} ${a.text}`, body: name(a.by), tag: `announce-${a.id}` }])
  }
  // 📌 a new reminder → the children it is for
  for (const r of newOnes(prev.reminders, next.reminders)) {
    const when = r.date === dayKey() ? 'היום' : r.date === addDays(dayKey(), 1) ? 'מחר' : `ב-${r.date.slice(8, 10)}/${r.date.slice(5, 7)}`
    out.push([r.for, 'mine', { title: `${r.icon} תזכורת: ${r.text}`, body: [`${when}${r.time ? ` ב-${r.time}` : ''}`, r.items?.length ? `🎒 ${r.items.join(', ')}` : ''].filter(Boolean).join(' · '), tag: `rem-${r.id}` }])
  }
  // 🔄 swaps between siblings
  const title = (id?: string) => next.tasks.find((t) => t.id === id)?.title ?? ''
  const when = (id: string) => { const t = next.tasks.find((x) => x.id === id); return t ? turnWord(t) : 'השבוע' }
  for (const r of newOnes(prev.swaps, next.swaps)) {
    const w = when(r.taskId)
    out.push([[r.to], 'mine', { title: `🔄 ${name(r.from)} מבקש/ת להחליף איתך`, body: r.backTaskId ? `את/ה: ${title(r.taskId)} · ${name(r.from)}: ${title(r.backTaskId)} – רק ${w}` : `לעשות במקומו/ה ${w}: ${title(r.taskId)}`, tag: `swap-${r.id}` }])
  }
  for (const r of changed(prev.swaps, next.swaps, (x) => x.status === 'open', (x) => x.status === 'accepted' || x.status === 'declined')) {
    const w = when(r.taskId)
    out.push([[r.from], 'mine', r.status === 'accepted'
      ? { title: `🔄 ${name(r.to)} הסכים/ה!`, body: r.backTaskId ? `${w} את/ה: ${title(r.backTaskId)}` : `${title(r.taskId)} – ${w} אצל ${name(r.to)}`, tag: `swap-${r.id}` }
      : { title: `🔄 ${name(r.to)} לא יכול/ה להחליף ${w}`, body: title(r.taskId), tag: `swap-${r.id}` }])
    if (r.status === 'accepted') out.push([parents, 'family', { title: `🔄 ${name(r.from)} ו${name(r.to)} החליפו ${w}`, body: r.backTaskId ? `${title(r.taskId)} ⇄ ${title(r.backTaskId)}` : `${title(r.taskId)} → ${name(r.to)}`, tag: `swap-${r.id}` }])
  }

  // 📱 games between phones
  const ready = (m: Match) => (m.game === 'ships' ? !!shipsFleets(m) : !!secretsOf(m))
  for (const m of newOnes(prev.matches, next.matches)) {
    const to = m.players.find((id) => id !== m.by)!
    if (m.rematchOf && m.tally) {
      const w = (id: string) => m.tally!.wins[id] ?? 0
      out.push([[to], 'mine', { title: `🔁 ${name(m.by)} רוצה עוד סיבוב ב${GAME_TITLE[m.game]}!`, body: `בינתיים: ${name(to)} ${w(to)} – ${w(m.by)} ${name(m.by)}`, tag: `match-${m.rematchOf}` }])
    } else out.push([[to], 'mine', { title: `🎮 ${name(m.by)} מזמין/ה אותך ל${GAME_TITLE[m.game]}`, body: 'נכנסים למשפחה ← 🎮 משחקים כדי לשחק', tag: `match-${m.id}` }])
  }
  for (const m of next.matches ?? []) {
    const was = prev.matches?.find((x) => x.id === m.id)
    if (!was) continue
    const g = GAME_TITLE[m.game]
    if (was.status === 'invited' && m.status === 'playing') {
      const first = m.players[0]
      out.push([[m.by], 'mine', { title: `🎮 ${name(m.players.find((id) => id !== m.by)!)} מוכן/ה ל${g}!`, body: first === m.by ? 'התור שלך – פותחים' : `${name(first)} פותח/ת`, tag: `match-${m.id}` }])
    } else if (was.status === 'invited' && m.status === 'declined') {
      out.push([[m.by], 'mine', { title: `🎮 ${name(m.players.find((id) => id !== m.by)!)} לא יכול/ה עכשיו`, body: g, tag: `match-${m.id}` }])
    } else if (SETUP_GAMES.includes(m.game) && m.status === 'playing' && ready(m) && !ready(was)) {
      const title = m.game === 'ships' ? '🚢 שני הציים מוכנים – התור שלך לירות!' : m.game === 'bulls' ? '🎯 שני הקודים מוכנים – התור שלך לנחש!' : '🔤 שתי המילים מוכנות – התור שלך לנחש!'
      out.push([[m.players[0]], 'mine', { title, body: `נגד ${name(m.players[1])}`, tag: `match-${m.id}` }])
    } else if (m.moves.length > was.moves.length && m.status === 'playing') {
      const t = turnOf(m)
      if (t === null) continue
      const who = m.players[t]
      out.push([[who], 'mine', { title: `🎮 התור שלך ב${g}`, body: `נגד ${name(m.players.find((id) => id !== who)!)}`, tag: `match-${m.id}` }])
    } else if (was.status === 'playing' && m.status === 'over') {
      const lm = lastMover(m)
      const last = m.resigned ?? m.players[lm ?? (m.moves.length - 1) % 2] // whoever caused the end already knows
      const other = m.players.find((id) => id !== last)!
      const text = m.resigned ? `${name(m.resigned)} ויתר/ה – ניצחת! 🏆` : m.winner === null ? 'תיקו 🤝' : m.players[m.winner!] === other ? 'ניצחת! 🏆' : `${name(m.players[m.winner!])} ניצח/ה הפעם`
      out.push([[other], 'mine', { title: `🎮 ${g}: ${text}`, body: `נגד ${name(last)}`, tag: `match-${m.id}` }])
    }
  }

  // 🏅 a new badge
  for (const kid of next.members.filter((m) => m.role !== 'parent')) {
    const had = new Set(badgesOf(prev, kid.id).filter((b) => b.earned).map((b) => b.id))
    for (const b of badgesOf(next, kid.id)) {
      if (b.earned && !had.has(b.id)) out.push([[kid.id], 'mine', { title: `🏅 תג חדש: ${b.icon} ${b.title}!`, body: b.hint, tag: `badge-${b.id}` }])
    }
  }

  for (const k of newOnes(prev.kudos, next.kudos)) {
    out.push([[k.to], 'family', { title: `💛 ${name(k.from)} כתב/ה לך`, body: k.text, tag: `kudos-${k.id}` }])
  }
  for (const [to, kind, msg] of out) if (to.length) void notify(to, kind, msg)
}

// ---------- on a timer ----------

const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

/** Every minute: reminders that depend on the time of day. Uses the real clock – nothing is sent in test mode. */
export function startPushTimers(getState: () => AppState) {
  const tick = () => {
    const state = getState()
    if (state.sandbox || !subs().length) return
    const now = new Date()
    const today = dayKey(now)
    const nowMin = minutes(hm(now))
    const sent = new Set(kvGet<string[]>('pushSent') ?? [])
    const fresh: string[] = []
    const once = (key: string) => { if (sent.has(key)) return false; sent.add(key); fresh.push(key); return true }
    const names = (ids: string[]) => ids.map((id) => state.members.find((m) => m.id === id)?.name).filter(Boolean).join(', ')

    // ⏰ an hour before a class / event – to whoever it is for, and to the parent who drives
    for (const o of dayActivities(state, today)) {
      const a = o.activity
      if (o.cancelled || !a.time) continue
      const left = minutes(a.time) - nowMin
      if (left <= 0 || left > 60 || !once(`act:${a.id}:${today}`)) continue
      const ride = !a.noRide ? rideLabel(state, o.rideTo) : null
      const body = [a.place ? `📍 ${a.place}` : '', a.bring?.length ? `🎒 לקחת: ${a.bring.join(', ')}` : '', ride ? `🚗 מסיע: ${ride}` : ''].filter(Boolean).join(' · ')
      void notify(a.memberIds, 'activities', { title: `${a.icon} ${a.title} ב-${a.time}`, body: body || undefined, tag: `act-${a.id}` })
      const drivers = [o.rideTo, o.rideBack].filter((r) => state.members.some((m) => m.id === r && m.role === 'parent') && !a.memberIds.includes(r))
      for (const d of new Set(drivers)) {
        const leg = d === o.rideTo && d === o.rideBack ? 'הלוך וחזור' : d === o.rideTo ? 'הלוך' : `חזור${a.end ? ` ב-${a.end}` : ''}`
        void notify([d], 'rides', { title: `🚗 הסעה שלך ב-${d === o.rideTo ? a.time : a.end ?? a.time} (${leg})`, body: `${names(a.memberIds)} · ${a.icon} ${a.title} ב-${a.time}`, tag: `drive-${a.id}` })
      }
    }

    // 📌 reminders: at their time; without a time – the evening before (18:30) and that morning (07:00)
    for (const r of state.reminders ?? []) {
      const left = r.for.filter((id) => !r.doneBy?.[id])
      if (!left.length) continue
      const items = r.items?.length ? `🎒 ${r.items.join(', ')}` : undefined
      let key = '', title = ''
      if (r.date === today && r.time) { const m = minutes(r.time); if (nowMin >= m && nowMin < m + 120) { key = 'at'; title = `${r.icon} עכשיו: ${r.text}` } }
      else if (r.date === today && nowMin >= 7 * 60 && nowMin < 11 * 60) { key = 'morning'; title = `${r.icon} היום: ${r.text}` }
      else if (!r.time && r.date === addDays(today, 1) && nowMin >= 18 * 60 + 30 && nowMin < 21 * 60) { key = 'eve'; title = `${r.icon} מחר: ${r.text}` }
      if (key && once(`rem:${r.id}:${key}:${today}`)) void notify(left, 'mine', { title, body: items, tag: `rem-${r.id}` })
    }

    // 🚗 07:30 – rides nobody took today
    if (nowMin >= 7 * 60 + 30 && nowMin < 12 * 60) {
      const missing = missingRides(state, today)
      if (missing.length && once(`rides:${today}`)) {
        const parents = state.members.filter((m) => m.role === 'parent').map((m) => m.id)
        const list = missing.map(({ occ, leg }) => `${occ.activity.time} ${occ.activity.title} (${leg === 'to' ? 'הלוך' : 'חזור'})`).join(' · ')
        void notify(parents, 'rides', { title: '🚗 היום עוד לא נקבע מי מסיע', body: list, tag: 'rides' })
      }
    }

    // 🌙 18:30 – a gentle reminder of today's tasks that aren't done yet
    if (nowMin >= 18 * 60 + 30 && nowMin < 21 * 60) {
      for (const kid of state.members.filter((m: Member) => m.role !== 'parent')) {
        const t = tasksFor(state, kid, now)
        const left = [...t.routine, ...t.chores].filter((i) => !i.done)
        if (!left.length || !once(`evening:${kid.id}:${today}`)) continue
        void notify([kid.id], 'evening', {
          title: left.length === 1 ? `🌙 נשארה משימה אחת להיום` : `🌙 נשארו ${left.length} משימות להיום`,
          body: left.slice(0, 3).map((i) => `${i.task.icon} ${i.task.title}`).join(' · '),
          tag: 'evening',
        })
      }
    }

    // 📊 Friday 13:00 – the week in one notification: each child gets theirs, parents get everyone's
    if (now.getDay() === 5 && nowMin >= 13 * 60 && nowMin < 20 * 60 && once(`week:${today}`)) {
      const kids = state.members.filter((m) => m.role !== 'parent')
      const lines: string[] = []
      for (const kid of kids) {
        const w = weekSummary(state, kid.id, now)
        const vs = w.lastCoins ? (w.coins > w.lastCoins ? ' ⬆️' : w.coins < w.lastCoins ? '' : ' =') : ''
        const cheer = w.done === 0 ? 'שבוע חדש מתחיל ביום ראשון – אפשר להתחיל מחדש 💪'
          : w.coins > w.lastCoins && w.lastCoins > 0 ? `יותר מהשבוע שעבר (${w.lastCoins}) – כל הכבוד! 🚀`
          : 'שבת שלום! 🌟'
        void notify([kid.id], 'mine', {
          title: `📊 השבוע שלך: ${w.done} משימות · +${w.coins} ${state.settings.currencyName}${w.streak > 1 ? ` · 🔥 ${w.streak}` : ''}`,
          body: `${w.waiting ? `עוד ${w.waiting} מחכים לאישור · ` : ''}${cheer}`,
          tag: 'week',
        })
        lines.push(`${kid.name}: ${w.done} · +${w.coins}${vs}${w.streak > 1 ? ` 🔥${w.streak}` : ''}`)
      }
      const parents = state.members.filter((m) => m.role === 'parent').map((m) => m.id)
      void notify(parents, 'family', { title: '📊 סיכום השבוע של הילדים', body: lines.join(' · '), tag: 'week' })
    }

    if (fresh.length) kvSet('pushSent', [...sent].filter((k) => k.includes(today) || fresh.includes(k)).slice(-500))
  }
  setInterval(tick, 60_000).unref()
  tick()
}
