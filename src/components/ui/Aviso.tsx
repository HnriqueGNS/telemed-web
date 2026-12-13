import type { ReactNode } from 'react'
import { Icon } from './Icon'

type TomAviso = 'erro' | 'ok' | 'info' | 'alerta'
const TONS: Record<TomAviso, [classe: string, icone: string, papel: 'alert' | 'status']> = {
  erro: ['bg-rose-50 text-rose-800 ring-rose-200', 'exclamation-triangle', 'alert'],
  ok: ['bg-emerald-50 text-emerald-900 ring-emerald-200', 'check-circle', 'status'],
  info: ['bg-marca-50 text-marca-900 ring-marca-100', 'info-circle', 'status'],
  alerta: ['bg-amber-50 text-amber-900 ring-amber-200', 'exclamation-triangle', 'status'],
}

export function Aviso({ tom = 'erro', className = 'mb-4', children }: { tom?: TomAviso; className?: string; children?: ReactNode }) {
  if (!children) return null
  const [classe, icone, papel] = TONS[tom]
  return (
    <div role={papel} className={`flex gap-2 rounded-lg px-3 py-2.5 text-sm ring-1 ${classe} ${className}`}>
      <Icon name={icone} className="mt-0.5" />
      <div>{children}</div>
    </div>
  )
}
