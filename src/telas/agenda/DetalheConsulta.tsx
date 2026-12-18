import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CHAVE_CONSULTAS,
  MOTIVO,
  MOTIVOS_CANCELAMENTO_EQUIPE,
  MOTIVO_CANCELAMENTO,
  STATUS,
  TIPO,
  agendaApi,
  ativa,
  type Consulta,
  type MotivoCancelamento,
} from '../../api/agenda'
import { useSessao } from '../../auth/sessao'
import { Avatar, Aviso, Badge, Btn, Icon, Modal, Select } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { diaNaClinica, horaNaClinica, rotuloDia } from '../../lib/horario'
import { AcessoTeleconsulta } from '../teleconsulta/Acesso'
import { PagamentoConsulta } from './PagamentoConsulta'

const quando = (c: Consulta) => `${rotuloDia(diaNaClinica(c.startsAt))} · ${horaNaClinica(c.startsAt)}`

/**
 * Detalhes da consulta. Recepção e admin remarcam e cancelam as futuras; depois do início, a equipe
 * (o médico, só as dele: a API já filtra) registra se foi realizada ou se o paciente faltou.
 */
export function DetalheConsulta({
  c,
  editor,
  onClose,
  onCancelar,
  onRemarcar,
  avisar,
}: {
  c: Consulta
  editor: boolean
  onClose: () => void
  onCancelar: () => void
  onRemarcar: () => void
  avisar: (texto: string) => void
}) {
  const client = useQueryClient()
  const { data: me } = useSessao()
  const navegar = useNavigate()
  const [erro, setErro] = useState('')
  const [agora] = useState(() => Date.now())
  const comecou = new Date(c.startsAt).getTime() <= agora
  const desfecho = useMutation({
    mutationFn: (status: 'completed' | 'no_show') => agendaApi.desfecho(c.id, status),
    onSuccess: (atual) => {
      void client.invalidateQueries({ queryKey: CHAVE_CONSULTAS })
      avisar(atual.status === 'completed' ? 'Consulta registrada como realizada.' : 'Falta do paciente registrada.')
    },
    onError: (e) => setErro(mensagemErro(e)),
  })
  const duracao = Math.round((new Date(c.endsAt).getTime() - new Date(c.startsAt).getTime()) / 60000)
  const podeAlterar = editor && ativa(c) && !comecou
  const podeDesfecho = ativa(c) && comecou

  return (
    <Modal
      open
      onClose={onClose}
      title="Detalhes da consulta"
      sub={quando(c)}
      largura="620px"
      footer={
        podeAlterar || podeDesfecho ? (
          <>
            {podeAlterar && (
              <>
                <Btn variante="s" className="!text-rose-700" onClick={onCancelar}>
                  Cancelar consulta
                </Btn>
                <Btn variante="s" onClick={onRemarcar}>
                  <Icon name="calendar" /> Remarcar
                </Btn>
              </>
            )}
            {podeDesfecho && (
              <>
                <Btn
                  variante="s"
                  carregando={desfecho.isPending && desfecho.variables === 'no_show'}
                  disabled={desfecho.isPending}
                  onClick={() => desfecho.mutate('no_show')}
                >
                  <Icon name="person-x" /> Paciente faltou
                </Btn>
                <Btn
                  carregando={desfecho.isPending && desfecho.variables === 'completed'}
                  disabled={desfecho.isPending}
                  onClick={() => desfecho.mutate('completed')}
                >
                  <Icon name="check-lg" /> Consulta realizada
                </Btn>
              </>
            )}
          </>
        ) : undefined
      }
    >
      <Aviso>{erro}</Aviso>
      <div className="mb-5 flex items-center gap-3">
        <Avatar nome={c.patientName} tamanho="h-12 w-12" />
        <p className="min-w-0 flex-1 text-lg font-semibold text-slate-900 [overflow-wrap:anywhere]">{c.patientName}</p>
        <Badge tom={STATUS[c.status].tom}>{STATUS[c.status].rotulo}</Badge>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2">
        {(
          [
            [
              'Tipo',
              <span key="t" className="inline-flex items-center gap-1.5">
                <Icon name={TIPO[c.type].icone} />
                {TIPO[c.type].rotulo}
              </span>,
            ],
            ['Motivo', MOTIVO[c.reason]],
            ['Médico', c.doctorName],
            ['Duração', `${duracao} minutos`],
            ...(c.status === 'cancelled' && c.cancelReason ? [['Motivo do cancelamento', MOTIVO_CANCELAMENTO[c.cancelReason]] as const] : []),
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <dt className="text-xs text-slate-600">{k}</dt>
            <dd className="mt-0.5 font-medium text-slate-900">{v}</dd>
          </div>
        ))}
      </dl>
      {me?.id === c.doctorUserId && c.status !== 'cancelled' && (
        <div className="mt-4 flex flex-wrap gap-2">
          {c.type === 'telehealth' && <AcessoTeleconsulta c={c} rotulo="Abrir sala da teleconsulta" tamanho="sm" />}
          {c.status !== 'no_show' && agora >= new Date(c.startsAt).getTime() - 15 * 60_000 && (
            <Btn
              variante="s"
              tamanho="sm"
              onClick={() => navegar(`/prontuario/${encodeURIComponent(c.patientId)}?consulta=${encodeURIComponent(c.id)}`)}
            >
              <Icon name="pencil-square" /> Evolução
            </Btn>
          )}
          <Btn variante="s" tamanho="sm" onClick={() => navegar(`/prontuario/${encodeURIComponent(c.patientId)}`)}>
            <Icon name="journal-medical" /> Prontuário
          </Btn>
        </div>
      )}
      {c.payment && <PagamentoConsulta consulta={c.id} editor={editor} avisar={avisar} />}
      {c.status === 'awaiting_confirmation' && !comecou && (
        <Aviso tom="info" className="mt-4">
          Marcada pela clínica: o paciente confirma a presença na conta dele.
        </Aviso>
      )}
      {ativa(c) && !comecou && (
        <p className="mt-4 text-sm text-slate-600">
          Consultas marcadas com mais de 24 h de antecedência têm lembrete por e-mail na véspera, com só a data, a hora e o tipo.
        </p>
      )}
      {podeDesfecho && (
        <p className="mt-4 text-sm text-slate-600">O horário já começou. Registre se a consulta foi realizada ou se o paciente faltou.</p>
      )}
    </Modal>
  )
}

