import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { ehPaciente } from '../lib/papeis'
import { useSessao } from './sessao'

/** Telas de um lado só: o paciente nunca vê as da equipe, e vice-versa. A API recusa de qualquer forma. */
export function SoPaciente({ children }: { children: ReactNode }) {
  const { data: me } = useSessao()
  return me && ehPaciente(me) ? children : <Navigate to="/agenda" replace />
}

export function SoEquipe({ children }: { children: ReactNode }) {
  const { data: me } = useSessao()
  return me && !ehPaciente(me) ? children : <Navigate to="/painel" replace />
}
