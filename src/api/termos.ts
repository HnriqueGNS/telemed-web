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
}

export const chaveTermos = (clinicId: string | null) => ['termos', clinicId] as const
