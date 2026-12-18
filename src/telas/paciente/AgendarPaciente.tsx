import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  CHAVE_MINHAS,
  MOTIVO,
  TIPO,
  ativa,
  minhaAgendaApi,
  type MedicoAgendavel,
  type MinhaConsulta,
  type MotivoConsulta,
  type TipoConsulta,
} from '../../api/agenda'
import { reais } from '../../api/pagamentos'
import { ErroApi } from '../../api/cliente'
import { Abas, Avatar, Aviso, Btn, Etapas, Icon, Modal, Select } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { diaNaClinica, hojeNaClinica, horaNaClinica, rotuloDia, somarDias } from '../../lib/horario'
import { SeletorHorario } from '../agenda/SeletorHorario'

/** O paciente marca até 60 dias à frente (spec agenda, decisão 4). */
const DIAS_A_FRENTE = 60

/**
 * Agendar (3 etapas: médico, dia e horário, confirmação) ou remarcar (horário e confirmação, mesmo médico e
 * tipo). A consulta marcada pelo paciente já nasce confirmada.
 */
export function AgendarPaciente({
  remarcar,
  minhas,
  onClose,
  onPronto,
}: {
  remarcar?: MinhaConsulta
  minhas: MinhaConsulta[]
  onClose: () => void
  onPronto: (texto: string) => void
}) {
  const client = useQueryClient()
  const etapas = remarcar ? ['Dia e horário', 'Confirmar'] : ['Médico', 'Dia e horário', 'Confirmar']
  const [passo, setPasso] = useState(0)
  const [tipo, setTipo] = useState<TipoConsulta>(remarcar?.type ?? 'telehealth')
  const [medico, setMedico] = useState(remarcar?.doctorId ?? '')
  const [horario, setHorario] = useState<string | null>(null)
  const [motivo, setMotivo] = useState<MotivoConsulta>('first_visit')
  const [erro, setErro] = useState('')
  const medicos = useQuery({ queryKey: ['medicos-agendaveis'], queryFn: ({ signal }) => minhaAgendaApi.medicos(signal), enabled: !remarcar })
  const doTipo = (medicos.data ?? []).filter((m) => (tipo === 'telehealth' ? m.offersTelehealth : m.offersInPerson))
  const precoEscolhido = remarcar ? null : preco(medicos.data?.find((m) => m.id === medico) ?? {}, tipo)
  const escolhido: Pick<MedicoAgendavel, 'fullName' | 'specialty'> | undefined = remarcar
    ? { fullName: remarcar.doctorName, specialty: remarcar.doctorSpecialty }
    : medicos.data?.find((m) => m.id === medico)
  const duracaoMin = remarcar
    ? Math.round((new Date(remarcar.endsAt).getTime() - new Date(remarcar.startsAt).getTime()) / 60000)
    : (medicos.data?.find((m) => m.id === medico)?.slotMinutes ?? 30)
  const etapa = etapas[passo]

  // O paciente não pode ter duas consultas ao mesmo tempo: some com os horários que batem com as dele.
  const outras = minhas.filter((c) => ativa(c) && c.id !== remarcar?.id)
  const livreParaMim = (h: string) => {
    const ini = new Date(h).getTime()
    const fim = ini + duracaoMin * 60000
    return !outras.some((c) => ini < new Date(c.endsAt).getTime() && new Date(c.startsAt).getTime() < fim)
  }

  const salvar = useMutation({
    mutationFn: () =>
      remarcar
        ? minhaAgendaApi.remarcar(remarcar.id, horario!)
        : minhaAgendaApi.agendar({ doctorId: medico, startsAt: horario!, type: tipo, reason: motivo }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: CHAVE_MINHAS })
      onPronto(remarcar ? 'Consulta remarcada.' : 'Consulta agendada e confirmada.')
    },
    onError: (e) => {
      setErro(mensagemErro(e))
      // Horário tomado nesse meio-tempo: volta para a escolha do horário.
      if (e instanceof ErroApi && e.status === 409 && e.sinais.field === 'startsAt') {
        setHorario(null)
        setPasso(etapas.indexOf('Dia e horário'))
        void client.invalidateQueries({ queryKey: ['horarios-paciente'] })
      }
    },
  })

  function avancar() {
    setErro('')
    if (etapa === 'Médico' && !medico) return setErro('Escolha um médico.')
    if (etapa === 'Dia e horário' && !horario) return setErro('Escolha um horário livre.')
    if (etapa !== 'Confirmar') return setPasso(passo + 1)
    salvar.mutate()
  }

  return (
    <Modal
      open
      onClose={onClose}
      largura="640px"
      title={remarcar ? 'Remarcar consulta' : 'Agendar consulta'}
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
            {etapa !== 'Confirmar' ? (
              <>
                Continuar <Icon name="arrow-right" />
              </>
            ) : (
              <>
                <Icon name="check-lg" /> {remarcar ? 'Confirmar remarcação' : 'Agendar'}
              </>
            )}
          </Btn>
        </>
      }
    >
      <div className="mb-5">
        <Etapas itens={etapas} atual={passo} rotulo={remarcar ? 'Etapas da remarcação' : 'Etapas do agendamento'} />
      </div>
      <Aviso>{erro}</Aviso>

      {etapa === 'Médico' && (
        <div>
          <div className="mb-4">
            <p className="mb-1.5 text-sm font-medium text-slate-800">Como prefere ser atendido(a)?</p>
            <Abas
              className="w-full"
              rotulo="Tipo de consulta"
              valor={tipo}
              onChange={(t) => {
                setTipo(t)
                setMedico('')
                setHorario(null)
              }}
              itens={(['telehealth', 'in_person'] as const).map((t) => [t, TIPO[t].rotulo] as const)}
            />
          </div>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-slate-800">Médico</legend>
            {medicos.isPending && <p className="text-sm text-slate-600">Carregando médicos…</p>}
            {medicos.isError && <Aviso>{mensagemErro(medicos.error)}</Aviso>}
            {medicos.isSuccess && doTipo.length === 0 && (
              <p className="text-sm text-slate-600">
                Nenhum médico atende {tipo === 'telehealth' ? 'por teleconsulta' : 'presencialmente'} no momento.
              </p>
            )}
            <ul className="grid gap-2 sm:grid-cols-2">
              {doTipo.map((m) => (
                <li key={m.id}>
                  <label
                    className={`flex h-full cursor-pointer items-center gap-3 rounded-xl p-3 ring-1 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-marca-700 ${medico === m.id ? 'bg-marca-50 ring-marca-700' : 'ring-slate-200 hover:bg-slate-50'}`}
                  >
                    <input
                      type="radio"
                      name="ag-med"
                      className="sr-only"
                      checked={medico === m.id}
                      onChange={() => {
                        setMedico(m.id)
                        setHorario(null)
                      }}
                    />
                    <Avatar nome={m.fullName} tamanho="h-9 w-9 text-xs" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-900">{m.fullName}</span>
                      <span className="text-sm text-slate-600">{m.specialty}</span>
                      {preco(m, tipo) != null && <span className="block text-sm font-medium text-slate-800">{reais(preco(m, tipo)!)}</span>}
                    </span>
                    {medico === m.id && <Icon name="check-circle" className="text-lg text-marca-700" />}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        </div>
      )}

      {etapa === 'Dia e horário' && escolhido && (
        <div>
          <p className="mb-4 text-sm text-slate-600">
            {escolhido.fullName} · {escolhido.specialty} · {TIPO[tipo].rotulo}
          </p>
          <SeletorHorario
            chave={(de, ate) => ['horarios-paciente', medico, de, ate, tipo]}
            buscar={(de, ate, signal) => minhaAgendaApi.horarios(medico, de, ate, tipo, signal)}
            filtrar={livreParaMim}
            ultimoDia={somarDias(hojeNaClinica(), DIAS_A_FRENTE)}
            horario={horario}
            onHorario={setHorario}
          />
          <p className="mt-4 text-xs text-slate-600">Horários a partir de 2 horas de agora e até {DIAS_A_FRENTE} dias à frente.</p>
        </div>
      )}

      {etapa === 'Confirmar' && escolhido && horario && (
        <div>
          <div className="mb-4 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
            <div className="flex items-center gap-3">
              <Avatar nome={escolhido.fullName} />
              <div>
                <p className="font-semibold text-slate-900">{escolhido.fullName}</p>
                <p className="text-sm text-slate-600">{escolhido.specialty}</p>
              </div>
            </div>
            <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-slate-600">Quando</dt>
                <dd className="capitalize-first font-medium text-slate-900">
                  {rotuloDia(diaNaClinica(horario))}, {horaNaClinica(horario)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-600">Tipo</dt>
                <dd className="font-medium text-slate-900">{TIPO[tipo].rotulo}</dd>
              </div>
              {precoEscolhido != null && (
                <div className="sm:col-span-2">
                  <dt className="text-slate-600">Valor</dt>
                  <dd className="font-medium text-slate-900">{reais(precoEscolhido)}</dd>
                </div>
              )}
              {remarcar && (
                <div className="sm:col-span-2">
                  <dt className="text-slate-600">Antes</dt>
                  <dd className="capitalize-first text-slate-700 line-through">
                    {rotuloDia(diaNaClinica(remarcar.startsAt))}, {horaNaClinica(remarcar.startsAt)}
                  </dd>
                </div>
              )}
            </dl>
          </div>
          {!remarcar && (
            <Select id="ag-motivo" label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoConsulta)}>
              {(['first_visit', 'follow_up'] as const).map((m) => (
                <option key={m} value={m}>
                  {MOTIVO[m]}
                </option>
              ))}
            </Select>
          )}
          <p className="text-xs text-slate-600">
            {remarcar ? 'A consulta continua confirmada no novo horário.' : 'A consulta já fica confirmada.'} Os e-mails da clínica não trazem o
            motivo nem dados de saúde.
          </p>
        </div>
      )}
    </Modal>
  )
}

/** Valor do tipo de consulta para o médico; null quando não é cobrado. */
const preco = (m: Partial<Pick<MedicoAgendavel, 'telehealthPriceCents' | 'inPersonPriceCents'>>, tipo: TipoConsulta) =>
  (tipo === 'telehealth' ? m.telehealthPriceCents : m.inPersonPriceCents) ?? null
