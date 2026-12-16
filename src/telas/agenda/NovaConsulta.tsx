import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { ErroApi } from '../../api/cliente'
import {
  CHAVE_CONSULTAS,
  MOTIVO,
  TIPO,
  agendaApi,
  chaveGrade,
  chaveHorarios,
  type Consulta,
  type MotivoConsulta,
  type TipoConsulta,
} from '../../api/agenda'
import { CHAVE_MEDICOS, medicosApi } from '../../api/medicos'
import { pacientesApi, type PacienteResumo } from '../../api/pacientes'
import { Abas, Avatar, Aviso, Btn, Etapas, Icon, Input, Modal, Select, Vazio } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { diaNaClinica, hojeNaClinica, horaNaClinica, rotuloDia, somarDias } from '../../lib/horario'

/** dia: abre no dia escolhido na agenda. remarcar: só troca o horário (paciente, médico e tipo ficam). */
export type Preenchimento = { dia?: string; remarcar?: Consulta }

type Paciente = Pick<PacienteResumo, 'id' | 'fullName' | 'cpfMasked'>

export function NovaConsulta({
  inicial,
  onClose,
  onSalva,
}: {
  inicial: Preenchimento
  onClose: () => void
  onSalva: (c: Consulta, remarcada: boolean) => void
}) {
  const client = useQueryClient()
  const r = inicial.remarcar
  const etapas = r ? ['Novo horário', 'Confirmar'] : ['Paciente', 'Médico e horário', 'Confirmar']
  const [passo, setPasso] = useState(0)
  const [paciente, setPaciente] = useState<Paciente | null>(r ? { id: r.patientId, fullName: r.patientName, cpfMasked: '' } : null)
  const [medico, setMedico] = useState(r?.doctorId ?? '')
  const [tipo, setTipo] = useState<TipoConsulta>(r?.type ?? 'telehealth')
  const [horario, setHorario] = useState<string | null>(null)
  const [motivo, setMotivo] = useState<MotivoConsulta>(r?.reason ?? 'first_visit')
  const [erro, setErro] = useState('')
  const etapaHorario = r ? 0 : 1

  const salvar = useMutation({
    mutationFn: () =>
      r
        ? agendaApi.remarcar(r.id, horario!)
        : agendaApi.marcar({ patientId: paciente!.id, doctorId: medico, startsAt: horario!, type: tipo, reason: motivo }),
    onSuccess: (c) => {
      void client.invalidateQueries({ queryKey: CHAVE_CONSULTAS })
      void client.invalidateQueries({ queryKey: ['horarios'] })
      onSalva(c, !!r)
    },
    onError: (e) => {
      setErro(mensagemErro(e))
      // Horário tomado no meio do caminho: volta para escolher outro, com a lista atualizada.
      if (e instanceof ErroApi && e.status === 409 && e.sinais.field === 'startsAt') {
        setHorario(null)
        setPasso(etapaHorario)
        void client.invalidateQueries({ queryKey: ['horarios'] })
      }
    },
  })

  function avancar() {
    setErro('')
    if (!r && passo === 0 && !paciente) return setErro('Escolha um paciente.')
    if (passo === etapaHorario && !horario) return setErro('Escolha um horário livre.')
    if (passo < etapas.length - 1) return setPasso(passo + 1)
    salvar.mutate()
  }

  return (
    <Modal
      open
      onClose={onClose}
      largura="680px"
      title={r ? 'Remarcar consulta' : 'Nova consulta'}
      sub={r ? r.patientName : undefined}
      footer={
        <>
          {passo > 0 && (
            <Btn
              variante="s"
              onClick={() => {
                setErro('')
                setPasso(passo - 1)
              }}
            >
              <Icon name="arrow-left" /> Voltar
            </Btn>
          )}
          <Btn onClick={avancar} carregando={salvar.isPending}>
            {passo < etapas.length - 1 ? (
              <>
                Continuar <Icon name="arrow-right" />
              </>
            ) : (
              <>
                <Icon name="check-lg" /> {r ? 'Confirmar remarcação' : 'Marcar consulta'}
              </>
            )}
          </Btn>
        </>
      }
    >
      <div className="mb-5">
        <Etapas itens={etapas} atual={passo} rotulo="Etapas do agendamento" />
      </div>
      <Aviso>{erro}</Aviso>
      {!r && passo === 0 && <EscolherPaciente valor={paciente} onChange={setPaciente} />}
      {passo === etapaHorario && (
        <EscolherHorario
          fixo={!!r}
          medico={medico}
          tipo={tipo}
          horario={horario}
          diaInicial={inicial.dia ?? (r ? diaNaClinica(r.startsAt) : undefined)}
          onMedico={(m) => {
            setMedico(m)
            setHorario(null)
          }}
          onTipo={(t) => {
            setTipo(t)
            setHorario(null)
          }}
          onHorario={setHorario}
        />
      )}
      {passo === etapas.length - 1 && paciente && horario && (
        <Resumo paciente={paciente.fullName} medico={medico} tipo={tipo} horario={horario} antigo={r?.startsAt}>
          {!r && (
            <Select id="nc-motivo" label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoConsulta)}>
              {(Object.keys(MOTIVO) as MotivoConsulta[]).map((m) => (
                <option key={m} value={m}>
                  {MOTIVO[m]}
                </option>
              ))}
            </Select>
          )}
          <Aviso tom="info" className="">
            A consulta fica aguardando a confirmação do paciente na conta dele. Se ele já criou o acesso, recebe um e-mail com a data, a hora e o
            tipo; consultas com mais de 24 h de antecedência também têm lembrete na véspera.
          </Aviso>
        </Resumo>
      )}
    </Modal>
  )
}

