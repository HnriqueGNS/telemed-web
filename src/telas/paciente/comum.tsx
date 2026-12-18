import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CHAVE_MINHAS,
  MOTIVO,
  MOTIVOS_CANCELAMENTO_PACIENTE,
  MOTIVO_CANCELAMENTO_PACIENTE,
  STATUS,
  TIPO,
  ativa,
  minhaAgendaApi,
  type MinhaConsulta,
  type MotivoCancelamento,
} from '../../api/agenda'
import { Avatar, Aviso, Badge, Btn, Icon, Modal, Select } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { horaNaClinica } from '../../lib/horario'
import { AcessoTeleconsulta } from '../teleconsulta/Acesso'
import { PagamentoPaciente } from './PagamentoPaciente'
import { reais } from '../../api/pagamentos'
import { diaCurto, podeAlterar, quandoPorExtenso, useConfirmar, useTermosEmDia } from './dados'

export function AvisoTermos() {
  const { consentimento, carregado, emDia } = useTermosEmDia()
  if (!carregado || emDia) return null
  return (
    <Aviso tom="alerta" className="mb-6">
      {consentimento?.status === 'revoked'
        ? 'Você revogou o consentimento. Novos agendamentos e remarcações ficam bloqueados até você aceitar os termos de novo.'
        : `Há uma versão nova dos termos${consentimento?.currentTerms ? ` (v${consentimento.currentTerms.version})` : ''}. Aceite para voltar a agendar consultas.`}{' '}
      <Link to="/privacidade" className="font-semibold text-marca-700 underline underline-offset-2 hover:text-marca-900">
        Ver termos
      </Link>
    </Aviso>
  )
}

export function LinhaConsultaPaciente({ c, onAbrir }: { c: MinhaConsulta; onAbrir: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onAbrir}
        className="flex w-full items-center gap-4 rounded-xl p-3 text-left hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700"
      >
        <span className="w-24 shrink-0 text-sm font-semibold capitalize text-slate-900">
          {diaCurto(c)}
          <span className="block font-normal tabular-nums text-slate-600">{horaNaClinica(c.startsAt)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-slate-900">{c.doctorName}</span>
          <span className="text-sm text-slate-600">
            <Icon name={TIPO[c.type].icone} /> {TIPO[c.type].rotulo} · {c.doctorSpecialty}
          </span>
        </span>
        <span className="hidden flex-col items-end gap-1 sm:flex">
          <Badge tom={STATUS[c.status].tom}>{c.status === 'awaiting_confirmation' ? 'Confirme sua presença' : STATUS[c.status].rotulo}</Badge>
          {c.payment?.status === 'pending' && <Badge tom="alerta">A pagar {reais(c.payment.amountCents)}</Badge>}
        </span>
        <Icon name="chevron-right" className="text-slate-400" />
      </button>
    </li>
  )
}

