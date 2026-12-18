import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { CHAVE_CONSULTAS } from '../../api/agenda'
import {
  FORMAS_MANUAIS,
  FORMA_PAGAMENTO,
  SITUACAO_PAGAMENTO,
  chavePagamento,
  lerReais,
  pagamentosApi,
  reais,
  type FormaManual,
  type Pagamento,
} from '../../api/pagamentos'
import { AreaTexto, Aviso, Badge, Btn, Icon, Input, Modal, Select } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { diaNaClinica, horaNaClinica, rotuloDia } from '../../lib/horario'

type Acao = 'manual' | 'desconto' | 'isentar' | 'devolver'

/** No meio da frase: "quinta-feira, 17 de dezembro · 20:35". */
const quando = (iso: string) => `${rotuloDia(diaNaClinica(iso)).toLowerCase()} · ${horaNaClinica(iso)}`

/**
 * Cobrança da consulta no popup da agenda (spec pagamentos). Recepção e admin registram o pagamento no balcão,
 * dão desconto, isentam e registram a devolução; o médico só vê a situação.
 */
export function PagamentoConsulta({ consulta, editor, avisar }: { consulta: string; editor: boolean; avisar: (texto: string) => void }) {
  const [acao, setAcao] = useState<Acao | null>(null)
  const q = useQuery({ queryKey: chavePagamento(consulta), queryFn: ({ signal }) => pagamentosApi.daConsulta(consulta, signal) })
  const p = q.data
  if (q.isPending) return <p className="mt-4 text-sm text-slate-600">Carregando o pagamento…</p>
  if (q.isError) return <Aviso className="mt-4">{mensagemErro(q.error)}</Aviso>
  if (!p) return null
  const s = SITUACAO_PAGAMENTO[p.status]
  const comDesconto = p.amountCents !== p.originalAmountCents

  return (
    <section aria-label="Pagamento" className="mt-4 rounded-xl p-4 ring-1 ring-slate-200">
      <div className="flex flex-wrap items-center gap-2">
        <Icon name="cash-coin" className="text-slate-600" />
        <h3 className="font-semibold text-slate-900">Pagamento</h3>
        <span className="text-slate-900">{reais(p.amountCents)}</span>
        {comDesconto && <span className="text-sm text-slate-500 line-through">{reais(p.originalAmountCents)}</span>}
        <Badge tom={s.tom}>{s.rotulo}</Badge>
      </div>
      <p className="mt-2 text-sm text-slate-600">
        {p.status === 'paid' && p.method && `${FORMA_PAGAMENTO[p.method]}${p.paidAt ? `, ${quando(p.paidAt)}` : ''}.`}
        {p.status === 'pending' && 'O paciente pode pagar pela conta dele ou na recepção.'}
        {p.status === 'refund_pending' &&
          (p.method === 'online'
            ? 'A consulta foi cancelada e a devolução pelo Mercado Pago não foi concluída. Tente de novo.'
            : 'A consulta foi cancelada. Devolva o valor ao paciente e registre a devolução.')}
        {p.status === 'refunded' && `Valor devolvido${p.refundedAt ? ` em ${quando(p.refundedAt)}` : ''}.`}
        {p.status === 'waived' && 'Consulta sem cobrança.'}
        {p.status === 'cancelled' && 'A consulta foi cancelada antes do pagamento.'}
      </p>
      {p.reason && (
        <p className="mt-1 text-sm text-slate-600">
          Motivo: <span className="[overflow-wrap:anywhere]">{p.reason}</span>
        </p>
      )}
      {p.testGateway && p.method === 'online' && <p className="mt-1 text-xs text-amber-800">Pago no ambiente de teste, sem dinheiro de verdade.</p>}
      {editor && (p.status === 'pending' || p.status === 'refund_pending') && (
        <div className="mt-3 flex flex-wrap gap-2">
          {p.status === 'pending' && (
            <>
              <Btn tamanho="sm" onClick={() => setAcao('manual')}>
                <Icon name="check-lg" /> Registrar pagamento
              </Btn>
              <Btn variante="s" tamanho="sm" onClick={() => setAcao('desconto')}>
                <Icon name="percent" /> Desconto
              </Btn>
              <Btn variante="s" tamanho="sm" onClick={() => setAcao('isentar')}>
                <Icon name="gift" /> Isentar
              </Btn>
            </>
          )}
          {p.status === 'refund_pending' && (
            <Btn tamanho="sm" onClick={() => setAcao('devolver')}>
              <Icon name="arrow-counterclockwise" /> {p.method === 'online' ? 'Tentar devolver de novo' : 'Registrar devolução'}
            </Btn>
          )}
        </div>
      )}
      {acao && (
        <AcaoPagamento
          p={p}
          acao={acao}
          onClose={() => setAcao(null)}
          onFeito={(texto) => {
            setAcao(null)
            avisar(texto)
          }}
        />
      )}
    </section>
  )
}

