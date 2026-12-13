import { useRef, type KeyboardEvent } from 'react'

type Item<K extends string> = readonly [chave: K, rotulo: string, contador?: number]
type Props<K extends string> = {
  itens: readonly Item<K>[]
  valor: K
  onChange: (k: K) => void
  rotulo: string
  escuro?: boolean
  className?: string
}

/** Controle segmentado (abas horizontais), assinatura do padrão Equilibrada. Setas trocam de aba. */
export function Abas<K extends string>({ itens, valor, onChange, rotulo, escuro, className = '' }: Props<K>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const teclado = (e: KeyboardEvent, i: number) => {
    const passo = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!passo) return
    e.preventDefault()
    const n = (i + passo + itens.length) % itens.length
    onChange(itens[n][0])
    refs.current[n]?.focus()
  }
  return (
    <div
      role="tablist"
      aria-label={rotulo}
      className={`inline-grid auto-cols-fr grid-flow-col rounded-xl p-1 ${escuro ? 'bg-white/10' : 'bg-slate-100'} ${className}`}
    >
      {itens.map(([k, t, n], i) => {
        const ativo = valor === k
        return (
          <button
            key={k}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="tab"
            aria-selected={ativo}
            tabIndex={ativo ? 0 : -1}
            onClick={() => onChange(k)}
            onKeyDown={(e) => teclado(e, i)}
            className={`inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700 ${
              ativo
                ? escuro ? 'bg-white text-marca-900 shadow' : 'bg-white text-slate-900 shadow'
                : escuro ? 'text-teal-50 hover:text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t}
            {n != null && (
              <span className={`rounded-full px-1.5 text-xs ${ativo ? 'bg-marca-50 text-marca-800' : 'bg-slate-200 text-slate-700'}`}>{n}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
