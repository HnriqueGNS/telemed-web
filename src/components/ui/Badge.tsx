import type { ReactNode } from 'react'
import { Icon } from './Icon'

export type Tom = 'neutro' | 'ok' | 'alerta' | 'perigo' | 'marca'
const TONS: Record<Tom, string> = {
  neutro: 'bg-slate-100 text-slate-700 ring-slate-200',
  ok: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  alerta: 'bg-amber-50 text-amber-900 ring-amber-200',
  perigo: 'bg-rose-50 text-rose-800 ring-rose-200',
  marca: 'bg-marca-50 text-marca-800 ring-marca-100',
}

export function Badge({ tom = 'neutro', icone, children }: { tom?: Tom; icone?: string; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${TONS[tom]}`}>
      {icone && <Icon name={icone} />}
      {children}
    </span>
  )
}