const TITULO: Record<Acao, string> = {
  manual: 'Registrar pagamento',
  desconto: 'Dar desconto',
  isentar: 'Isentar consulta',
  devolver: 'Devolver pagamento',
}

function AcaoPagamento({ p, acao, onClose, onFeito }: { p: Pagamento; acao: Acao; onClose: () => void; onFeito: (texto: string) => void }) {
  const client = useQueryClient()
  const [forma, setForma] = useState<FormaManual>('pix')
  const [valor, setValor] = useState('')
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')
  const [erroValor, setErroValor] = useState('')

  const salvar = useMutation({
    mutationFn: (centavos: number | null) => {
      if (acao === 'manual') return pagamentosApi.manual(p.id, forma)
      if (acao === 'desconto') return pagamentosApi.desconto(p.id, centavos!, motivo.trim())
      if (acao === 'isentar') return pagamentosApi.isentar(p.id, motivo.trim())
      return pagamentosApi.devolver(p.id)
    },
    onSuccess: (atual) => {
      client.setQueryData(chavePagamento(p.appointmentId), atual)
      void client.invalidateQueries({ queryKey: CHAVE_CONSULTAS })
      onFeito(
        acao === 'manual'
          ? 'Pagamento registrado.'
          : acao === 'desconto'
            ? `Valor da consulta alterado para ${reais(atual.amountCents)}.`
            : acao === 'isentar'
              ? 'Consulta isenta de pagamento.'
              : 'Devolução registrada.',
      )
    },
    onError: (e) => {
      setErro(mensagemErro(e))
      void client.invalidateQueries({ queryKey: chavePagamento(p.appointmentId) })
    },
  })

  function enviar(ev: FormEvent) {
    ev.preventDefault()
    setErro('')
    setErroValor('')
    let centavos: number | null = null
    if (acao === 'desconto') {
      centavos = lerReais(valor)
      if (centavos === null || Number.isNaN(centavos)) return setErroValor('Informe o novo valor, por exemplo 180,00.')
      if (centavos < 100 || centavos >= p.amountCents)
        return setErroValor(`O novo valor precisa ser de pelo menos R$ 1,00 e menor que ${reais(p.amountCents)}.`)
    }
    if ((acao === 'desconto' || acao === 'isentar') && !motivo.trim()) return setErro('Informe o motivo.')
    salvar.mutate(centavos)
  }

  const formId = `acao-pagamento-${acao}`
  return (
    <Modal
      open
      onClose={onClose}
      title={TITULO[acao]}
      sub={`Consulta de ${reais(p.amountCents)}`}
      footer={
        <>
          <Btn variante="s" onClick={onClose}>
            Voltar
          </Btn>
          <Btn type="submit" form={formId} carregando={salvar.isPending}>
            {acao === 'devolver' ? (p.method === 'online' ? 'Devolver pelo Mercado Pago' : 'Confirmar devolução') : TITULO[acao]}
          </Btn>
        </>
      }
    >
      <form id={formId} onSubmit={enviar} noValidate>
        <Aviso>{erro}</Aviso>
        {acao === 'manual' && (
          <>
            <Select id="pg-forma" label="Forma de pagamento" value={forma} onChange={(e) => setForma(e.target.value as FormaManual)}>
              {FORMAS_MANUAIS.map((f) => (
                <option key={f} value={f}>
                  {FORMA_PAGAMENTO[f]}
                </option>
              ))}
            </Select>
            <p className="text-sm text-slate-600">Use quando o paciente pagou na clínica. O pagamento online se registra sozinho.</p>
          </>
        )}
        {acao === 'desconto' && (
          <Input
            id="pg-valor"
            label="Novo valor (R$)"
            inputMode="decimal"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            erro={erroValor}
            ajuda={`Valor atual: ${reais(p.amountCents)}`}
          />
        )}
        {(acao === 'desconto' || acao === 'isentar') && (
          <AreaTexto
            id="pg-motivo"
            label="Motivo"
            maxLength={300}
            rows={3}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            ajuda="Fica registrado para a equipe. O paciente e o médico não veem o motivo. Não escreva dados de saúde."
          />
        )}
        {acao === 'devolver' && (
          <p className="text-sm text-slate-700">
            {p.method === 'online'
              ? `O Mercado Pago devolve ${reais(p.amountCents)} ao paciente pela mesma forma de pagamento.`
              : `Confirme que ${reais(p.amountCents)} já foi devolvido ao paciente (${p.method ? FORMA_PAGAMENTO[p.method].toLowerCase() : 'forma registrada'}).`}
          </p>
        )}
      </form>
    </Modal>
  )
}
