import { Aviso, Btn, Icon } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'

/** Carregando dentro de um cartão ou popup (o Carregando de Estados ocupa a tela inteira). */
export function CarregandoBloco() {
  return (
    <p className="flex items-center gap-2 px-5 py-6 text-sm text-slate-600" role="status">
      <Icon name="arrow-repeat" className="animate-spin" /> Carregando…
    </p>
  )
}

export function FalhaBloco({ erro, onTentar }: { erro: unknown; onTentar: () => void }) {
  return (
    <div className="p-5">
      <Aviso>{mensagemErro(erro)}</Aviso>
      <Btn variante="s" tamanho="sm" onClick={onTentar}>
        Tentar de novo
      </Btn>
    </div>
  )
}
