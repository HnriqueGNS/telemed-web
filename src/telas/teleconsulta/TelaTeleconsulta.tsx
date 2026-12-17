import { Navigate, useParams } from 'react-router-dom'
import { useSessao } from '../../auth/sessao'
import { Casco } from '../../components/casco/Casco'
import { ehPaciente } from '../../lib/papeis'
import { SalaMedico } from './SalaMedico'
import { SalaPaciente } from './SalaPaciente'

/** Teleconsulta (spec teleconsulta): sala de espera e chamada. O paciente e o médico da consulta; mais ninguém. */
export function TelaTeleconsulta() {
  const { id = '' } = useParams()
  const { data: me } = useSessao()
  if (!me) return null
  const paciente = ehPaciente(me)
  if (!paciente && !me.roles.includes('Doctor')) return <Navigate to="/agenda" replace />
  return (
    <Casco titulo="Teleconsulta" sub={paciente ? 'Sala de espera e chamada de vídeo' : 'Sala da consulta'}>
      {paciente ? <SalaPaciente key={id} id={id} /> : <SalaMedico key={id} id={id} />}
    </Casco>
  )
}
