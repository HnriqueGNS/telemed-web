import { api } from './cliente'
import type { ResumoPagamento } from './pagamentos'

export type StatusConsulta = 'awaiting_confirmation' | 'confirmed' | 'completed' | 'no_show' | 'cancelled'
export type TipoConsulta = 'telehealth' | 'in_person'
export type MotivoConsulta = 'first_visit' | 'follow_up'
export type MotivoCancelamento = 'schedule_conflict' | 'feeling_better' | 'will_reschedule' | 'clinic_request' | 'doctor_unavailable' | 'other'

/** Consulta vista pela equipe. startsAt e endsAt em UTC (ISO com Z). */
export type Consulta = {
  id: string
  patientId: string
  patientName: string
  doctorId: string
  doctorName: string
  startsAt: string
  endsAt: string
  type: TipoConsulta
  reason: MotivoConsulta
  status: StatusConsulta
  cancelReason: MotivoCancelamento | null
  /** Conta do médico: a sala da teleconsulta só abre para ele. */
  doctorUserId: string
  /** Cobrança da consulta; null quando não há valor. */
  payment?: ResumoPagamento | null
}

/** Intervalo da grade: 0 = domingo; horas HH:mm no horário de Brasília. */
export type IntervaloGrade = { dayOfWeek: number; start: string; end: string }

export type Grade = { doctorId: string; slotMinutes: number; offersTelehealth: boolean; offersInPerson: boolean; rules: IntervaloGrade[] }

/** Datas AAAA-MM-DD, inclusive nas duas pontas. */
export type Bloqueio = { id: string; startDate: string; endDate: string }

const id = encodeURIComponent

export const agendaApi = {
  grade: (medico: string, signal?: AbortSignal) => api<Grade>(`/doctors/${id(medico)}/schedule`, { signal }),
  salvarGrade: (medico: string, grade: Omit<Grade, 'doctorId'>) => api<Grade>(`/doctors/${id(medico)}/schedule`, { metodo: 'PUT', corpo: grade }),
  bloqueios: (medico: string, signal?: AbortSignal) => api<Bloqueio[]>(`/doctors/${id(medico)}/blocks`, { signal }),
  bloquear: (medico: string, startDate: string, endDate: string) => api<Bloqueio>(`/doctors/${id(medico)}/blocks`, { corpo: { startDate, endDate } }),
  desbloquear: (medico: string, bloqueio: string) => api<null>(`/doctors/${id(medico)}/blocks/${id(bloqueio)}`, { metodo: 'DELETE' }),
  /** Horários livres (UTC) entre as datas, no máximo 62 dias. */
  horarios: (medico: string, de: string, ate: string, tipo: TipoConsulta, signal?: AbortSignal) =>
    api<string[]>(`/doctors/${id(medico)}/slots?from=${de}&to=${ate}&type=${tipo}`, { signal }),

  /** Consultas entre as datas (horário de Brasília). O médico só recebe as dele. */
  consultas: (de: string, ate: string, signal?: AbortSignal) => api<Consulta[]>(`/appointments?from=${de}&to=${ate}`, { signal }),
  marcar: (dados: { patientId: string; doctorId: string; startsAt: string; type: TipoConsulta; reason: MotivoConsulta }) =>
    api<Consulta>('/appointments', { corpo: dados }),
  remarcar: (consulta: string, startsAt: string) => api<Consulta>(`/appointments/${id(consulta)}/reschedule`, { corpo: { startsAt } }),
  cancelar: (consulta: string, reason: MotivoCancelamento) => api<Consulta>(`/appointments/${id(consulta)}/cancel`, { corpo: { reason } }),
  desfecho: (consulta: string, status: 'completed' | 'no_show') => api<Consulta>(`/appointments/${id(consulta)}/outcome`, { corpo: { status } }),
}

export const CHAVE_CONSULTAS = ['consultas'] as const
export const chaveConsultas = (de: string, ate: string) => [...CHAVE_CONSULTAS, de, ate] as const
export const chaveGrade = (medico: string) => ['grade', medico] as const
export const chaveBloqueios = (medico: string) => ['bloqueios', medico] as const
export const chaveHorarios = (medico: string, de: string, ate: string, tipo: TipoConsulta) => ['horarios', medico, de, ate, tipo] as const

export const STATUS: Record<StatusConsulta, { rotulo: string; tom: 'ok' | 'alerta' | 'neutro' | 'perigo'; bloco: string; barra: string }> = {
  confirmed: { rotulo: 'Confirmada', tom: 'ok', bloco: 'bg-marca-50 border-marca-700 text-marca-900', barra: 'bg-marca-700' },
  awaiting_confirmation: {
    rotulo: 'Aguardando confirmação',
    tom: 'alerta',
    bloco: 'bg-amber-50 border-amber-500 text-amber-950',
    barra: 'bg-amber-500',
  },
  completed: { rotulo: 'Realizada', tom: 'neutro', bloco: 'bg-slate-100 border-slate-400 text-slate-700', barra: 'bg-slate-300' },
  no_show: { rotulo: 'Faltou', tom: 'perigo', bloco: 'bg-rose-50 border-rose-300 text-rose-900', barra: 'bg-rose-300' },
  cancelled: { rotulo: 'Cancelada', tom: 'perigo', bloco: 'bg-rose-50 border-rose-400 text-rose-900 line-through', barra: 'bg-rose-300' },
}