export function DetalheConsultaPaciente({
  c,
  endereco,
  onClose,
  onCancelar,
  onRemarcar,
  avisar,
}: {
  c: MinhaConsulta
  endereco: string | null
  onClose: () => void
  onCancelar: () => void
  onRemarcar: () => void
  avisar: (t: string) => void
}) {
  const [erro, setErro] = useState('')
  const [agora] = useState(() => Date.now())
  const { emDia } = useTermosEmDia()
  const confirmar = useConfirmar((t) => {
    avisar(t)
    onClose()
  }, setErro)
  const alteravel = podeAlterar(c, agora)
  const futura = ativa(c) && new Date(c.startsAt).getTime() > agora

  return (
    <Modal
      open
      onClose={onClose}
      title="Detalhes da consulta"
      footer={
        <>
          {alteravel && (
            <Btn variante="s" className="!text-rose-700" onClick={onCancelar}>
              Cancelar consulta
            </Btn>
          )}
          {alteravel && (
            <Btn variante="s" onClick={onRemarcar} disabled={!emDia} title={emDia ? undefined : 'Aceite os termos vigentes para remarcar'}>
              <Icon name="arrow-repeat" /> Remarcar
            </Btn>
          )}
          {c.status === 'awaiting_confirmation' && futura ? (
            <Btn carregando={confirmar.isPending} onClick={() => confirmar.mutate(c.id)}>
              <Icon name="check-lg" /> Confirmar presença
            </Btn>
          ) : (
            !alteravel && <Btn onClick={onClose}>Fechar</Btn>
          )}
        </>
      }
    >
      <Aviso>{erro}</Aviso>
      <div className="mb-4 flex items-center gap-3">
        <Avatar nome={c.doctorName} tamanho="h-12 w-12" />
        <div className="min-w-0">
          <p className="font-semibold text-slate-900">{c.doctorName}</p>
          <p className="text-sm text-slate-600">{c.doctorSpecialty}</p>
        </div>
        <span className="ml-auto">
          <Badge tom={STATUS[c.status].tom}>{STATUS[c.status].rotulo}</Badge>
        </span>
      </div>
      <dl className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
        <Linha rotulo="Quando">
          <span className="capitalize-first">{quandoPorExtenso(c)}</span>
        </Linha>
        <Linha rotulo="Tipo">
          <Icon name={TIPO[c.type].icone} /> {TIPO[c.type].rotulo}
        </Linha>
        <Linha rotulo={c.type === 'telehealth' ? 'Acesso' : 'Local'}>
          {c.type === 'telehealth' ? 'Por vídeo, pelo Telemed' : endereco || 'Endereço da clínica: confirme com a recepção'}
        </Linha>
        <Linha rotulo="Motivo">{MOTIVO[c.reason]}</Linha>
        {c.status === 'cancelled' && c.cancelReason && (
          <Linha rotulo="Cancelamento">{MOTIVO_CANCELAMENTO_PACIENTE[c.cancelReason] ?? 'Pela clínica'}</Linha>
        )}
      </dl>
      <PagamentoPaciente c={c} />
      {c.type === 'telehealth' && (
        <div className="mt-4 flex flex-wrap gap-2">
          <AcessoTeleconsulta c={c} tamanho="sm" />
        </div>
      )}
      {c.status === 'awaiting_confirmation' && futura && (
        <p className="mt-4 text-sm text-slate-600">A clínica marcou esta consulta para você. Confirme a presença para garantir o horário.</p>
      )}
      {futura && !alteravel && (
        <Aviso tom="info" className="mb-0 mt-4">
          Faltam menos de 24 h para a consulta. Para cancelar ou remarcar, fale com a recepção da clínica.
        </Aviso>
      )}
      {alteravel && !emDia && (
        <p className="mt-4 text-sm text-slate-600">Para remarcar, aceite antes a versão vigente dos termos em Privacidade e termos.</p>
      )}
    </Modal>
  )
}

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 p-3">
      <dt className="text-sm text-slate-600">{rotulo}</dt>
      <dd className="text-right font-medium text-slate-900">{children}</dd>
    </div>
  )
}

export function CancelarPaciente({ c, onClose, onCancelada }: { c: MinhaConsulta; onClose: () => void; onCancelada: () => void }) {
  const client = useQueryClient()
  const [motivo, setMotivo] = useState<MotivoCancelamento>('schedule_conflict')
  const [erro, setErro] = useState('')
  const cancelar = useMutation({
    mutationFn: () => minhaAgendaApi.cancelar(c.id, motivo),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: CHAVE_MINHAS })
      void client.invalidateQueries({ queryKey: ['meu-pagamento', c.id] })
      onCancelada()
    },
    onError: (e) => setErro(mensagemErro(e)),
  })
  return (
    <Modal
      open
      onClose={onClose}
      title="Cancelar consulta"
      sub={`${c.doctorName} · ${diaCurto(c)}, ${horaNaClinica(c.startsAt)}`}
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
      <Select id="cp-motivo" label="Por que você vai cancelar?" value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoCancelamento)}>
        {MOTIVOS_CANCELAMENTO_PACIENTE.map((m) => (
          <option key={m} value={m}>
            {MOTIVO_CANCELAMENTO_PACIENTE[m]}
          </option>
        ))}
      </Select>
      <Aviso tom="info" className="mb-0">
        O horário fica livre para outra pessoa e a clínica vê o cancelamento na agenda. O motivo não vai por e-mail.
        {c.payment?.status === 'paid' && ' O valor pago é devolvido.'}
      </Aviso>
    </Modal>
  )
}
