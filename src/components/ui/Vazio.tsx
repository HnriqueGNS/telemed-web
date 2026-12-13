import type { ReactNode } from 'react'
import { Icon } from './Icon'

export function Vazio({ icone, titulo, texto, acao }: { icone: string; titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-xl text-slate-500">
        <Icon name={icone} />
      </span>
      <p className="font-semibold text-slate-900">{titulo}</p>
      {texto && <p className="mt-1 max-w-sm text-sm text-slate-600">{texto}</p>}
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  )
}