function EscolherPaciente({ valor, onChange }: { valor: Paciente | null; onChange: (p: Paciente) => void }) {
  const [busca, setBusca] = useState('')
  const lista = useQuery({
    queryKey: ['pacientes', 'agendar', busca.trim()],
    queryFn: ({ signal }) => pacientesApi.listar(busca, false, signal),
    placeholderData: keepPreviousData,
  })
  // Conta encerrada a pedido do titular não recebe consultas.
  const itens = (lista.data?.items ?? []).filter((p) => p.access !== 'deleted')
  return (
    <div>
      <Input
        id="nc-busca"
        icone="search"
        label="Buscar paciente"
        placeholder="Nome ou CPF completo"
        autoComplete="off"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        ajuda="Por segurança, o CPF só é encontrado quando digitado por inteiro."
      />
      {lista.isError && <Aviso>{mensagemErro(lista.error)}</Aviso>}
      <fieldset>
        <legend className="sr-only">Pacientes</legend>
        <ul className="max-h-72 space-y-1.5 overflow-y-auto p-0.5 pr-1">
          {itens.map((p) => (
            <li key={p.id}>
              <label
                className={`flex cursor-pointer items-center gap-3 rounded-xl p-2.5 ring-1 focus-within:ring-2 focus-within:ring-marca-700 ${valor?.id === p.id ? 'bg-marca-50 ring-marca-700' : 'ring-slate-200 hover:bg-slate-50'}`}
              >
                <input type="radio" name="nc-pac" className="sr-only" checked={valor?.id === p.id} onChange={() => onChange(p)} />
                <Avatar nome={p.fullName} tamanho="h-9 w-9 text-xs" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-slate-900">{p.fullName}</span>
                  <span className="text-sm tabular-nums text-slate-600">CPF {p.cpfMasked}</span>
                </span>
                {valor?.id === p.id && <Icon name="check-circle" className="text-lg text-marca-700" />}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      {lista.isSuccess && !itens.length && (
        <Vazio icone="search" titulo="Nenhum paciente encontrado" texto="Confira a grafia ou digite o CPF completo." />
      )}
    </div>
  )
}

function EscolherHorario({
  fixo,
  medico,
  tipo,
  horario,
  diaInicial,
  onMedico,
  onTipo,
  onHorario,
}: {
  fixo: boolean
  medico: string
  tipo: TipoConsulta
  horario: string | null
  diaInicial?: string
  onMedico: (id: string) => void
  onTipo: (t: TipoConsulta) => void
  onHorario: (iso: string) => void
}) {
  const hoje = hojeNaClinica()
  const [inicio, setInicio] = useState(() => (diaInicial && diaInicial > hoje ? diaInicial : hoje))
  const [dia, setDia] = useState<string | null>(null)
  const fim = somarDias(inicio, 6)
  const medicos = useQuery({ queryKey: CHAVE_MEDICOS, queryFn: ({ signal }) => medicosApi.listar(signal), enabled: !fixo })
  const ativos = (medicos.data ?? []).filter((m) => m.access !== 'deactivated')
  const grade = useQuery({ queryKey: chaveGrade(medico), queryFn: ({ signal }) => agendaApi.grade(medico, signal), enabled: !!medico })
  const oferece = (t: TipoConsulta) => (t === 'telehealth' ? grade.data?.offersTelehealth : grade.data?.offersInPerson) ?? true
  // Médico que só atende um tipo: troca para o que ele oferece.
  useEffect(() => {
    if (!fixo && grade.data && !oferece(tipo)) onTipo(grade.data.offersTelehealth ? 'telehealth' : 'in_person')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grade.data, fixo, tipo])
  const horarios = useQuery({
    queryKey: chaveHorarios(medico, inicio, fim, tipo),
    queryFn: ({ signal }) => agendaApi.horarios(medico, inicio, fim, tipo, signal),
    enabled: !!medico && oferece(tipo),
  })
  const porDia = (d: string) => (horarios.data ?? []).filter((h) => diaNaClinica(h) === d)
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(inicio, i))
  const diaAtivo = dia && dias.includes(dia) ? dia : (dias.find((d) => porDia(d).length) ?? dias[0])
  const semGrade = grade.isSuccess && grade.data.rules.length === 0

  return (
    <div>
      {!fixo && (
        <div className="grid gap-x-3 sm:grid-cols-2">
          <Select id="nc-med" label="Médico" value={medico} onChange={(e) => onMedico(e.target.value)}>
            <option value="">Escolha o médico</option>
            {ativos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName} · {m.specialty}
              </option>
            ))}
          </Select>
          <div className="mb-4">
            <p className="mb-1.5 text-sm font-medium text-slate-800">Tipo</p>
            <Abas
              className="w-full"
              rotulo="Tipo de consulta"
              valor={tipo}
              onChange={onTipo}
              itens={(['telehealth', 'in_person'] as const).filter(oferece).map((t) => [t, TIPO[t].rotulo] as const)}
            />
          </div>
        </div>
      )}
      {!medico && <p className="text-sm text-slate-600">Escolha o médico para ver os horários livres.</p>}
      {medico && semGrade && <Aviso tom="alerta">Este médico ainda não tem grade de atendimento. Configure em Cadastros › Médicos.</Aviso>}
      {medico && !semGrade && (
        <>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-800">Dia</p>
            <div className="flex gap-1">
              <button
                type="button"
                aria-label="Semana anterior"
                disabled={inicio <= hoje}
                onClick={() => setInicio(inicio > somarDias(hoje, 7) ? somarDias(inicio, -7) : hoje)}
                className="grid h-8 w-8 place-items-center rounded-lg ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700"
              >
                <Icon name="chevron-left" />
              </button>
              <button
                type="button"
                aria-label="Próxima semana"
                onClick={() => setInicio(somarDias(inicio, 7))}
                className="grid h-8 w-8 place-items-center rounded-lg ring-1 ring-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700"
              >
                <Icon name="chevron-right" />
              </button>
            </div>
          </div>
          <div className="mb-4 grid grid-cols-4 gap-2 sm:grid-cols-7" role="group" aria-label="Dia">
            {dias.map((d) => {
              const n = porDia(d).length
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={diaAtivo === d}
                  onClick={() => setDia(d)}
                  className={`rounded-lg px-2 py-2 text-sm font-semibold ring-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700 ${diaAtivo === d ? 'bg-marca-700 text-white ring-marca-700' : n ? 'bg-white text-slate-800 ring-slate-300 hover:bg-slate-50' : 'bg-slate-50 text-slate-500 ring-slate-200'}`}
                >
                  <span className="block">{rotuloDia(d, { weekday: 'short' }).replace('.', '')}</span>
                  <span className="block tabular-nums">{rotuloDia(d, { day: '2-digit', month: '2-digit' })}</span>
                  <span className={`block text-xs font-normal ${diaAtivo === d ? 'text-teal-50' : ''}`}>
                    {horarios.isSuccess ? `${n} livre${n === 1 ? '' : 's'}` : '…'}
                  </span>
                </button>
              )
            })}
          </div>
          <p className="mb-1.5 text-sm font-medium text-slate-800">Horário livre</p>
          {horarios.isPending && <p className="text-sm text-slate-600">Carregando horários…</p>}
          {horarios.isError && <Aviso>{mensagemErro(horarios.error)}</Aviso>}
          {horarios.isSuccess && porDia(diaAtivo).length === 0 && (
            <p className="text-sm text-slate-600">Sem horários livres neste dia. Escolha outro.</p>
          )}
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" role="group" aria-label="Horários">
            {porDia(diaAtivo).map((h) => (
              <button
                key={h}
                type="button"
                aria-pressed={horario === h}
                onClick={() => onHorario(h)}
                className={`h-10 rounded-lg text-sm font-semibold tabular-nums ring-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700 ${horario === h ? 'bg-marca-700 text-white ring-marca-700' : 'bg-white text-slate-800 ring-slate-300 hover:bg-slate-50'}`}
              >
                {horaNaClinica(h)}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function Resumo({
  paciente,
  medico,
  tipo,
  horario,
  antigo,
  children,
}: {
  paciente: string
  medico: string
  tipo: TipoConsulta
  horario: string
  antigo?: string
  children: React.ReactNode
}) {
  const medicos = useQuery({ queryKey: CHAVE_MEDICOS, queryFn: ({ signal }) => medicosApi.listar(signal) })
  const m = medicos.data?.find((x) => x.id === medico)
  return (
    <div>
      <div className="mb-4 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
        <div className="flex items-center gap-3">
          <Avatar nome={paciente} />
          <p className="font-semibold text-slate-900">{paciente}</p>
        </div>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          {antigo && (
            <div>
              <dt className="text-slate-600">Era</dt>
              <dd className="font-medium text-slate-500 line-through">
                {rotuloDia(diaNaClinica(antigo))}, {horaNaClinica(antigo)}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-slate-600">{antigo ? 'Passa a ser' : 'Quando'}</dt>
            <dd className="font-medium text-slate-900">
              {rotuloDia(diaNaClinica(horario))}, {horaNaClinica(horario)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-600">Com</dt>
            <dd className="font-medium text-slate-900">{m ? `${m.fullName} · ${m.specialty}` : '—'}</dd>
          </div>
          <div>
            <dt className="text-slate-600">Tipo</dt>
            <dd className="font-medium text-slate-900">{TIPO[tipo].rotulo}</dd>
          </div>
        </dl>
      </div>
      {children}
    </div>
  )
}
