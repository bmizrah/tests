import type { ReactNode } from 'react'
import type { Member } from '../types'

/** Static class names per member color (Tailwind needs literal strings). */
export const palette: Record<string, { solid: string; soft: string; text: string; ring: string; bar: string; grad: string }> = {
  indigo: { solid: 'bg-indigo-600', soft: 'bg-indigo-50', text: 'text-indigo-700', ring: 'ring-indigo-300', bar: 'bg-indigo-500', grad: 'from-indigo-500 to-indigo-700' },
  rose: { solid: 'bg-rose-500', soft: 'bg-rose-50', text: 'text-rose-700', ring: 'ring-rose-300', bar: 'bg-rose-500', grad: 'from-rose-400 to-rose-600' },
  sky: { solid: 'bg-sky-500', soft: 'bg-sky-50', text: 'text-sky-700', ring: 'ring-sky-300', bar: 'bg-sky-500', grad: 'from-sky-400 to-sky-600' },
  emerald: { solid: 'bg-emerald-500', soft: 'bg-emerald-50', text: 'text-emerald-700', ring: 'ring-emerald-300', bar: 'bg-emerald-500', grad: 'from-emerald-400 to-emerald-600' },
  amber: { solid: 'bg-amber-500', soft: 'bg-amber-50', text: 'text-amber-700', ring: 'ring-amber-300', bar: 'bg-amber-500', grad: 'from-amber-400 to-orange-500' },
  violet: { solid: 'bg-violet-500', soft: 'bg-violet-50', text: 'text-violet-700', ring: 'ring-violet-300', bar: 'bg-violet-500', grad: 'from-violet-400 to-fuchsia-500' },
}
export const pal = (m: Member) => palette[m.color] ?? palette.indigo

export function Avatar({ member, size = 'md' }: { member: Member; size?: 'sm' | 'md' | 'lg' }) {
  const s = { sm: 'w-8 h-8 text-base', md: 'w-11 h-11 text-2xl', lg: 'w-20 h-20 text-5xl' }[size]
  return (
    <span className={`${s} ${pal(member).soft} ring-2 ${pal(member).ring} rounded-full inline-flex items-center justify-center shrink-0`}>
      {member.emoji}
    </span>
  )
}

export function Bar({ value, className = 'bg-indigo-500', track = 'bg-slate-200', h = 'h-2.5' }: { value: number; className?: string; track?: string; h?: string }) {
  return (
    <div className={`${track} ${h} rounded-full overflow-hidden`}>
      <div className={`${className} h-full rounded-full transition-all duration-500`} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  )
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-6">
      <div className="flex items-baseline justify-between mb-2 px-1">
        <h2 className="font-bold text-slate-800">{title}</h2>
        {aside && <span className="text-sm text-slate-500">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="text-center text-slate-400 text-sm py-6 bg-white rounded-2xl border border-dashed border-slate-200">{children}</div>
}

export interface Tab<T extends string> { id: T; label: string; icon: string; badge?: number }

export function BottomNav<T extends string>({ tabs, active, onChange, dark }: { tabs: Tab<T>[]; active: T; onChange: (t: T) => void; dark?: boolean }) {
  return (
    <nav className={`fixed bottom-0 inset-x-0 z-20 border-t ${dark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'} pb-[env(safe-area-inset-bottom)]`}>
      <div className="max-w-xl mx-auto grid" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
        {tabs.map((t) => {
          const on = t.id === active
          return (
            <button key={t.id} onClick={() => onChange(t.id)}
              className={`relative py-2.5 flex flex-col items-center gap-0.5 text-xs font-medium ${on ? (dark ? 'text-white' : 'text-indigo-600') : 'text-slate-400'}`}>
              <span className={`text-xl ${on ? '' : 'grayscale opacity-70'}`}>{t.icon}</span>
              {t.label}
              {!!t.badge && <span className="absolute top-1 left-1/2 ml-2 min-w-5 h-5 px-1 rounded-full bg-rose-500 text-white text-[11px] flex items-center justify-center">{t.badge}</span>}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-30 flex items-end sm:items-center justify-center bg-slate-900/40" onClick={onClose}>
      <div className="bg-white w-full max-w-xl rounded-t-3xl sm:rounded-3xl p-5 pb-8 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold">{title}</h3>
          <button onClick={onClose} className="w-9 h-9 rounded-full bg-slate-100 text-slate-500" aria-label="סגירה">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export const inputCls = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-300'
export const btnPrimary = 'rounded-xl bg-indigo-600 text-white font-semibold px-4 py-2.5 active:scale-[.98] disabled:opacity-40'
export const btnGhost = 'rounded-xl bg-slate-100 text-slate-700 font-medium px-4 py-2.5 active:scale-[.98]'

/** Wraps a single input in a <label>; pass `group` for button groups (a label would forward clicks to the first button). */
export function Field({ label, group, children }: { label: string; group?: boolean; children: ReactNode }) {
  const Tag = group ? 'div' : 'label'
  return (
    <Tag className="block mb-3" role={group ? 'group' : undefined} aria-label={group ? label : undefined}>
      <span className="block text-sm text-slate-600 mb-1">{label}</span>
      {children}
    </Tag>
  )
}

export function Toast({ text }: { text: string | null }) {
  if (!text) return null
  return (
    <div className="fixed top-4 inset-x-0 z-40 flex justify-center pointer-events-none">
      <div className="animate-pop bg-slate-900 text-white rounded-full px-5 py-2.5 shadow-lg font-medium">{text}</div>
    </div>
  )
}
