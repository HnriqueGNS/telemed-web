import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { ErroApi } from '../../api/cliente'
import {
  DIAS_DOWNLOAD,
  NOME_TIPO,
  PRAZO_DIAS,
  chavePedidosDaClinica,
  privacidadeApi,
  type PedidoAdmin,
  type SituacaoPedido,
} from '../../api/privacidade'
import { CHAVE_ME, useSessao } from '../../auth/sessao'
import { Casco } from '../../components/casco/Casco'
import { Abas, Aviso, Badge, Btn, Cartao, Icon, Modal, Vazio } from '../../components/ui'
import { dataCurta } from '../../lib/datas'

const ABAS = [
  ['open', 'Abertos'],
  ['completed', 'Atendidos'],
  ['refused', 'Recusados'],
] as const

const MOTIVO_MIN = 10
const MOTIVO_MAX = 500
const DIA = 86_400_000

/** Prazo em palavras: "Atrasado há 2 dias", "Vence hoje", "Faltam 5 dias". */
function prazo(p: PedidoAdmin, agora: number): { texto: string; atrasado: boolean } {
  const dias = Math.ceil((new Date(p.dueAt).getTime() - agora) / DIA)
  if (p.overdue || dias < 0) {
    const atraso = Math.max(1, -dias)
    return {
      texto: `Atrasado há ${atraso} ${atraso === 1 ? 'dia' : 'dias'}`,
      atrasado: true,
    }
  }
  if (dias <= 1) return { texto: 'Vence em até 1 dia', atrasado: false }
  return { texto: `Faltam ${dias} dias`, atrasado: false }
}

