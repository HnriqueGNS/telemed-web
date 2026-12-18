import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CHAVE_MINHAS } from '../../api/agenda'
import { STATUS, TIPO, MOTIVO } from '../../api/agenda'
import { Casco } from '../../components/casco/Casco'
import { Abas, Aviso, Badge, Btn, Cartao, Icon, Vazio } from '../../components/ui'
import { horaNaClinica } from '../../lib/horario'
import { CarregandoBloco, FalhaBloco } from '../cadastros/Blocos'
import { separar, usePopupsConsulta } from './Consultas'
import { AvisoTermos, LinhaConsultaPaciente } from './comum'
import { diaCurto, useMinhasConsultas, useTermosEmDia } from './dados'

type Aba = 'proximas' | 'anteriores'

/** Minhas consultas do paciente (spec telas-do-paciente): próximas e anteriores, com detalhes em popup. */
export function TelaMinhasConsultas() {
  const consultas = useMinhasConsultas()
  const { emDia } = useTermosEmDia()
  const [aba, setAba] = useState<Aba>('proximas')
  const [aviso, setAviso] = useState('')
  const [agora] = useState(() => Date.now())
  const minhas = consultas.data ?? []
  const { proximas, anteriores } = separar(minhas, agora)
  const { abrir, agendar, popups } = usePopupsConsulta(minhas, setAviso)
  const volta = useVoltaDoPagamento(abrir)

  return (
    <Casco
      titulo="Minhas consultas"
      sub="As consultas marcadas por você ou pela clínica"
      acao={
        <Btn variante="claro" onClick={agendar} disabled={!emDia}>
          <Icon name="plus-lg" /> Agendar consulta
        </Btn>
      }
    >
      <AvisoTermos />
      <Aviso tom="ok">{aviso}</Aviso>
      {volta && (
        <Aviso tom={volta.tom} className="mb-6">
          {volta.texto}
        </Aviso>
      )}
      <div className="mb-5">
        <Abas<Aba>
          rotulo="Minhas consultas"
          valor={aba}
          onChange={setAba}
          itens={[
            ['proximas', `Próximas (${proximas.length})`],
            ['anteriores', `Anteriores (${anteriores.length})`],
          ]}
        />
      </div>
      {consultas.isPending && <CarregandoBloco />}
      {consultas.isError && <FalhaBloco erro={consultas.error} onTentar={() => void consultas.refetch()} />}
      {consultas.isSuccess && aba === 'proximas' && (
        <Cartao corpo="p-2">
          {proximas.length ? (
            <ul className="divide-y divide-slate-100">
              {proximas.map((c) => (
                <LinhaConsultaPaciente key={c.id} c={c} onAbrir={() => abrir(c.id)} />
              ))}
            </ul>
          ) : (
            <Vazio icone="calendar" titulo="Nenhuma consulta marcada" texto="As consultas agendadas por você ou pela clínica aparecem aqui." />
          )}
        </Cartao>
      )}
      {consultas.isSuccess && aba === 'anteriores' && (
        <Cartao corpo="p-2">
          {anteriores.length ? (
            <ul className="divide-y divide-slate-100">
              {anteriores.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => abrir(c.id)}
                    className="flex w-full items-center gap-4 rounded-xl p-3 text-left hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700"
                  >
                    <span className="w-24 shrink-0 text-sm font-semibold capitalize text-slate-900">
                      {diaCurto(c)}
                      <span className="block font-normal tabular-nums text-slate-600">{horaNaClinica(c.startsAt)}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-900">{c.doctorName}</span>
                      <span className="text-sm text-slate-600">
                        {TIPO[c.type].rotulo} · {MOTIVO[c.reason]}
                      </span>
                    </span>
                    {/* Ativa no passado: a clínica ainda não registrou o desfecho. */}
                    <Badge tom={STATUS[c.status].tom}>
                      {c.status === 'confirmed' || c.status === 'awaiting_confirmation' ? 'Aguardando registro' : STATUS[c.status].rotulo}
                    </Badge>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Vazio icone="clock-history" titulo="Nenhuma consulta anterior" />
          )}
        </Cartao>
      )}
      {popups}
    </Casco>
  )
}

const VOLTA = {
  ok: { tom: 'ok', texto: 'Pagamento recebido. Obrigado! A confirmação pode levar alguns instantes para aparecer.' },
  pendente: { tom: 'info', texto: 'Pagamento em processamento. Assim que o Mercado Pago confirmar, a consulta aparece como paga.' },
  falhou: { tom: 'erro', texto: 'O pagamento não foi concluído. Você pode tentar de novo pelos detalhes da consulta.' },
} as const

/** Volta da página do Mercado Pago (?consulta=…&pagamento=ok|pendente|falhou): mostra o aviso e abre a consulta. */
function useVoltaDoPagamento(abrir: (id: string) => void) {
  const [params, setParams] = useSearchParams()
  const client = useQueryClient()
  const pagamento = params.get('pagamento')
  const consulta = params.get('consulta')
  // Lido uma vez: o endereço é limpo logo depois, e o aviso fica.
  const [volta] = useState(() => VOLTA[pagamento as keyof typeof VOLTA] ?? null)
  useEffect(() => {
    if (!pagamento) return
    const v = VOLTA[pagamento as keyof typeof VOLTA]
    if (consulta && v) {
      void client.invalidateQueries({ queryKey: CHAVE_MINHAS })
      void client.invalidateQueries({ queryKey: ['meu-pagamento', consulta] })
      abrir(consulta)
    }
    setParams({}, { replace: true })
  }, [pagamento, consulta, abrir, client, setParams])
  return volta
}
