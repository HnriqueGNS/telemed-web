import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Btn, Icon } from '../../components/ui'
import { useAgora } from './dispositivos'
import { TestarDispositivos } from './Previa'
import { salaAberta, teleconsultaPendente, type ConsultaComSala } from './regras'

/**
 * Botões de acesso à teleconsulta: entrar (só com a sala aberta) e testar a câmera e o microfone.
 * rotulo muda entre o paciente ("Entrar na sala de espera") e o médico ("Abrir sala").
 */
export function AcessoTeleconsulta({
  c,
  rotulo = 'Entrar na sala de espera',
  claro,
  tamanho,
  semTeste,
}: {
  c: ConsultaComSala
  rotulo?: string
  claro?: boolean
  tamanho?: 'sm' | 'md'
  semTeste?: boolean
}) {
  const navegar = useNavigate()
  const agora = useAgora()
  const [testar, setTestar] = useState(false)
  if (!teleconsultaPendente(c, agora)) return null
  const aberta = salaAberta(c, agora)
  return (
    <>
      {aberta && (
        <Btn
          tamanho={tamanho}
          className={claro ? '!bg-teal-300 !text-marca-900 hover:!bg-teal-200' : ''}
          onClick={() => navegar(`/teleconsulta/${encodeURIComponent(c.id)}`)}
        >
          <Icon name="camera-video" /> {rotulo}
        </Btn>
      )}
      {!semTeste && (
        <Btn variante={claro ? 'claro' : 's'} tamanho={tamanho} onClick={() => setTestar(true)}>
          <Icon name="mic" /> Testar câmera e microfone
        </Btn>
      )}
      {testar && <TestarDispositivos onClose={() => setTestar(false)} />}
    </>
  )
}
