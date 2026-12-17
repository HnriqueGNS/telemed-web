import { ABRE_ANTES_MS, FECHA_DEPOIS_MS } from '../../api/teleconsulta'

export type ConsultaComSala = { id: string; type: string; status: string; startsAt: string; endsAt: string }

const ATIVOS = ['awaiting_confirmation', 'confirmed']

/** Teleconsulta ativa cuja sala está aberta agora (15 min antes do início até 30 min depois do fim). */
export function salaAberta(c: ConsultaComSala, agora: number) {
  return (
    c.type === 'telehealth' &&
    ATIVOS.includes(c.status) &&
    agora >= new Date(c.startsAt).getTime() - ABRE_ANTES_MS &&
    agora <= new Date(c.endsAt).getTime() + FECHA_DEPOIS_MS
  )
}

/** Teleconsulta ativa que ainda não passou: dá para testar a câmera desde já. */
export function teleconsultaPendente(c: ConsultaComSala, agora: number) {
  return c.type === 'telehealth' && ATIVOS.includes(c.status) && agora <= new Date(c.endsAt).getTime() + FECHA_DEPOIS_MS
}
