import { useState } from 'react'
import { ativa, type MinhaConsulta } from '../../api/agenda'
import { AgendarPaciente } from './AgendarPaciente'
import { CancelarPaciente, DetalheConsultaPaciente } from './comum'
import { useClinicaDoPaciente } from './dados'

/** Popups compartilhados por Início e Minhas consultas: detalhes, cancelar, agendar e remarcar. */
export function usePopupsConsulta(minhas: MinhaConsulta[], avisar: (t: string) => void) {
  const [aberta, setAberta] = useState<string | null>(null)
  const [cancelar, setCancelar] = useState<MinhaConsulta | null>(null)
  const [agendar, setAgendar] = useState<{ remarcar?: MinhaConsulta } | null>(null)
  const clinica = useClinicaDoPaciente()
  const selecionada = minhas.find((c) => c.id === aberta) ?? null

  const popups = (
    <>
      {selecionada && !cancelar && !agendar && (
        <DetalheConsultaPaciente
          c={selecionada}
          endereco={clinica.data?.address ?? null}
          onClose={() => setAberta(null)}
          onCancelar={() => setCancelar(selecionada)}
          onRemarcar={() => setAgendar({ remarcar: selecionada })}
          avisar={avisar}
        />
      )}
      {cancelar && (
        <CancelarPaciente
          c={cancelar}
          onClose={() => setCancelar(null)}
          onCancelada={() => {
            setCancelar(null)
            setAberta(null)
            avisar('Consulta cancelada.')
          }}
        />
      )}
      {agendar && (
        <AgendarPaciente
          remarcar={agendar.remarcar}
          minhas={minhas}
          onClose={() => setAgendar(null)}
          onPronto={(t) => {
            setAgendar(null)
            setAberta(null)
            avisar(t)
          }}
        />
      )}
    </>
  )
  return { abrir: setAberta, agendar: () => setAgendar({}), popups }
}

/** Próximas: ativas e ainda não começadas, da mais perto para a mais longe. */
export function separar(minhas: MinhaConsulta[], agora: number) {
  const proximas = minhas.filter((c) => ativa(c) && new Date(c.startsAt).getTime() > agora).sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const anteriores = minhas.filter((c) => !proximas.includes(c)).sort((a, b) => b.startsAt.localeCompare(a.startsAt))
  return { proximas, anteriores }
}
