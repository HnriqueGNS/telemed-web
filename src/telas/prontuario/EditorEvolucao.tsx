import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { CAMPOS_SOAP, chaveEvolucao, prontuarioApi, type CamposEvolucao, type Evolucao } from '../../api/prontuario'
import { AreaTexto, Aviso, Badge, Btn, Icon, Input, Modal } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { CarregandoBloco, FalhaBloco } from '../cadastros/Blocos'
import { horaNaClinica } from '../../lib/horario'

const VAZIO: CamposEvolucao = { subjective: null, objective: null, assessment: null, plan: null, cid10: null }

/**
 * Evolução SOAP da consulta, para o médico dela (spec prontuario). Salva como rascunho e finaliza;
 * finalizada, fica só para leitura (correções viram adendos no prontuário).
 */
export function EditorEvolucao({ consultaId, aoMudar }: { consultaId: string; aoMudar?: () => void }) {
  const evolucao = useQuery({ queryKey: chaveEvolucao(consultaId), queryFn: ({ signal }) => prontuarioApi.evolucao(consultaId, signal) })
  if (evolucao.isPending) return <CarregandoBloco />
  if (evolucao.isError) return <FalhaBloco erro={evolucao.error} onTentar={() => void evolucao.refetch()} />
  const atual = evolucao.data
  if (atual?.status === 'final') return <EvolucaoFinalizada e={atual} />
  return <Formulario key={atual?.id ?? 'nova'} consultaId={consultaId} atual={atual} aoMudar={aoMudar} />
}

function Formulario({ consultaId, atual, aoMudar }: { consultaId: string; atual: Evolucao | null; aoMudar?: () => void }) {
  const client = useQueryClient()
  const [campos, setCampos] = useState<CamposEvolucao>(() => (atual ? pick(atual) : VAZIO))
  const [salvoEm, setSalvoEm] = useState(atual?.updatedAt ?? null)
  const [erro, setErro] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const alterado = JSON.stringify(normalizar(campos)) !== JSON.stringify(normalizar(atual ? pick(atual) : VAZIO))
  const algumCampo = CAMPOS_SOAP.some(([k]) => campos[k]?.trim())

  const salvar = useMutation({
    mutationFn: () => prontuarioApi.salvarEvolucao(consultaId, normalizar(campos)),
    onSuccess: (e) => {
      setErro('')
      setSalvoEm(e.updatedAt)
      client.setQueryData(chaveEvolucao(consultaId), e)
      aoMudar?.()
    },
    onError: (e) => setErro(mensagemErro(e)),
  })
  const finalizar = useMutation({
    mutationFn: async () => {
      if (alterado || !atual) await prontuarioApi.salvarEvolucao(consultaId, normalizar(campos))
      return prontuarioApi.finalizar(consultaId)
    },
    onSuccess: (e) => {
      setConfirmar(false)
      client.setQueryData(chaveEvolucao(consultaId), e)
      aoMudar?.()
    },
    onError: (e) => {
      setConfirmar(false)
      setErro(mensagemErro(e))
    },
  })

  return (
    <>
      <form
        onSubmit={(ev) => {
          ev.preventDefault()
          salvar.mutate()
        }}
      >
        <Aviso>{erro}</Aviso>
        <div className="grid gap-x-4 md:grid-cols-2">
          {CAMPOS_SOAP.map(([k, rotulo, ajuda]) => (
            <AreaTexto
              key={k}
              id={`soap-${k}-${consultaId}`}
              label={rotulo}
              placeholder={ajuda}
              rows={4}
              maxLength={10000}
              value={campos[k] ?? ''}
              onChange={(e) => setCampos({ ...campos, [k]: e.target.value })}
            />
          ))}
        </div>
        <Input
          id={`cid-${consultaId}`}
          label="CID-10 (opcional)"
          placeholder="Ex.: J06.9"
          maxLength={7}
          wrap="mb-4 max-w-48"
          className="uppercase"
          value={campos.cid10 ?? ''}
          onChange={(e) => setCampos({ ...campos, cid10: e.target.value })}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Btn type="submit" variante="s" carregando={salvar.isPending} disabled={!alterado || finalizar.isPending}>
            <Icon name="floppy" /> Salvar rascunho
          </Btn>
          <Btn type="button" disabled={!algumCampo || salvar.isPending} onClick={() => setConfirmar(true)}>
            <Icon name="check2-circle" /> Finalizar…
          </Btn>
          <span className="text-sm text-slate-600" role="status">
            {alterado ? 'Alterações não salvas' : salvoEm ? `Rascunho salvo às ${horaNaClinica(salvoEm)}` : ''}
          </span>
        </div>
        <p className="mt-3 text-xs text-slate-600">
          <Icon name="lock" /> O rascunho só você vê. Depois de finalizada, a evolução não muda: correções viram adendos.
        </p>
      </form>
      {/* Fora do form: o popup não pode enviar o formulário (regravaria a evolução já finalizada). */}
      {confirmar && (
        <Modal
          open
          onClose={() => setConfirmar(false)}
          title="Finalizar a evolução?"
          footer={
            <>
              <Btn type="button" variante="s" onClick={() => setConfirmar(false)}>
                Voltar
              </Btn>
              <Btn type="button" carregando={finalizar.isPending} onClick={() => finalizar.mutate()}>
                Finalizar
              </Btn>
            </>
          }
        >
          <p className="text-sm text-slate-700">
            A evolução entra no prontuário do paciente para os médicos que o atendem e não poderá mais ser alterada nem apagada. Para corrigir depois,
            inclua um adendo.
          </p>
        </Modal>
      )}
    </>
  )
}

/** Evolução finalizada, só para leitura. */
export function EvolucaoFinalizada({ e }: { e: Evolucao }) {
  return (
    <div>
      <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
        <Badge tom="ok" icone="check2-circle">
          Finalizada
        </Badge>
        {e.finalizedAt && `às ${horaNaClinica(e.finalizedAt)}`}
      </p>
      <CamposLeitura e={e} />
      <p className="mt-3 text-xs text-slate-600">Para corrigir, inclua um adendo no prontuário.</p>
    </div>
  )
}

export function CamposLeitura({ e }: { e: CamposEvolucao }) {
  return (
    <dl className="grid gap-3 md:grid-cols-2">
      {CAMPOS_SOAP.map(([k, rotulo]) => (
        <div key={k} className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">{rotulo}</dt>
          <dd className="mt-1 whitespace-pre-wrap text-sm text-slate-900 [overflow-wrap:anywhere]">
            {e[k] || <span className="text-slate-500">—</span>}
          </dd>
        </div>
      ))}
      {e.cid10 && (
        <div className="md:col-span-2">
          <dt className="sr-only">CID-10</dt>
          <dd>
            <Badge tom="neutro">CID-10 {e.cid10}</Badge>
          </dd>
        </div>
      )}
    </dl>
  )
}

const pick = (e: CamposEvolucao): CamposEvolucao => ({
  subjective: e.subjective,
  objective: e.objective,
  assessment: e.assessment,
  plan: e.plan,
  cid10: e.cid10,
})

/** Vazio vira null e o CID vai em maiúsculas, como a API guarda. */
function normalizar(c: CamposEvolucao): CamposEvolucao {
  const n = (v: string | null) => (v && v.trim() ? v.trim() : null)
  return {
    subjective: n(c.subjective),
    objective: n(c.objective),
    assessment: n(c.assessment),
    plan: n(c.plan),
    cid10: n(c.cid10)?.toUpperCase() ?? null,
  }
}
