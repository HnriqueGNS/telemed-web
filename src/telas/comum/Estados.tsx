import { Btn, Icon } from '../../components/ui'

export function Carregando() {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-600" role="status">
      <span className="flex items-center gap-2">
        <Icon name="arrow-repeat" className="animate-spin" /> Carregando…
      </span>
    </div>
  )
}

export function FalhaAoCarregar({ mensagem, onTentar }: { mensagem?: string; onTentar: () => void }) {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-50 px-6 text-center" role="alert">
      <div>
        <p className="font-semibold text-slate-900">Não foi possível confirmar o seu acesso.</p>
        <p className="mt-1 text-sm text-slate-600">{mensagem ?? 'Verifique a conexão e tente de novo.'}</p>
        <Btn className="mt-4" onClick={onTentar}>
          Tentar de novo
        </Btn>
      </div>
    </div>
  )
}
