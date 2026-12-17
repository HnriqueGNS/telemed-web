import { useState } from 'react'
import { Link } from 'react-router-dom'
import { TIPO } from '../../api/agenda'
import { useSessao } from '../../auth/sessao'
import { Casco } from '../../components/casco/Casco'
import { Avatar, Aviso, Badge, Btn, Cartao, Icon, Vazio } from '../../components/ui'
import { diaPorExtenso, saudacao } from '../../lib/datas'
import { primeiroNome } from '../../lib/nomes'
import { CarregandoBloco, FalhaBloco } from '../cadastros/Blocos'
import { separar, usePopupsConsulta } from './Consultas'
import { AcessoTeleconsulta } from '../teleconsulta/Acesso'
import { salaAberta } from '../teleconsulta/regras'
import { AvisoTermos, LinhaConsultaPaciente } from './comum'
import { quandoPorExtenso, useClinicaDoPaciente, useConfirmar, useMinhasConsultas, useTermosEmDia } from './dados'

const LINK = 'font-semibold text-marca-700 underline-offset-2 hover:underline'

/** Início do paciente (spec telas-do-paciente): próxima consulta em destaque, próximas, agendar e termos. */
export function TelaInicioPaciente() {
  const { data: me } = useSessao()
  const consultas = useMinhasConsultas()
  const clinica = useClinicaDoPaciente()
  const { consentimento, emDia, carregado } = useTermosEmDia()
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [agora] = useState(() => new Date())
  const minhas = consultas.data ?? []
  const { proximas } = separar(minhas, agora.getTime())
  const prox = proximas[0]
  const resto = proximas.slice(1, 4)
  const { abrir, agendar, popups } = usePopupsConsulta(minhas, setAviso)
  const confirmar = useConfirmar(setAviso, setErro)

  return (
    <Casco titulo={`${saudacao(agora)}, ${primeiroNome(me?.fullName ?? '')}`} sub={diaPorExtenso(agora)}>
      <AvisoTermos />
      <Aviso tom="ok">{aviso}</Aviso>
      <Aviso>{erro}</Aviso>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          {consultas.isPending && <CarregandoBloco />}
          {consultas.isError && <FalhaBloco erro={consultas.error} onTentar={() => void consultas.refetch()} />}
          {consultas.isSuccess &&
            (prox ? (
              <section className="relative overflow-hidden rounded-2xl bg-marca-900 p-5 text-white shadow-sm sm:p-6" aria-labelledby="prox-tit">
                <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-teal-400/20 blur-3xl" aria-hidden="true" />
                <p id="prox-tit" className="relative flex flex-wrap items-center gap-2 text-sm font-medium text-teal-100">
                  Sua próxima consulta
                  {prox.status === 'awaiting_confirmation' && (
                    <Badge tom="alerta" icone="hourglass-split">
                      Aguardando sua confirmação
                    </Badge>
                  )}
                </p>
                <p className="capitalize-first relative mt-1 text-2xl font-semibold">{quandoPorExtenso(prox)}</p>
                <div className="relative mt-3 flex items-center gap-3">
                  <Avatar nome={prox.doctorName} tom="bg-teal-300 text-marca-900" />
                  <div className="min-w-0">
                    <p className="font-semibold">{prox.doctorName}</p>
                    <p className="text-sm text-teal-50">
                      <Icon name={TIPO[prox.type].icone} /> {TIPO[prox.type].rotulo} · {prox.doctorSpecialty}
                    </p>
                  </div>
                </div>
                <div className="relative mt-5 flex flex-wrap items-center gap-2">
                  {prox.status === 'awaiting_confirmation' && (
                    <Btn
                      variante="claro"
                      className="!bg-teal-300 !text-marca-900 !ring-0 hover:!bg-teal-200"
                      carregando={confirmar.isPending}
                      onClick={() => {
                        setErro('')
                        confirmar.mutate(prox.id)
                      }}
                    >
                      <Icon name="check-lg" /> Confirmar presença
                    </Btn>
                  )}
                  <AcessoTeleconsulta c={prox} claro />
                  <Btn variante="claro" onClick={() => abrir(prox.id)}>
                    Ver detalhes
                  </Btn>
                </div>
                {prox.type === 'telehealth' && !salaAberta(prox, agora.getTime()) && (
                  <p className="relative mt-3 text-sm text-teal-100">
                    <Icon name="clock" /> A sala de espera abre 15 minutos antes do horário.
                  </p>
                )}
                {prox.type === 'in_person' && clinica.data?.address && (
                  <p className="relative mt-3 text-sm text-teal-100">
                    <Icon name="geo-alt" /> {clinica.data.address}
                  </p>
                )}
              </section>
            ) : (
              <Cartao>
                <Vazio
                  icone="calendar"
                  titulo="Você não tem consultas marcadas"
                  texto="Quando agendar, a próxima consulta aparece aqui."
                  acao={
                    <Btn onClick={agendar} disabled={!emDia}>
                      <Icon name="plus-lg" /> Agendar consulta
                    </Btn>
                  }
                />
              </Cartao>
            ))}
          {consultas.isSuccess && prox && (
            <Cartao
              titulo="Próximas consultas"
              corpo="p-2"
              acao={
                <Link to="/consultas" className={`${LINK} text-sm`}>
                  Ver todas
                </Link>
              }
            >
              {resto.length ? (
                <ul>
                  {resto.map((c) => (
                    <LinhaConsultaPaciente key={c.id} c={c} onAbrir={() => abrir(c.id)} />
                  ))}
                </ul>
              ) : (
                <p className="p-3 text-sm text-slate-600">Nenhuma outra consulta marcada.</p>
              )}
            </Cartao>
          )}
        </div>
        <div className="space-y-6">
          <Cartao titulo="Precisa de atendimento?">
            <p className="mb-4 text-sm text-slate-600">Escolha o médico, o dia e o horário livre. A consulta já fica confirmada.</p>
            <Btn className="w-full" onClick={agendar} disabled={!emDia} aria-describedby={emDia ? undefined : 'agendar-bloq'}>
              <Icon name="plus-lg" /> Agendar consulta
            </Btn>
            {carregado && !emDia && (
              <p id="agendar-bloq" className="mt-2 text-xs text-slate-600">
                Disponível depois do aceite dos termos vigentes.
              </p>
            )}
          </Cartao>
          <Cartao
            titulo="Seus termos"
            acao={
              carregado && (
                <Badge tom={emDia ? 'ok' : 'alerta'}>{emDia ? 'Em dia' : consentimento?.status === 'revoked' ? 'Revogado' : 'Atualizar'}</Badge>
              )
            }
          >
            <p className="text-sm text-slate-600">
              {emDia && consentimento?.acceptedVersion
                ? `Você aceitou a versão ${consentimento.acceptedVersion}.`
                : carregado
                  ? 'Seu aceite dos termos precisa de atenção.'
                  : 'Carregando…'}
            </p>
            <Link to="/privacidade" className={`${LINK} mt-3 inline-flex items-center gap-1.5 text-sm`}>
              <Icon name="file-earmark-lock" /> Privacidade e termos
            </Link>
          </Cartao>
          <Cartao titulo="Antes da teleconsulta">
            <ul className="space-y-3 text-sm text-slate-700">
              {(
                [
                  ['wifi', 'Use uma conexão estável, de preferência Wi-Fi.'],
                  ['headphones', 'Fones de ouvido ajudam a manter a conversa privada.'],
                  ['person-check', 'Escolha um lugar reservado e tenha um documento à mão.'],
                ] as const
              ).map(([i, t]) => (
                <li key={t} className="flex gap-2.5">
                  <Icon name={i} className="mt-0.5 text-marca-700" />
                  {t}
                </li>
              ))}
            </ul>
          </Cartao>
        </div>
      </div>
      {popups}
    </Casco>
  )
}
