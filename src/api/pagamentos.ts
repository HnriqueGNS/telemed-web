import { api } from './cliente'

export type SituacaoPagamento = 'pending' | 'paid' | 'waived' | 'cancelled' | 'refund_pending' | 'refunded'
export type FormaPagamento = 'online' | 'cash' | 'card' | 'pix' | 'other'
export type FormaManual = Exclude<FormaPagamento, 'online'>

/** Resumo que vem junto com a consulta (agenda e Minhas consultas). */
export type ResumoPagamento = { status: SituacaoPagamento; amountCents: number }

/** Cobrança da consulta (spec pagamentos). reason só chega para a recepção e o admin. */
export type Pagamento = {
  id: string
  appointmentId: string
  amountCents: number
  originalAmountCents: number
  status: SituacaoPagamento
  method: FormaPagamento | null
  reason: string | null
  canPayOnline: boolean
  refundFailed: boolean
  testGateway: boolean
  createdAt: string
  paidAt: string | null
  refundedAt: string | null
}

export type RegrasPagamento = {
  requireTelehealthPrepayment: boolean
  hasCredentials: boolean
  onlineAvailable: boolean
  testGateway: boolean
  webhookUrl: string
}

export type SalvarRegrasPagamento = {
  requireTelehealthPrepayment: boolean
  accessToken?: string | null
  webhookSecret?: string | null
  removeCredentials?: boolean
}

const id = encodeURIComponent

export const chavePagamento = (consulta: string) => ['pagamento', consulta] as const
export const chaveMeuPagamento = (consulta: string) => ['meu-pagamento', consulta] as const
export const CHAVE_REGRAS_PAGAMENTO = ['regras-pagamento'] as const

/** A API responde 204 quando a consulta não tem cobrança. */
const ouNulo = (p: Pagamento | undefined) => p ?? null

export const pagamentosApi = {
  daConsulta: async (consulta: string, signal?: AbortSignal) => ouNulo(await api<Pagamento>(`/appointments/${id(consulta)}/payment`, { signal })),
  manual: (pagamento: string, method: FormaManual) => api<Pagamento>(`/payments/${id(pagamento)}/manual`, { corpo: { method } }),
  desconto: (pagamento: string, amountCents: number, reason: string) =>
    api<Pagamento>(`/payments/${id(pagamento)}/discount`, { corpo: { amountCents, reason } }),
  isentar: (pagamento: string, reason: string) => api<Pagamento>(`/payments/${id(pagamento)}/waive`, { corpo: { reason } }),
  devolver: (pagamento: string) => api<Pagamento>(`/payments/${id(pagamento)}/refund`, { corpo: {} }),

  meu: async (consulta: string, signal?: AbortSignal) => ouNulo(await api<Pagamento>(`/my/appointments/${id(consulta)}/payment`, { signal })),
  checkout: (consulta: string) => api<{ checkoutUrl: string }>(`/my/appointments/${id(consulta)}/payment/checkout`, { corpo: {} }),

  regras: (signal?: AbortSignal) => api<RegrasPagamento>('/clinic/payment-settings', { signal }),
  salvarRegras: (dados: SalvarRegrasPagamento) => api<RegrasPagamento>('/clinic/payment-settings', { metodo: 'PUT', corpo: dados }),
  /** Só o admin. null deixa o tipo sem cobrança. */
  salvarPrecos: (medico: string, telehealthCents: number | null, inPersonCents: number | null) =>
    api<{ telehealthPriceCents: number | null; inPersonPriceCents: number | null }>(`/doctors/${id(medico)}/prices`, {
      metodo: 'PUT',
      corpo: { telehealthCents, inPersonCents },
    }),
}

export const SITUACAO_PAGAMENTO: Record<SituacaoPagamento, { rotulo: string; tom: 'ok' | 'alerta' | 'neutro' | 'perigo'; icone: string }> = {
  pending: { rotulo: 'A pagar', tom: 'alerta', icone: 'hourglass-split' },
  paid: { rotulo: 'Paga', tom: 'ok', icone: 'check-circle' },
  waived: { rotulo: 'Isenta', tom: 'neutro', icone: 'gift' },
  cancelled: { rotulo: 'Sem cobrança', tom: 'neutro', icone: 'dash-circle' },
  refund_pending: { rotulo: 'A devolver', tom: 'perigo', icone: 'arrow-counterclockwise' },
  refunded: { rotulo: 'Devolvida', tom: 'neutro', icone: 'arrow-counterclockwise' },
}

export const FORMA_PAGAMENTO: Record<FormaPagamento, string> = {
  online: 'Online',
  cash: 'Dinheiro',
  card: 'Cartão na maquininha',
  pix: 'Pix direto',
  other: 'Outra forma',
}

export const FORMAS_MANUAIS: readonly FormaManual[] = ['cash', 'card', 'pix', 'other']

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** 25000 → "R$ 250,00" (com espaço comum, para os testes acharem o texto). */
export const reais = (centavos: number) => BRL.format(centavos / 100).replace(/\u00a0/g, ' ')

/** "250", "250,5" ou "1.250,00" → centavos; null se vazio; NaN se inválido. */
export function lerReais(texto: string): number | null {
  const t = texto.trim().replace(/^R\$\s*/, '')
  if (!t) return null
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(t)) return NaN
  const [inteiro, frac = ''] = t.replace(/\./g, '').split(',')
  return Number(inteiro) * 100 + Number(frac.padEnd(2, '0'))
}

/** 25000 → "250,00", para preencher o campo. */
export const paraCampo = (centavos: number | null) => (centavos == null ? '' : (centavos / 100).toFixed(2).replace('.', ','))

export const PRECO_MIN = 100
export const PRECO_MAX = 10_000_000
