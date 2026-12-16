import { ErroApi, api } from './cliente'

/** Versão dos Termos de Uso e da Política de Privacidade de uma clínica. */
export type Termos = {
  version: string
  content: string
  changes: string[]
  effectiveFrom: string
}

export const termosApi = {
  /** Versão vigente, lida sem login pela tela de cadastro. null se a clínica ainda não publicou termos. */
  vigentes: async (clinicId: string, signal?: AbortSignal) => {
    try {
      return await api<Termos>(`/clinics/${encodeURIComponent(clinicId)}/terms/current`, { signal })
    } catch (e) {
      if (e instanceof ErroApi && e.status === 404) return null
      throw e
    }
  },
  /** Só o admin: todas as versões publicadas, da mais recente para a mais antiga. */
  publicadas: (signal?: AbortSignal) => api<Termos[]>('/admin/terms', { signal }),
  /** Só o admin. Vale na hora: pacientes com a versão anterior precisam aceitar de novo. */
  publicar: (dados: { version: string; content: string; changes: string[] }) => api<{ version: string }>('/admin/terms', { corpo: dados }),
}

export const chaveTermos = (clinicId: string | null) => ['termos', clinicId] as const
export const CHAVE_TERMOS_ADMIN = ['termos-admin'] as const
