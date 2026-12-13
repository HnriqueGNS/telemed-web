import type { ButtonHTMLAttributes } from 'react'
import { Icon } from './Icon'

type Variante = 'p' | 's' | 'perigo' | 'claro' | 'fantasma'
type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; tamanho?: 'md' | 'sm'; carregando?: boolean }

const VARIANTES: Record<Variante, string> = {
  p: 'bg-marca-700 text-white hover:bg-marca-800',
  s: 'bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50',
  perigo: 'bg-rose-700 text-white hover:bg-rose-800',
  claro: 'bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20',
  fantasma: 'text-marca-700 hover:bg-marca-50',
}

export const linkClasse =
  'rounded font-medium text-marca-700 underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700'

export function Btn({ variante = 'p', tamanho = 'md', carregando, className = '', children, disabled, ...p }: Props) {
  const t = tamanho === 'sm' ? 'h-9 px-3 text-sm' : 'h-11 px-4'
  return (
    <button
      {...p}
      disabled={carregando || disabled}
      aria-busy={carregando || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-marca-700/30 disabled:cursor-not-allowed disabled:opacity-55 ${t} ${VARIANTES[variante]} ${className}`}
    >
      {carregando && <Icon name="arrow-repeat" className="animate-spin" />}
      {children}
    </button>
  )
}
