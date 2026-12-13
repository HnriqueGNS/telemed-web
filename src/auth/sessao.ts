import { QueryCache, QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { authApi, type Me } from '../api/auth'
import { ErroApi } from '../api/cliente'

export const CHAVE_ME = ['me'] as const

export function criarQueryClient() {
  const client: QueryClient = new QueryClient({
    // Qualquer 401 (sessão expirada, usuário desativado) derruba a sessão local.
    queryCache: new QueryCache({
      onError: (e) => {
        if (e instanceof ErroApi && e.status === 401) client.setQueryData(CHAVE_ME, null)
      },
    }),
    defaultOptions: {
      queries: {
        retry: (n, e) => !(e instanceof ErroApi && e.status < 500) && n < 2,
        refetchOnWindowFocus: false,
      },
    },
  })
  return client
}

/** Estado de login vem sempre de GET /api/auth/me; o front nunca guarda token. */
export function useSessao() {
  return useQuery<Me | null>({
    queryKey: CHAVE_ME,
    queryFn: async () => {
      try {
        return await authApi.me()
      } catch (e) {
        if (e instanceof ErroApi && e.status === 401) return null
        throw e
      }
    },
    staleTime: 60_000,
  })
}

export function useSair() {
  const client = useQueryClient()
  const navigate = useNavigate()
  return async () => {
    try {
      await authApi.sair()
    } catch {
      // Mesmo se a API falhar, a sessão local é encerrada.
    }
    client.clear()
    client.setQueryData(CHAVE_ME, null)
    navigate('/acesso', { replace: true })
  }
}