/** Pedidos do titular da clínica, para o admin responder em até 15 dias (decisão 7 da spec). */
export function TelaPedidosTitular() {
  const client = useQueryClient()
  const { data: me } = useSessao()
  const admin = !!me?.roles.includes('Admin')
  const pedidos = useQuery({
    queryKey: chavePedidosDaClinica(null),
    queryFn: ({ signal }) => privacidadeApi.pedidosDaClinica(null, signal),
    enabled: admin,
  })
  const [aba, setAba] = useState<SituacaoPedido>('open')
  const [selecionado, setSelecionado] = useState<PedidoAdmin | null>(null)
  const [recusando, setRecusando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [entendi, setEntendi] = useState(false)
  const [tentou, setTentou] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [agora] = useState(() => Date.now())

  if (!me) return null
  if (!admin) return <Navigate to="/painel" replace />

  const todos = pedidos.data ?? []
  const contagem = (s: SituacaoPedido) => todos.filter((p) => p.status === s).length
  const lista = todos.filter((p) => p.status === aba)
  const atrasados = todos.filter((p) => p.status === 'open' && prazo(p, agora).atrasado).length

  function abrir(p: PedidoAdmin) {
    setSelecionado(p)
    setRecusando(false)
    setMotivo('')
    setEntendi(false)
    setTentou(false)
    setErro('')
  }

  async function responder(acao: () => Promise<unknown>, sucesso: string) {
    setErro('')
    setCarregando(true)
    try {
      await acao()
      setSelecionado(null)
      setAviso(sucesso)
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return client.setQueryData(CHAVE_ME, null)
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível responder. Tente de novo.')
    } finally {
      setCarregando(false)
      // Mesmo com erro (ex.: outro admin já respondeu), a lista é recarregada.
      await client.invalidateQueries({ queryKey: ['pedidos', 'clinica'] })
    }
  }

  function recusar() {
    setTentou(true)
    const texto = motivo.trim()
    if (texto.length < MOTIVO_MIN || texto.length > MOTIVO_MAX) return
    void responder(() => privacidadeApi.recusar(selecionado!.id, texto), 'Pedido recusado. O paciente foi avisado por e-mail e vê o motivo na conta.')
  }

  function atender() {
    const p = selecionado!
    if (p.type === 'deletion' && !entendi) return setTentou(true)
    void responder(
      () => privacidadeApi.atender(p.id),
      p.type === 'copy'
        ? `Cópia liberada por ${DIAS_DOWNLOAD} dias. O paciente foi avisado por e-mail.`
        : 'Conta excluída. O paciente recebeu a confirmação por e-mail.',
    )
  }

  const motivoInvalido = tentou && (motivo.trim().length < MOTIVO_MIN || motivo.trim().length > MOTIVO_MAX)
  const p = selecionado

  return (
    <Casco titulo="Pedidos do titular" sub={`Cópia e exclusão de dados pedidas pelos pacientes. Prazo de resposta: ${PRAZO_DIAS} dias.`}>
      <Aviso tom="ok">{aviso}</Aviso>
      {atrasados > 0 && (
        <Aviso tom="alerta">
          {atrasados === 1 ? 'Há 1 pedido com o prazo vencido.' : `Há ${atrasados} pedidos com o prazo vencido.`} Responda o quanto antes.
        </Aviso>
      )}
      <Cartao corpo="p-0">
        <div className="border-b border-slate-100 p-3">
          <Abas rotulo="Situação dos pedidos" itens={ABAS.map(([k, t]) => [k, t, contagem(k)] as const)} valor={aba} onChange={setAba} />
        </div>
        {pedidos.isPending && (
          <p className="flex items-center gap-2 px-5 py-6 text-sm text-slate-600" role="status">
            <Icon name="arrow-repeat" className="animate-spin" /> Carregando…
          </p>
        )}
        {pedidos.isError && (
          <div className="p-5">
            <Aviso>{pedidos.error.message}</Aviso>
            <Btn variante="s" tamanho="sm" onClick={() => pedidos.refetch()}>
              Tentar de novo
            </Btn>
          </div>
        )}
        {pedidos.isSuccess && lista.length === 0 && (
          <Vazio
            icone="inbox"
            titulo={aba === 'open' ? 'Nenhum pedido em aberto' : aba === 'completed' ? 'Nenhum pedido atendido' : 'Nenhum pedido recusado'}
            texto={aba === 'open' ? 'Quando um paciente pedir cópia ou exclusão dos dados, o pedido aparece aqui.' : undefined}
          />
        )}
        {lista.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {lista.map((item) => {
              const pz = prazo(item, agora)
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${item.type === 'deletion' ? 'bg-rose-50 text-rose-700' : 'bg-marca-50 text-marca-700'}`}
                    aria-hidden="true"
                  >
                    <Icon name={item.type === 'deletion' ? 'person-x' : 'download'} />
                  </span>
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="font-medium text-slate-900">{item.patientName}</p>
                    <p className="text-sm text-slate-600">
                      {NOME_TIPO[item.type]} · pedido em {dataCurta(item.requestedAt)}
                      {item.resolvedAt && ` · respondido em ${dataCurta(item.resolvedAt)}`}
                    </p>
                  </div>
                  {item.status === 'open' ? (
                    // No celular, prazo e botão descem para a linha de baixo e o nome fica com a largura toda.
                    <div className="flex w-full items-center justify-end gap-2 pl-[3.25rem] sm:w-auto sm:pl-0">
                      <Badge tom={pz.atrasado ? 'perigo' : 'alerta'} icone={pz.atrasado ? 'exclamation-triangle' : 'hourglass-split'}>
                        {pz.texto}
                      </Badge>
                      <Btn tamanho="sm" aria-label={`Responder ao pedido de ${item.patientName}`} onClick={() => abrir(item)}>
                        Responder
                      </Btn>
                    </div>
                  ) : (
                    <Badge tom={item.status === 'completed' ? 'ok' : 'neutro'}>{item.status === 'completed' ? 'Atendido' : 'Recusado'}</Badge>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Cartao>

      <Modal
        open={!!p}
        onClose={() => setSelecionado(null)}
        title={p ? (recusando ? 'Recusar pedido' : NOME_TIPO[p.type]) : ''}
        sub={p ? `${p.patientName} · pedido em ${dataCurta(p.requestedAt)} · prazo até ${dataCurta(p.dueAt)}` : undefined}
        footer={
          p &&
          (recusando ? (
            <>
              <Btn
                variante="s"
                onClick={() => {
                  setTentou(false)
                  setRecusando(false)
                }}
              >
                Voltar
              </Btn>
              <Btn variante="perigo" carregando={carregando} onClick={recusar}>
                Recusar pedido
              </Btn>
            </>
          ) : (
            <>
              <Btn
                variante="s"
                onClick={() => {
                  setTentou(false)
                  setErro('')
                  setRecusando(true)
                }}
              >
                Recusar…
              </Btn>
              {p.type === 'copy' ? (
                <Btn carregando={carregando} onClick={atender}>
                  <Icon name="check-lg" /> Liberar a cópia
                </Btn>
              ) : (
                <Btn variante="perigo" carregando={carregando} onClick={atender}>
                  <Icon name="trash" /> Excluir a conta
                </Btn>
              )}
            </>
          ))
        }
      >
        {p && (
          <>
            <Aviso>{erro}</Aviso>
            {p.patientEmail && <p className="mb-3 text-sm text-slate-600">Conta: {p.patientEmail}</p>}
            {recusando ? (
              <div>
                <label htmlFor="motivo-recusa" className="mb-1.5 block text-sm font-medium text-slate-800">
                  Motivo da recusa
                </label>
                <textarea
                  id="motivo-recusa"
                  rows={4}
                  maxLength={MOTIVO_MAX}
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  aria-invalid={motivoInvalido || undefined}
                  aria-describedby="motivo-ajuda"
                  className={`w-full rounded-lg border bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-marca-700 focus:ring-4 focus:ring-marca-700/15 ${motivoInvalido ? 'border-rose-500' : 'border-slate-300'}`}
                />
                <p id="motivo-ajuda" className={`mt-1 text-xs ${motivoInvalido ? 'text-rose-700' : 'text-slate-600'}`}>
                  {motivoInvalido
                    ? `Explique o motivo em ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres.`
                    : `O paciente vê este texto na conta. ${motivo.trim().length}/${MOTIVO_MAX}`}
                </p>
                <p className="mt-3 text-sm text-slate-600">Não escreva dados de saúde: o motivo deve explicar a decisão, não o atendimento.</p>
              </div>
            ) : p.type === 'copy' ? (
              <p className="text-sm text-slate-700">
                O paciente poderá baixar, na própria conta e por {DIAS_DOWNLOAD} dias, um arquivo com os dados da conta e do cadastro, os aceites e os
                registros de acesso. O arquivo é gerado na hora do download e não passa pelo e-mail.
              </p>
            ) : (
              <>
                <Aviso tom="alerta">A exclusão não pode ser desfeita.</Aviso>
                <ul className="mb-4 space-y-2 text-sm text-slate-700">
                  {[
                    'Saem o e-mail, a senha, a verificação em duas etapas e o telefone. A pessoa perde o acesso na hora.',
                    'Ficam o nome, o CPF e a data de nascimento da ficha, que identificam o prontuário, além dos aceites e da auditoria.',
                    'O paciente recebe a confirmação no e-mail de antes da exclusão.',
                  ].map((t) => (
                    <li key={t} className="flex gap-2">
                      <Icon name="info-circle" className="mt-0.5 text-marca-700" />
                      {t}
                    </li>
                  ))}
                </ul>
                <label className="flex cursor-pointer items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={entendi}
                    onChange={(e) => setEntendi(e.target.checked)}
                    aria-invalid={tentou && !entendi ? true : undefined}
                    className="mt-0.5 h-5 w-5 accent-marca-700"
                  />
                  <span>Entendi que a conta será excluída e que isso não pode ser desfeito.</span>
                </label>
                {tentou && !entendi && <p className="mt-1 text-sm text-rose-700">Marque a confirmação para excluir.</p>}
              </>
            )}
          </>
        )}
      </Modal>
    </Casco>
  )
}
