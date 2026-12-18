import { api } from './cliente'

/** Convite pendente, 2FA ainda não configurado, ativo ou desativado pelo admin. */
export type AcessoMedico = 'invited' | 'twofa_pending' | 'active' | 'deactivated'

export type Medico = {
  id: string
  fullName: string
  email: string | null
  crm: string
  crmState: string
  specialty: string
  access: AcessoMedico
  createdAt: string
  telehealthPriceCents?: number | null
  inPersonPriceCents?: number | null
}

export type DadosMedico = { fullName: string; crm: string; crmState: string; specialty: string }

export type Clinica = { id: string; name: string; cnpj: string | null; address: string | null; activeDoctors: number; patients: number }

export const medicosApi = {
  listar: (signal?: AbortSignal) => api<Medico[]>('/doctors', { signal }),
  criar: (dados: DadosMedico & { email: string; sendInvite: boolean }) => api<Medico>('/doctors', { corpo: dados }),
  /** email vazio mantém o atual; só muda com o convite pendente. */
  corrigir: (id: string, dados: DadosMedico & { email: string | null }) =>
    api<Medico>(`/doctors/${encodeURIComponent(id)}`, { metodo: 'PUT', corpo: dados }),
  reenviarConvite: (id: string) => api<{ ok: true }>(`/doctors/${encodeURIComponent(id)}/invite`, { corpo: {} }),
  /** Só o admin. Desativar derruba as sessões do médico em até 1 minuto. */
  desativar: (id: string) => api<Medico>(`/doctors/${encodeURIComponent(id)}/deactivate`, { corpo: {} }),
  reativar: (id: string) => api<Medico>(`/doctors/${encodeURIComponent(id)}/reactivate`, { corpo: {} }),
}

export const clinicaApi = {
  dados: (signal?: AbortSignal) => api<Clinica>('/clinic', { signal }),
  /** Só o admin. cnpj e address vazios apagam o valor. */
  salvar: (dados: { name: string; cnpj: string | null; address: string | null }) => api<Clinica>('/clinic', { metodo: 'PUT', corpo: dados }),
}

export const CHAVE_MEDICOS = ['medicos'] as const
export const CHAVE_CLINICA = ['clinica'] as const

/** Lista usada no formulário; a API aceita outra especialidade escrita (3 a 80 caracteres). */
export const ESPECIALIDADES = [
  'Cardiologia',
  'Clínica médica',
  'Dermatologia',
  'Endocrinologia',
  'Ginecologia',
  'Neurologia',
  'Ortopedia',
  'Pediatria',
  'Psiquiatria',
] as const

export const UFS = [
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
] as const
