import { api } from './cliente'

export type Adendo = { id: string; noteId: string; doctorName: string; text: string; createdAt: string }

export type CamposEvolucao = {
  subjective: string | null
  objective: string | null
  assessment: string | null
  plan: string | null
  cid10: string | null
}

/** Evolução SOAP de uma consulta (spec prontuario). Rascunho só o autor vê; finalizada não muda. */
export type Evolucao = CamposEvolucao & {
  id: string
  appointmentId: string
  appointmentStartsAt: string
  appointmentType: 'telehealth' | 'in_person'
  doctorName: string
  mine: boolean
  status: 'draft' | 'final'
  createdAt: string
  updatedAt: string
  finalizedAt: string | null
  addenda: Adendo[]
}

export type CamposResumo = { allergies: string | null; medications: string | null; problems: string | null; history: string | null }
export type Resumo = CamposResumo & { doctorName: string; updatedAt: string }

export type Prontuario = { patientId: string; patientName: string; birthDate: string; summary: Resumo | null; notes: Evolucao[] }

const id = encodeURIComponent

export const chaveProntuario = (paciente: string) => ['prontuario', paciente] as const
export const chaveEvolucao = (consulta: string) => ['evolucao', consulta] as const

export const prontuarioApi = {
  prontuario: (paciente: string, signal?: AbortSignal) => api<Prontuario>(`/patients/${id(paciente)}/record`, { signal }),
  salvarResumo: (paciente: string, corpo: CamposResumo) => api<Resumo>(`/patients/${id(paciente)}/record/summary`, { metodo: 'PUT', corpo }),
  /** null quando a consulta ainda não tem evolução (204). */
  evolucao: async (consulta: string, signal?: AbortSignal) =>
    (await api<Evolucao | undefined>(`/appointments/${id(consulta)}/note`, { signal })) ?? null,
  salvarEvolucao: (consulta: string, corpo: CamposEvolucao) => api<Evolucao>(`/appointments/${id(consulta)}/note`, { metodo: 'PUT', corpo }),
  finalizar: (consulta: string) => api<Evolucao>(`/appointments/${id(consulta)}/note/finalize`, { corpo: {} }),
  adendo: (evolucao: string, text: string) => api<Adendo>(`/clinical-notes/${id(evolucao)}/addenda`, { corpo: { text } }),
}

export const CAMPOS_SOAP = [
  ['subjective', 'Subjetivo', 'Queixa, história e o que o paciente relata'],
  ['objective', 'Objetivo', 'Exame, sinais e resultados'],
  ['assessment', 'Avaliação', 'Hipóteses e conclusão'],
  ['plan', 'Plano', 'Conduta, orientações e retorno'],
] as const

export const CAMPOS_RESUMO = [
  ['allergies', 'Alergias'],
  ['medications', 'Medicamentos em uso'],
  ['problems', 'Problemas'],
  ['history', 'Antecedentes'],
] as const