export function CancelarConsulta({ c, onClose, onCancelada }: { c: Consulta; onClose: () => void; onCancelada: () => void }) {
  const client = useQueryClient()
  const [motivo, setMotivo] = useState<MotivoCancelamento>('clinic_request')
  const [erro, setErro] = useState('')
  const cancelar = useMutation({
    mutationFn: () => agendaApi.cancelar(c.id, motivo),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: CHAVE_CONSULTAS })
      void client.invalidateQueries({ queryKey: ['horarios'] })
      void client.invalidateQueries({ queryKey: ['pagamento', c.id] })
      onCancelada()
    },
    onError: (e) => setErro(mensagemErro(e)),
  })
  return (
    <Modal
      open
      onClose={onClose}
      title="Cancelar consulta"
      sub={`${c.patientName} · ${quando(c)}`}
      footer={
        <>
          <Btn variante="s" onClick={onClose}>
            Voltar
          </Btn>
          <Btn variante="perigo" carregando={cancelar.isPending} onClick={() => cancelar.mutate()}>
            Cancelar consulta
          </Btn>
        </>
      }
    >
      <Aviso>{erro}</Aviso>
      <Select id="cx-motivo" label="Motivo do cancelamento" value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoCancelamento)}>
        {MOTIVOS_CANCELAMENTO_EQUIPE.map((m) => (
          <option key={m} value={m}>
            {MOTIVO_CANCELAMENTO[m]}
          </option>
        ))}
      </Select>
      <Aviso tom="alerta" className="">
        O horário volta a ficar livre na agenda. O paciente é avisado por e-mail, sem o motivo, se já tiver criado o acesso.
        {c.payment?.status === 'paid' && ' A consulta já foi paga: o pagamento online volta sozinho ao paciente; o pago na clínica fica a devolver.'}
      </Aviso>
    </Modal>
  )
}
