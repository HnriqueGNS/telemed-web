import { Icon } from './Icon'

/** Indicador de etapas numeradas, assinatura do padrão Equilibrada. */
export function Etapas({ itens, atual, rotulo = 'Etapas' }: { itens: string[]; atual: number; rotulo?: string }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm" aria-label={rotulo}>
      {itens.map((t, i) => {
        const feito = i < atual
        const ativo = i === atual
        return (
          <li key={t} className="flex items-center gap-2" aria-current={ativo ? 'step' : undefined}>
            <span
              className={`grid h-7 w-7 place-items-center rounded-full text-xs font-bold ${
                feito ? 'bg-emerald-600 text-white' : ativo ? 'bg-marca-700 text-white' : 'bg-slate-200 text-slate-600'
              }`}
            >
              {feito ? <Icon name="check-lg" /> : i + 1}
            </span>
            <span className={ativo ? 'font-semibold text-slate-900' : 'text-slate-600'}>
              {t}
              <span className="sr-only">{feito ? ' (concluída)' : ativo ? ' (atual)' : ''}</span>
            </span>
            {i < itens.length - 1 && <span className="mx-1 hidden h-px w-6 bg-slate-300 sm:block" aria-hidden="true" />}
          </li>
        )
      })}
    </ol>
  )
}
