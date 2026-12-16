import { api } from './cliente'
import type { SituacaoConsentimento } from './privacidade'

/** Situação do acesso: convite pendente, e-mail a confirmar, ativo ou conta excluída a pedido do titular. */
export type Acesso = 'invited' | 'unconfirmed' | 'active' | 'deleted'

export type ConsentimentoFicha = { status: SituacaoConsentimento; version: string | null; at: string | null }

export type PacienteResumo = {
  id: string
  fullName: string
  email: string | null
  /** Sempre mascarado: •••.456.789-••. O inteiro só sai por pacientesApi.cpf, que fica na auditoria. */
  cpfMasked: string
  birthDate: string
  access: Acesso
  consent: ConsentimentoFicha
}

export type PaginaPacientes = { items: PacienteResumo[]; total: number; consentPending: number; currentTermsVersion: string | null }

export type Paciente = PacienteResumo & { phone: string | null; currentTermsVersion: string | null; createdAt: string }

export type DadosFicha = { fullName: string; cpf: string; birthDate: string; phone: string | null }

export const pacientesApi = {
  /** Sem texto de busca: GET. Com texto: POST, para nome e CPF não irem na URL (que vai para os logs). */
  listar: (busca: string, pendentes: boolean, signal?: AbortSignal) =>
    busca.trim()
      ? api<PaginaPacientes>('/patients/search', { corpo: { query: busca.trim(), pending: pendentes }, signal })
      : api<PaginaPacientes>(`/patients${pendentes ? '?pending=true' : ''}`, { signal }),
  ficha: (id: string, signal?: AbortSignal) => api<Paciente>(`/patients/${encodeURIComponent(id)}`, { signal }),
  minha: (signal?: AbortSignal) => api<Paciente>('/patients/me', { signal }),
  /** CPF inteiro ("Mostrar"): a API grava a visualização na auditoria. */
  cpf: (id: string) => api<{ cpf: string }>(`/patients/${encodeURIComponent(id)}/cpf`, { corpo: {} }),
  criar: (dados: DadosFicha & { email: string; sendInvite: boolean }) => api<Paciente>('/patients', { corpo: dados }),
  /** cpf e email vazios mantêm os atuais. */
  corrigir: (id: string, dados: DadosFicha & { email: string | null }) =>
    api<Paciente>(`/patients/${encodeURIComponent(id)}`, { metodo: 'PUT', corpo: { ...dados, cpf: dados.cpf || null } }),
  reenviarConvite: (id: string) => api<{ ok: true }>(`/patients/${encodeURIComponent(id)}/invite`, { corpo: {} }),
}

export const CHAVE_PACIENTES = ['pacientes'] as const
export const chaveListaPacientes = (busca: string, pendentes: boolean) => ['pacientes', 'lista', busca.trim(), pendentes] as const
export const chaveFicha = (id: string | null) => ['pacientes', 'ficha', id] as const
