/** The last character typed (an emoji can be several code points). */
export const lastGrapheme = (v: string) => [...new Intl.Segmenter().segment(v.trim())].pop()?.segment ?? ''

export interface IconGroup { name: string; icons: string[] }

/** Icons in named groups + "or your own" (any emoji from the phone's keyboard). */
export function IconPicker({ groups, value, onChange }: { groups: IconGroup[]; value?: string; onChange: (icon: string) => void }) {
  return (
    <>
      <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-100 p-2 grid gap-2">
        {groups.map((g) => (
          <div key={g.name}>
            {groups.length > 1 && <div className="text-xs text-slate-400 mb-1">{g.name}</div>}
            <div className="flex flex-wrap gap-1">
              {g.icons.map((i) => (
                <button key={i} type="button" onClick={() => onChange(i)}
                  className={`w-10 h-10 rounded-xl text-xl ${value === i ? 'bg-indigo-100 ring-2 ring-indigo-400' : 'bg-slate-50'}`}>{i}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <label className="flex items-center gap-2 mt-2 text-sm text-slate-600">
        <span>או אייקון משלכם:</span>
        <input className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-center text-xl" value={value ?? ''} maxLength={8}
          onChange={(e) => onChange(lastGrapheme(e.target.value) || value || '')} />
        <span className="text-xs text-slate-400">(מקלדת אימוג'י)</span>
      </label>
    </>
  )
}