export const TIPO: Record<TipoConsulta, { rotulo: string; icone: string }> = {
  telehealth: { rotulo: 'Teleconsulta', icone: 'camera-video' },
  in_person: { rotulo: 'Presencial', icone: 'building' },
}

export const MOTIVO: Record<MotivoConsulta, string> = { first_visit: 'Primeira consulta', follow_up: 'Retorno' }

/** A equipe usa os motivos da clínica; os do paciente ficam para a tela dele. */
export const MOTIVOS_CANCELAMENTO_EQUIPE: readonly MotivoCancelamento[] = ['clinic_request', 'doctor_unavailable', 'schedule_conflict', 'other']

export const MOTIVO_CANCELAMENTO: Record<MotivoCancelamento, string> = {
  schedule_conflict: 'Paciente não pode comparecer',
  feeling_better: 'Problema já resolvido',
  will_reschedule: 'Paciente vai remarcar',
  clinic_request: 'Pedido da clínica',
  doctor_unavailable: 'Médico indisponível',
  other: 'Outro',
}

export const ativa = (c: Pick<Consulta, 'status'>) => c.status === 'confirmed' || c.status === 'awaiting_confirmation'

/** Consulta vista pelo próprio paciente: sem dados de outros pacientes. */
export type MinhaConsulta = {
  id: string
  doctorId: string
  doctorName: string
  doctorSpecialty: string
  startsAt: string
  endsAt: string
  type: TipoConsulta
  reason: MotivoConsulta
  status: StatusConsulta
  cancelReason: MotivoCancelamento | null
  payment?: ResumoPagamento | null
}

export type MedicoAgendavel = {
  id: string
  fullName: string
  specialty: string
  offersTelehealth: boolean
  offersInPerson: boolean
  slotMinutes: number
  /** Valor em centavos; null quando o tipo não é cobrado. */
  telehealthPriceCents?: number | null
  inPersonPriceCents?: number | null
}

export type ResumoAgenda = {
  awaitingTomorrow: number
  missingOutcome: number
  revokedWithUpcoming: { patientId: string; fullName: string; upcoming: number; revokedAt: string }[]
}

export const minhaAgendaApi = {
  consultas: (signal?: AbortSignal) => api<MinhaConsulta[]>('/my/appointments', { signal }),
  medicos: (signal?: AbortSignal) => api<MedicoAgendavel[]>('/my/doctors', { signal }),
  /** De 2 h a 60 dias a partir de agora; no máximo 62 dias por consulta. */
  horarios: (medico: string, de: string, ate: string, tipo: TipoConsulta, signal?: AbortSignal) =>
    api<string[]>(`/my/doctors/${id(medico)}/slots?from=${de}&to=${ate}&type=${tipo}`, { signal }),
  clinica: (signal?: AbortSignal) => api<{ name: string; address: string | null }>('/my/clinic', { signal }),
  agendar: (dados: { doctorId: string; startsAt: string; type: TipoConsulta; reason: MotivoConsulta }) =>
    api<MinhaConsulta>('/my/appointments', { corpo: dados }),
  confirmar: (consulta: string) => api<MinhaConsulta>(`/my/appointments/${id(consulta)}/confirm`, { corpo: {} }),
  remarcar: (consulta: string, startsAt: string) => api<MinhaConsulta>(`/my/appointments/${id(consulta)}/reschedule`, { corpo: { startsAt } }),
  cancelar: (consulta: string, reason: MotivoCancelamento) => api<MinhaConsulta>(`/my/appointments/${id(consulta)}/cancel`, { corpo: { reason } }),
}

export const resumoApi = { buscar: (signal?: AbortSignal) => api<ResumoAgenda>('/appointments/summary', { signal }) }

export const CHAVE_MINHAS = ['minhas-consultas'] as const
export const CHAVE_RESUMO = ['resumo-agenda'] as const

/** Motivos que o paciente escolhe ao cancelar (os da clínica ficam na tela da equipe). */
export const MOTIVOS_CANCELAMENTO_PACIENTE: readonly MotivoCancelamento[] = ['schedule_conflict', 'feeling_better', 'will_reschedule', 'other']

/** Rótulos na voz do paciente. */
export const MOTIVO_CANCELAMENTO_PACIENTE: Partial<Record<MotivoCancelamento, string>> = {
  schedule_conflict: 'Não poderei comparecer',
  feeling_better: 'Já resolvi o problema',
  will_reschedule: 'Vou remarcar depois',
  other: 'Outro motivo',
}

/** Paciente cancela ou remarca até 24 h antes (spec telas-do-paciente, decisão 2). */
export const ANTECEDENCIA_MS = 24 * 60 * 60 * 1000
