import { useState } from 'react'
import { useSessao } from '../../auth/sessao'
import { diaPorExtenso, saudacao } from '../../lib/datas'
import { primeiroNome } from '../../lib/nomes'
import { EmConstrucao } from '../comum/EmConstrucao'

export function TelaPainel() {
  const { data: me } = useSessao()
  const [agora] = useState(() => new Date())
  return (
    <EmConstrucao
      titulo={`${saudacao(agora)}, ${primeiroNome(me?.fullName ?? '')}`}
      sub={diaPorExtenso(agora)}
      texto="O painel com a agenda do dia e as pendências chega junto com a agenda."
    />
  )
}
