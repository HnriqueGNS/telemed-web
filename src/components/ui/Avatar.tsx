import { iniciais } from '../../lib/nomes'

export function Avatar({ nome, tamanho = 'h-10 w-10 text-sm', tom = 'bg-marca-50 text-marca-800' }: { nome: string; tamanho?: string; tom?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-full font-bold ${tamanho} ${tom}`} aria-hidden="true">
      {iniciais(nome)}
    </span>
  )
}
