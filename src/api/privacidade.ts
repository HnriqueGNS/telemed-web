import { api, apiArquivo } from './cliente'
import type { Termos } from './termos'

/** Situação do consentimento do paciente (GET /api/consent). */
export type SituacaoConsentimento = 'pending' | 'active' | 'outdated' | 'revoked'

export type Consentimento = {
  status: SituacaoConsentimento
  acceptedVersion: string | null
  acceptedAt: string | null
  revokedAt: string | null
  currentTerms: Termos | null
  history: { version: string; grantedAt: string; revokedAt: string | null }[]
}

export type TipoPedido = 'copy' | 'deletion'
export type SituacaoPedido = 'open' | 'completed' | 'refused'

/** Pedido do titular visto pelo próprio paciente. */
export type Pedido = {
  id: string
  type: TipoPedido
  status: SituacaoPedido
  requestedAt: string
  dueAt: string
  resolvedAt: string | null
  refusalReason: string | null
  exportAvailableUntil: string | null
  exportAvailable: boolean
}

/** Pedido na lista do admin da clínica. */
export type PedidoAdmin = {
  id: string
  type: TipoPedido
  status: SituacaoPedido
  requestedAt: string
  dueAt: string
  overdue: boolean
  resolvedAt: string | null
  patientUserId: string
  patientName: string
  patientEmail: string | null
}

export const privacidadeApi = {
  consentimento: (signal?: AbortSignal) => api<Consentimento>('/consent', { signal }),
  aceitar: (version: string) => api<Consentimento>('/consent/accept', { corpo: { version } }),
  revogar: () => api<Consentimento>('/consent/revoke', { corpo: {} }),

  meusPedidos: (signal?: AbortSignal) => api<Pedido[]>('/privacy/requests', { signal }),
  pedir: (type: TipoPedido) => api<Pedido>('/privacy/requests', { corpo: { type } }),
  baixarCopia: (id: string) => apiArquivo(`/privacy/requests/${encodeURIComponent(id)}/export`),

  pedidosDaClinica: (status: SituacaoPedido | null, signal?: AbortSignal) =>
    api<PedidoAdmin[]>(`/admin/privacy-requests${status ? `?status=${status}` : ''}`, { signal }),
  atender: (id: string) => api<{ status: SituacaoPedido }>(`/admin/privacy-requests/${encodeURIComponent(id)}/complete`, { corpo: {} }),
  recusar: (id: string, reason: string) =>
    api<{ status: SituacaoPedido }>(`/admin/privacy-requests/${encodeURIComponent(id)}/refuse`, { corpo: { reason } }),
}

export const CHAVE_CONSENTIMENTO = ['consentimento'] as const
export const CHAVE_MEUS_PEDIDOS = ['pedidos', 'meus'] as const
export const chavePedidosDaClinica = (status: SituacaoPedido | null) => ['pedidos', 'clinica', status] as const

export const NOME_TIPO: Record<TipoPedido, string> = {
  copy: 'Cópia dos dados',
  deletion: 'Exclusão da conta',
}

/** Prazo da clínica para responder (decisão 7 da spec). */
export const PRAZO_DIAS = 15
export const DIAS_DOWNLOAD = 7
