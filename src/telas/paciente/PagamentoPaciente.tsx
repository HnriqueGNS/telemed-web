import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { MinhaConsulta } from '../../api/agenda'
import { SITUACAO_PAGAMENTO, chaveMeuPagamento, pagamentosApi, reais } from '../../api/pagamentos'
import { Aviso, Badge, Btn, Icon } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { sairPara } from '../../lib/navegacao'

/** Valor da consulta e o botão Pagar, que leva à página do Mercado Pago (spec pagamentos). */
export function PagamentoPaciente({ c }: { c: MinhaConsulta }) {
  const [erro, setErro] = useState('')
  const q = useQuery({ queryKey: chaveMeuPagamento(c.id), queryFn: ({ signal }) => pagamentosApi.meu(c.id, signal), enabled: !!c.payment })
  const pagar = useMutation({
    mutationFn: () => pagamentosApi.checkout(c.id),
    onSuccess: ({ checkoutUrl }) => sairPara(checkoutUrl),
    onError: (e) => setErro(mensagemErro(e)),
  })
  if (!c.payment) return null
  const p = q.data
  const status = p?.status ?? c.payment.status
  const s = SITUACAO_PAGAMENTO[status]

  return (
    <section aria-label="Pagamento" className="mt-4 rounded-xl p-3 ring-1 ring-slate-200">
      <Aviso>{erro}</Aviso>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-600">Valor</span>
        <span className="font-semibold text-slate-900">{reais(p?.amountCents ?? c.payment.amountCents)}</span>
        <span className="ml-auto">
          <Badge tom={s.tom}>{s.rotulo}</Badge>
        </span>
      </div>
      {status === 'pending' && p?.canPayOnline && (
        <div className="mt-3">
          <Btn tamanho="sm" carregando={pagar.isPending} onClick={() => pagar.mutate()}>
            <Icon name="credit-card" /> Pagar agora
          </Btn>
          <p className="mt-2 text-xs text-slate-600">
            Você paga por Pix, cartão ou boleto na página do Mercado Pago e volta para cá.
            {p.testGateway && ' Ambiente de teste: nenhum valor é cobrado.'}
          </p>
        </div>
      )}
      {status === 'pending' && p && !p.canPayOnline && <p className="mt-2 text-sm text-slate-600">Pague na recepção da clínica.</p>}
      {status === 'refund_pending' && <p className="mt-2 text-sm text-slate-600">A consulta foi cancelada e o valor será devolvido.</p>}
      {status === 'refunded' && <p className="mt-2 text-sm text-slate-600">O valor foi devolvido pela mesma forma de pagamento.</p>}
    </section>
  )
}
