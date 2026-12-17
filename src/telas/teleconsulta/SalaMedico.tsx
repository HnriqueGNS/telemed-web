import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CHAVE_CONSULTAS } from '../../api/agenda'
import { teleApi, type Sala } from '../../api/teleconsulta'
import { Aviso, Badge, Btn, Cartao, Icon, Modal, Vazio } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { diaNaClinica, horaNaClinica, rotuloDia } from '../../lib/horario'
import { CarregandoBloco, FalhaBloco } from '../cadastros/Blocos'
import { Chamada, type FimDaChamada } from './Chamada'
import type { Escolha } from './dispositivos'
import { Previa } from './Previa'
import { EditorEvolucao } from '../prontuario/EditorEvolucao'

const LINK = 'font-semibold text-marca-700 underline underline-offset-2 hover:text-marca-900'

/** Sala do médico: vê o paciente na espera, inicia a chamada e encerra registrando realizada ou faltou. */
export function SalaMedico({ id }: { id: string }) {
  const client = useQueryClient()
  const [escolha, setEscolha] = useState<Escolha>({})
  const [token, setToken] = useState<string | null>(null)
  const [fim, setFim] = useState<FimDaChamada | null>(null)
  const [encerrar, setEncerrar] = useState(false)
  const [erro, setErro] = useState('')
  const sala = useQuery({
    queryKey: ['sala-medico', id],
    queryFn: ({ signal }) => teleApi.sala(id, signal),
    refetchInterval: (q) => (token || q.state.data?.state === 'ended' ? false : 5_000),
    retry: false,
  })
  const iniciar = useMutation({
    mutationFn: () => teleApi.iniciar(id),
    onSuccess: (s) => {
      setErro('')
      setFim(null)
      setToken(s.token)
      client.setQueryData(['sala-medico', id], s)
    },
    onError: (e) => setErro(mensagemErro(e)),
  })
  const s = sala.data

  if (sala.isPending) return <CarregandoBloco />
  if (sala.isError) return <FalhaBloco erro={sala.error} onTentar={() => void sala.refetch()} />
  if (!s) return null

  const encerrada = (atual: Sala) => {
    setEncerrar(false)
    setToken(null)
    client.setQueryData(['sala-medico', id], atual)
    void client.invalidateQueries({ queryKey: CHAVE_CONSULTAS })
  }

  if (s.state === 'ended') {
    return (
      <Cartao>
        <Vazio
          icone="check2-circle"
          titulo="Teleconsulta encerrada"
          texto={
            s.status === 'no_show'
              ? 'Falta do paciente registrada.'
              : s.status === 'completed'
                ? 'Consulta registrada como realizada.'
                : 'Esta consulta não está mais ativa.'
          }
          acao={
            <Link to="/agenda" className={LINK}>
              Voltar à agenda
            </Link>
          }
        />
      </Cartao>
    )
  }

  const botaoEncerrar = (
    <button
      type="button"
      onClick={() => setEncerrar(true)}
      className="inline-flex h-12 items-center gap-2 rounded-full bg-rose-600 px-5 font-semibold text-white hover:bg-rose-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-rose-300"
    >
      <Icon name="telephone-x" /> Encerrar
    </button>
  )

  return (
    <>
      {token && !fim ? (
        <div className="mx-auto max-w-4xl space-y-6">
          <Chamada token={token} escolha={escolha} nomeDoOutro={s.patientName} onFim={setFim} acoes={botaoEncerrar} />
          <Cartao
            titulo="Evolução da consulta"
            acao={
              <Link to={`/prontuario/${encodeURIComponent(s.patientId)}`} target="_blank" rel="noopener" className={`${LINK} text-sm`}>
                Abrir prontuário <Icon name="box-arrow-up-right" />
              </Link>
            }
          >
            <EditorEvolucao consultaId={id} />
          </Cartao>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Cartao titulo="Sua câmera e seu microfone">
            <Previa ativo={!token} escolha={escolha} onEscolha={setEscolha} />
          </Cartao>
          <Cartao titulo={s.patientName}>
            <Aviso>{erro}</Aviso>
            {fim && <Aviso tom="alerta">{fim === 'falha' ? 'A conexão com a chamada caiu.' : 'Você saiu da chamada sem encerrar a consulta.'}</Aviso>}
            <p className="mb-3 text-sm text-slate-600">
              Teleconsulta das {horaNaClinica(s.startsAt)} · {rotuloDia(diaNaClinica(s.startsAt), { day: 'numeric', month: 'long' })}
            </p>
            {s.state === 'not_open' && (
              <p className="text-sm text-slate-700">
                <Icon name="clock" /> A sala abre às {horaNaClinica(s.opensAt)}, 15 minutos antes do horário.
              </p>
            )}
            {(s.state === 'waiting' || s.state === 'in_call') && (
              <div className="mb-4" role="status">
                {s.patientWaiting ? (
                  <Badge tom="ok" icone="person-check">
                    Paciente na sala de espera
                  </Badge>
                ) : (
                  <Badge tom="neutro" icone="hourglass-split">
                    {s.state === 'in_call' ? 'Chamada em andamento' : 'O paciente ainda não entrou'}
                  </Badge>
                )}
              </div>
            )}
            {s.state === 'closed' && <p className="mb-4 text-sm text-slate-700">A sala fechou. Registre como a consulta terminou.</p>}
            <div className="flex flex-wrap gap-2">
              {(s.state === 'waiting' || s.state === 'in_call') && (
                <Btn carregando={iniciar.isPending} onClick={() => iniciar.mutate()}>
                  <Icon name="camera-video" /> {s.state === 'in_call' ? 'Voltar à chamada' : 'Iniciar consulta'}
                </Btn>
              )}
              {s.state !== 'not_open' && (
                <Btn variante="s" onClick={() => setEncerrar(true)}>
                  Encerrar…
                </Btn>
              )}
            </div>
            <p className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-600">
              <Icon name="shield-lock" /> A consulta não é gravada. O paciente só entra depois que você inicia.
            </p>
          </Cartao>
        </div>
      )}
      {encerrar && (
        <Encerrar id={id} sala={s} iniciada={!!token || s.state === 'in_call'} onClose={() => setEncerrar(false)} onEncerrada={encerrada} />
      )}
    </>
  )
}

