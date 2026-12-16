import type { SelectHTMLAttributes } from 'react'
import { Icon } from './Icon'

type Props = SelectHTMLAttributes<HTMLSelectElement> & { id: string; label?: string; erro?: string | false; wrap?: string }

/** Select nativo com o mesmo visual do Input (rótulo, borda e erro). */
export function Select({ id, label, erro, wrap = 'mb-4', className = '', children, ...p }: Props) {
  return (
    <div className={wrap}>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-800">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={id}
          {...p}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? `${id}-e` : p['aria-describedby']}
          className={`h-11 w-full appearance-none rounded-lg border bg-white pl-3 pr-10 text-base text-slate-900 outline-none focus:border-marca-700 focus:ring-4 focus:ring-marca-700/15 ${erro ? 'border-rose-500' : 'border-slate-300'} ${className}`}
        >
          {children}
        </select>
        <Icon name="chevron-down" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
      </div>
      {erro && (
        <p id={`${id}-e`} className="mt-1 text-sm text-rose-700">
          {erro}
        </p>
      )}
    </div>
  )
}
