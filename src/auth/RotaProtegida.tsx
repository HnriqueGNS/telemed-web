import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { faltaConfigurar2fa } from '../lib/papeis'
import { Carregando, FalhaAoCarregar } from '../telas/comum/Estados'
import { useSessao } from './sessao'

/**
 * Só deixa passar quem tem sessão. Médico ou admin sem 2FA volta ao Acesso para configurar:
 * a API bloquearia os dados clínicos (policy ClinicalAccess) de qualquer forma.
 */
export function RotaProtegida() {
  const { data: me, isPending, error, refetch } = useSessao()
  const local = useLocation()

  if (isPending) return <Carregando />
  if (error) return <FalhaAoCarregar mensagem={error.message} onTentar={() => refetch()} />
  if (!me || faltaConfigurar2fa(me)) return <Navigate to="/acesso" replace state={{ destino: local.pathname + local.search }} />
  return <Outlet />
}
