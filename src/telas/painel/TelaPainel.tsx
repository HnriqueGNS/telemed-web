import { useQuery } from '@tanstack/react-query'
import { Fragment, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CHAVE_RESUMO, agendaApi, ativa, chaveConsultas, resumoApi, type Consulta } from '../../api/agenda'
import { CHAVE_MEDICOS, medicosApi } from '../../api/medicos'
import { useSessao } from '../../auth/sessao'
import { Casco } from '../../components/casco/Casco'
import { Aviso, Badge, Cartao, Icon, Vazio } from '../../components/ui'
import { diaPorExtenso, saudacao } from '../../lib/datas'
import { hojeNaClinica, horaNaClinica, minutosNaClinica, rotuloDia, somarDias } from '../../lib/horario'
import { primeiroNome } from '../../lib/nomes'
import { ehPaciente } from '../../lib/papeis'
import { LinhaConsulta } from '../agenda/TelaAgenda'
import { CarregandoBloco, FalhaBloco } from '../cadastros/Blocos'
import { TelaInicioPaciente } from '../paciente/TelaInicioPaciente'
import { AcessoTeleconsulta } from '../teleconsulta/Acesso'
import { salaAberta } from '../teleconsulta/regras'
import { useAgora } from '../teleconsulta/dispositivos'

/** O paciente vê o Início dele; a equipe, o Painel. */
export function TelaPainel() {
  const { data: me } = useSessao()
  if (me && ehPaciente(me)) return <TelaInicioPaciente />
  return <PainelEquipe />
}

type Pendencia = { chave: string; icone: string; tom: 'alerta' | 'perigo'; texto: string; acao: string; ir: () => void }

const LINK = 'font-semibold text-marca-700 underline-offset-2 hover:underline'

