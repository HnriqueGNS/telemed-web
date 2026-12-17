import type { TextareaHTMLAttributes } from 'react'

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & { id: string; label: string; ajuda?: string; wrap?: string }

/** Campo de texto longo, no mesmo visual do Input. */
export function AreaTexto({ id, label, ajuda, className = '', wrap = 'mb-4', ...p }: Props) {
  return (
    <div className={wrap}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-800">
        {label}
      </label>
      <textarea
        id={id}
        {...p}
        aria-describedby={ajuda ? `${id}-a` : undefined}
        className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 outline-none placeholder:text-slate-400 focus:border-marca-700 focus:ring-4 focus:ring-marca-700/15 disabled:bg-slate-50 ${className}`}
      />
      {ajuda && (
        <p id={`${id}-a`} className="mt-1 text-xs text-slate-600">
          {ajuda}
        </p>
      )}
    </div>
  )
}