function Encerrar({
  id,
  sala,
  iniciada,
  onClose,
  onEncerrada,
}: {
  id: string
  sala: Sala
  iniciada: boolean
  onClose: () => void
  onEncerrada: (s: Sala) => void
}) {
  const [erro, setErro] = useState('')
  const [agora] = useState(() => Date.now())
  const encerrar = useMutation({
    mutationFn: (status: 'completed' | 'no_show') => teleApi.encerrar(id, status),
    onSuccess: onEncerrada,
    onError: (e) => setErro(mensagemErro(e)),
  })
  const podeFalta = new Date(sala.startsAt).getTime() <= agora
  return (
    <Modal
      open
      onClose={onClose}
      title="Encerrar a teleconsulta"
      sub={`${sala.patientName} · ${horaNaClinica(sala.startsAt)}`}
      footer={
        <>
          <Btn variante="s" onClick={onClose}>
            Voltar
          </Btn>
          <Btn variante="s" disabled={!podeFalta || encerrar.isPending} onClick={() => encerrar.mutate('no_show')}>
            <Icon name="person-x" /> Paciente faltou
          </Btn>
          <Btn disabled={!iniciada} carregando={encerrar.isPending} onClick={() => encerrar.mutate('completed')}>
            <Icon name="check2-circle" /> Consulta realizada
          </Btn>
        </>
      }
    >
      <Aviso>{erro}</Aviso>
      <p className="text-sm text-slate-700">Encerrar fecha a sala para os dois e registra o desfecho na agenda.</p>
      {!iniciada && <p className="mt-2 text-sm text-slate-600">A chamada não foi iniciada: só dá para registrar a falta.</p>}
      {!podeFalta && <p className="mt-2 text-sm text-slate-600">A falta só pode ser registrada a partir das {horaNaClinica(sala.startsAt)}.</p>}
    </Modal>
  )
}