/** Painel da equipe (spec agenda e telas-do-paciente): o dia e as pendências. O médico vê só o que é dele. */
function PainelEquipe() {
  const { data: me } = useSessao()
  const navigate = useNavigate()
  // Volta da assinatura de um documento que não pôde ser concluída (sessão expirada ou link já usado).
  const [busca] = useSearchParams()
  const assinaturaFalhou = busca.get('assinatura') === 'falhou'
  const admin = !!me?.roles.includes('Admin')
  const medico = !!me?.roles.includes('Doctor') && !me.roles.some((r) => r === 'Reception' || r === 'Admin')
  const [agora] = useState(() => new Date())
  const hoje = hojeNaClinica(agora)
  const consultas = useQuery({ queryKey: chaveConsultas(hoje, hoje), queryFn: ({ signal }) => agendaApi.consultas(hoje, hoje, signal) })
  const resumo = useQuery({ queryKey: CHAVE_RESUMO, queryFn: ({ signal }) => resumoApi.buscar(signal) })
  const medicos = useQuery({ queryKey: CHAVE_MEDICOS, queryFn: ({ signal }) => medicosApi.listar(signal), enabled: admin })

  const doDia = [...(consultas.data ?? [])].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const ativas = doDia.filter((c) => c.status !== 'cancelled')
  const proxima = doDia.find((c) => ativa(c) && new Date(c.startsAt) > agora)
  const emMin = proxima ? Math.round((new Date(proxima.startsAt).getTime() - agora.getTime()) / 60000) : null
  const agoraMin = minutosNaClinica(agora)

  const r = resumo.data
  const pendencias: Pendencia[] = [
    ...(r?.awaitingTomorrow
      ? [
          {
            chave: 'amanha',
            icone: 'hourglass-split',
            tom: 'alerta' as const,
            texto: `${r.awaitingTomorrow} consulta(s) de amanhã aguardam a confirmação do paciente`,
            acao: 'Ver na agenda',
            ir: () => navigate('/agenda', { state: { dia: somarDias(hoje, 1) } }),
          },
        ]
      : []),
    ...(r?.missingOutcome
      ? [
          {
            chave: 'desfecho',
            icone: 'clipboard-check',
            tom: 'alerta' as const,
            texto: `${r.missingOutcome} consulta(s) já passaram e estão sem o registro de realizada ou faltou`,
            acao: 'Ver na agenda',
            ir: () => navigate('/agenda'),
          },
        ]
      : []),
    ...(r?.revokedWithUpcoming ?? []).map((p) => ({
      chave: `rev-${p.patientId}`,
      icone: 'x-circle',
      tom: 'perigo' as const,
      texto: `${p.fullName} revogou o consentimento e tem ${p.upcoming === 1 ? 'uma consulta marcada' : `${p.upcoming} consultas marcadas`}`,
      acao: 'Ver ficha',
      ir: () => navigate('/cadastros', { state: { ficha: p.patientId } }),
    })),
    ...(medicos.data ?? [])
      .filter((m) => m.access === 'twofa_pending')
      .map((m) => ({
        chave: `2fa-${m.id}`,
        icone: 'shield-lock',
        tom: 'perigo' as const,
        texto: `${m.fullName} ainda não ativou a verificação em duas etapas`,
        acao: 'Ver médicos',
        ir: () => navigate('/cadastros/medicos'),
      })),
  ]

  return (
    <Casco titulo={`${saudacao(agora)}, ${primeiroNome(me?.fullName ?? '')}`} sub={diaPorExtenso(agora)}>
      {assinaturaFalhou && (
        <Aviso tom="alerta">A assinatura do documento não foi concluída. Abra a consulta no prontuário e use “Assinar” para tentar de novo.</Aviso>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          icone="calendar"
          rotulo="Consultas hoje"
          valor={consultas.isSuccess ? ativas.length : '…'}
          detalhe={
            consultas.isSuccess
              ? `${ativas.filter((c) => c.type === 'telehealth').length} tele · ${ativas.filter((c) => c.type === 'in_person').length} presenciais`
              : ''
          }
        />
        <Kpi
          icone="clock"
          rotulo="Próxima consulta"
          valor={proxima ? (emMin! < 60 ? `em ${emMin} min` : horaNaClinica(proxima.startsAt)) : '—'}
          detalhe={proxima ? `${horaNaClinica(proxima.startsAt)} · ${primeiroNome(proxima.patientName)}` : 'Sem mais consultas hoje'}
          tom="ok"
        />
        <Kpi
          icone="hourglass-split"
          rotulo="A confirmar (amanhã)"
          valor={r ? r.awaitingTomorrow : '…'}
          detalhe="Lembrete por e-mail 24 h antes"
          tom="alerta"
        />
        <Kpi
          icone="check2-circle"
          rotulo="Realizadas hoje"
          valor={consultas.isSuccess ? doDia.filter((c) => c.status === 'completed').length : '…'}
          detalhe={consultas.isSuccess ? `${doDia.filter((c) => c.status === 'cancelled').length} cancelada(s)` : ''}
          tom="neutro"
        />
      </div>

      {me && <SalasAbertas consultas={doDia} userId={me.id} />}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Cartao
          titulo={`${medico ? 'Sua agenda' : 'Agenda'} de hoje · ${rotuloDia(hoje, { day: 'numeric', month: 'long' })}`}
          corpo="p-3 sm:p-4"
          acao={
            <Link to="/agenda" className={`${LINK} text-sm`}>
              Abrir agenda
            </Link>
          }
        >
          {consultas.isPending && <CarregandoBloco />}
          {consultas.isError && <FalhaBloco erro={consultas.error} onTentar={() => void consultas.refetch()} />}
          {consultas.isSuccess &&
            (doDia.length === 0 ? (
              <Vazio icone="calendar" titulo="Nenhuma consulta hoje" texto="Aproveite para revisar as pendências." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {doDia.map((c, i) => {
                  const ini = minutosNaClinica(c.startsAt)
                  const linhaAgora = i > 0 && minutosNaClinica(doDia[i - 1].startsAt) < agoraMin && ini >= agoraMin
                  return (
                    <Fragment key={c.id}>
                      {linhaAgora && (
                        <li aria-label="Agora" className="flex items-center gap-2 py-1 text-xs font-semibold text-rose-700">
                          <span className="h-px flex-1 bg-rose-400" />
                          agora
                        </li>
                      )}
                      <LinhaConsulta c={c} mostrarMedico={!medico} onAbrir={() => navigate('/agenda', { state: { aberta: c.id } })} />
                    </Fragment>
                  )
                })}
              </ul>
            ))}
        </Cartao>

        <div className="space-y-6">
          <Cartao titulo="Pendências" acao={r && <Badge tom={pendencias.length ? 'alerta' : 'ok'}>{pendencias.length}</Badge>} corpo="p-2">
            {resumo.isPending && <CarregandoBloco />}
            {resumo.isError && <FalhaBloco erro={resumo.error} onTentar={() => void resumo.refetch()} />}
            {resumo.isSuccess &&
              (pendencias.length === 0 ? (
                <Vazio icone="check2-circle" titulo="Tudo em dia" />
              ) : (
                <ul>
                  {pendencias.map((x) => (
                    <li key={x.chave}>
                      <button
                        type="button"
                        onClick={x.ir}
                        className="flex w-full gap-3 rounded-xl p-3 text-left hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700"
                      >
                        <span
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${x.tom === 'perigo' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}
                        >
                          <Icon name={x.icone} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm text-slate-800">{x.texto}</span>
                          <span className="mt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-marca-700">
                            {x.acao} <Icon name="arrow-right" />
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ))}
          </Cartao>
          <Cartao titulo="Segurança da conta">
            <div className="flex items-center gap-3">
              <span
                className={`grid h-10 w-10 place-items-center rounded-xl text-lg ${me?.twoFactorEnabled ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}
              >
                <Icon name={me?.twoFactorEnabled ? 'shield-check' : 'shield-lock'} />
              </span>
              <div>
                <p className="font-medium text-slate-900">Verificação em duas etapas {me?.twoFactorEnabled ? 'ativa' : 'desativada'}</p>
                <p className="text-sm text-slate-600">{me?.twoFactorEnabled ? 'Sua conta está protegida' : 'Recomendado para proteger os dados'}</p>
              </div>
            </div>
            <Link to="/seguranca" className={`${LINK} mt-4 inline-flex items-center gap-1.5 text-sm`}>
              Gerenciar segurança <Icon name="arrow-right" />
            </Link>
          </Cartao>
        </div>
      </div>
    </Casco>
  )
}

function Kpi({
  icone,
  rotulo,
  valor,
  detalhe,
  tom = 'marca',
}: {
  icone: string
  rotulo: string
  valor: string | number
  detalhe: string
  tom?: 'marca' | 'ok' | 'alerta' | 'neutro'
}) {
  const cor = {
    marca: 'bg-marca-50 text-marca-700',
    ok: 'bg-emerald-50 text-emerald-700',
    alerta: 'bg-amber-50 text-amber-700',
    neutro: 'bg-slate-100 text-slate-600',
  }[tom]
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-center gap-2">
        <span className={`grid h-8 w-8 place-items-center rounded-lg ${cor}`}>
          <Icon name={icone} />
        </span>
        <p className="text-sm text-slate-600">{rotulo}</p>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{valor}</p>
      <p className="mt-0.5 truncate text-xs text-slate-600">{detalhe}</p>
    </div>
  )
}

/** Para o médico: teleconsultas dele com a sala aberta agora (15 min antes até 30 min depois do fim). */
function SalasAbertas({ consultas, userId }: { consultas: Consulta[]; userId: string }) {
  const agora = useAgora()
  const abertas = consultas.filter((c) => c.doctorUserId === userId && salaAberta(c, agora))
  if (abertas.length === 0) return null
  return (
    <ul className="mb-6 space-y-2" aria-label="Teleconsultas com a sala aberta">
      {abertas.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-marca-900 px-4 py-3 text-white shadow-sm">
          <Icon name="camera-video" className="text-xl text-teal-300" />
          <p className="min-w-0 flex-1">
            <span className="font-semibold">Teleconsulta das {horaNaClinica(c.startsAt)}</span>
            <span className="text-teal-100"> · {c.patientName}</span>
          </p>
          <AcessoTeleconsulta c={c} rotulo="Abrir sala" tamanho="sm" claro semTeste />
        </li>
      ))}
    </ul>
  )
}
