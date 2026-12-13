import type { ReactNode } from 'react'

export function Cartao({ titulo, acao, className = '', corpo = 'p-5', children }: {
  titulo?: string
  acao?: ReactNode
  className?: string
  corpo?: string
  children: ReactNode
}) {
  return (
    <section className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>
      {titulo && (
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <h2 className="font-semibold text-slate-900">{titulo}</h2>
          {acao}
        </div>
      )}
      <div className={corpo}>{children}</div>
    </section>
  )
}
