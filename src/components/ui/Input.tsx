import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react'
import { Icon } from './Icon'

type Props = InputHTMLAttributes<HTMLInputElement> & {
  id: string
  label?: string
  erro?: string | false
  icone?: string
  sufixo?: ReactNode
  ajuda?: string
  wrap?: string
}

export const Input = forwardRef<HTMLInputElement, Props>(function Input(
  { id, label, erro, icone, sufixo, ajuda, className = '', wrap = 'mb-4', ...p },
  ref,
) {
  const descricao = erro ? `${id}-e` : ajuda ? `${id}-a` : p['aria-describedby']
  return (
    <div className={wrap}>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-800">
          {label}
        </label>
      )}
      <div className="relative">
        {icone && (
          <Icon name={icone} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        )}
        <input
          id={id}
          ref={ref}
          {...p}
          aria-invalid={erro ? true : undefined}
          aria-describedby={descricao}
          className={`h-11 w-full rounded-lg border bg-white text-base text-slate-900 outline-none placeholder:text-slate-400 focus:border-marca-700 focus:ring-4 focus:ring-marca-700/15 ${icone ? 'pl-10' : 'pl-3'} ${sufixo ? 'pr-11' : 'pr-3'} ${erro ? 'border-rose-500' : 'border-slate-300'} ${className}`}
        />
        {sufixo && <div className="absolute right-1 top-1/2 -translate-y-1/2">{sufixo}</div>}
      </div>
      {ajuda && !erro && <p id={`${id}-a`} className="mt-1 text-xs text-slate-600">{ajuda}</p>}
      {erro && <p id={`${id}-e`} className="mt-1 text-sm text-rose-700">{erro}</p>}
    </div>
  )
})

export function OlhoSenha({ ver, setVer }: { ver: boolean; setVer: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => setVer(!ver)}
      aria-label={ver ? 'Ocultar senha' : 'Mostrar senha'}
      aria-pressed={ver}
      className="grid h-9 w-9 place-items-center rounded-md text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700"
    >
      <Icon name={ver ? 'eye-slash' : 'eye'} />
    </button>
  )
}
