import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router-dom'
import { ErroApi } from '../../api/cliente'
import { CAMPOS_RESUMO, chaveProntuario, prontuarioApi, type CamposResumo, type Evolucao, type Prontuario } from '../../api/prontuario'
import { TIPO } from '../../api/agenda'
import { useSessao } from '../../auth/sessao'
import { Casco } from '../../components/casco/Casco'
import { AreaTexto, Aviso, Avatar, Badge, Btn, Cartao, Icon, Modal, Vazio } from '../../components/ui'
import { dataCurta, dataIso, idade } from '../../lib/datas'
import { mensagemErro } from '../../lib/erros'
import { diaNaClinica, horaNaClinica, rotuloDia } from '../../lib/horario'
import { CarregandoBloco, FalhaBloco } from '../cadastros/Blocos'
import { chaveDocumentosPaciente, documentosApi, pdfDoMedico } from '../../api/documentos'
import { BaixarPdf, DocumentosConsulta, LinhaDocumento } from './Documentos'
import { CamposLeitura, EditorEvolucao } from './EditorEvolucao'

/** Prontuário do paciente (spec prontuario): só para médicos com vínculo; a API nega os demais. */
export function TelaProntuario() {
  const { pacienteId = '' } = useParams()
  const [busca, setBusca] = useSearchParams()
  const consulta = busca.get('consulta')
  // Volta da assinatura no PSC (?assinatura=ok|falhou): guarda o resultado e limpa o endereço, para o aviso não voltar no recarregar.
  const [assinatura] = useState(() => busca.get('assinatura'))
  useEffect(() => {
    if (!busca.has('assinatura')) return
    setBusca(
      (p) => {
        p.delete('assinatura')
        p.delete('documento')
        return p
      },
      { replace: true },
    )
  }, [busca, setBusca])
  const { data: me } = useSessao()
  if (!me) return null
  if (!me.roles.includes('Doctor')) return <Navigate to="/painel" replace />
  return (
    <Casco titulo="Prontuário" sub="Acesso restrito aos médicos que atendem o paciente; cada leitura fica registrada">
      <Conteudo key={pacienteId} pacienteId={pacienteId} consulta={consulta} assinatura={assinatura} />
    </Casco>
  )
}

function Conteudo({ pacienteId, consulta, assinatura }: { pacienteId: string; consulta: string | null; assinatura: string | null }) {
  const client = useQueryClient()
  const [resumo, setResumo] = useState(false)
  const [adendo, setAdendo] = useState<Evolucao | null>(null)
  const [rascunho, setRascunho] = useState<Evolucao | null>(null)
  const [aviso, setAviso] = useState(assinatura === 'ok' ? 'Documento assinado. O paciente já pode baixá-lo na conta, em Meus documentos.' : '')
  const pront = useQuery({
    queryKey: chaveProntuario(pacienteId),
    queryFn: ({ signal }) => prontuarioApi.prontuario(pacienteId, signal),
    staleTime: 60_000,
  })
  const documentos = useQuery({
    queryKey: chaveDocumentosPaciente(pacienteId),
    queryFn: ({ signal }) => documentosApi.doPaciente(pacienteId, signal),
    enabled: pront.isSuccess,
  })
  const recarregar = () => void client.invalidateQueries({ queryKey: chaveProntuario(pacienteId) })
  const recarregarDocumentos = () => void client.invalidateQueries({ queryKey: chaveDocumentosPaciente(pacienteId) })

  if (pront.isPending) return <CarregandoBloco />
  if (pront.isError) {
    return pront.error instanceof ErroApi && pront.error.status === 404 ? (
      <Cartao>
        <Vazio
          icone="shield-lock"
          titulo="Prontuário indisponível"
          texto="Só os médicos que atendem o paciente (consulta realizada ou marcada) podem abrir o prontuário dele."
        />
      </Cartao>
    ) : (
      <FalhaBloco erro={pront.error} onTentar={() => void pront.refetch()} />
    )
  }
  const p = pront.data
  const s = p.summary

  return (
    <>
      <Aviso tom="ok">{aviso}</Aviso>
      {assinatura === 'falhou' && (
        <Aviso tom="alerta">
          A assinatura não foi concluída. O documento continua aguardando assinatura: use “Assinar” para tentar de novo ou “Descartar”.
        </Aviso>
      )}
      <div className="mb-6 flex flex-wrap items-center gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5">
        <Avatar nome={p.patientName} tamanho="h-14 w-14" />
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold text-slate-900 [overflow-wrap:anywhere]">{p.patientName}</h2>
          <p className="text-sm text-slate-600">
            {idade(p.birthDate)} anos · nascimento em {dataIso(p.birthDate)}
          </p>
        </div>
        {s?.allergies ? (
          <Badge tom="perigo" icone="exclamation-triangle">
            Alergias: {resumir(s.allergies)}
          </Badge>
        ) : (
          <Badge tom="neutro">Sem alergias registradas</Badge>
        )}
      </div>

      {consulta && (
        <Cartao titulo="Evolução desta consulta" className="mb-6">
          <EditorEvolucao consultaId={consulta} aoMudar={recarregar} />
        </Cartao>
      )}

      {consulta && (
        <Cartao titulo="Documentos da consulta" className="mb-6">
          <DocumentosConsulta consultaId={consulta} aoMudar={recarregarDocumentos} />
        </Cartao>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Cartao titulo="Evoluções" acao={<Badge tom="neutro">{p.notes.length}</Badge>}>
          {p.notes.length === 0 ? (
            <Vazio icone="journal-medical" titulo="Nenhuma evolução ainda" texto="As evoluções finalizadas das consultas aparecem aqui." />
          ) : (
            <ol className="space-y-4" aria-label="Evoluções, da mais recente para a mais antiga">
              {p.notes.map((e) => (
                <ItemEvolucao key={e.id} e={e} onAdendo={() => setAdendo(e)} onRascunho={() => setRascunho(e)} />
              ))}
            </ol>
          )}
        </Cartao>

        <div className="space-y-6">
          <Cartao
            titulo="Resumo clínico"
            acao={
              <Btn variante="s" tamanho="sm" onClick={() => setResumo(true)}>
                <Icon name="pencil" /> Atualizar
              </Btn>
            }
          >
            <dl className="space-y-3">
              {CAMPOS_RESUMO.map(([k, rotulo]) => (
                <div key={k}>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">{rotulo}</dt>
                  <dd
                    className={`mt-0.5 whitespace-pre-wrap text-sm [overflow-wrap:anywhere] ${k === 'allergies' && s?.[k] ? 'font-semibold text-rose-800' : 'text-slate-900'}`}
                  >
                    {s?.[k] || <span className="text-slate-500">Não informado</span>}
                  </dd>
                </div>
              ))}
            </dl>
            {s && (
              <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                Atualizado por {s.doctorName} em {dataCurta(s.updatedAt)}, às {horaNaClinica(s.updatedAt)}
              </p>
            )}
          </Cartao>

          <Cartao titulo="Documentos emitidos" acao={documentos.data && <Badge tom="neutro">{documentos.data.length}</Badge>}>
            {documentos.isPending && <CarregandoBloco />}
            {documentos.isError && <FalhaBloco erro={documentos.error} onTentar={() => void documentos.refetch()} />}
            {documentos.isSuccess &&
              (documentos.data.length === 0 ? (
                <p className="text-sm text-slate-600">Nenhuma receita, atestado ou pedido de exames assinado.</p>
              ) : (
                <ul className="space-y-3" aria-label="Documentos emitidos">
                  {documentos.data.map((d) => (
                    <LinhaDocumento key={d.id} d={d} mostrarMedico acoes={<BaixarPdf href={pdfDoMedico(d.id)} />} />
                  ))}
                </ul>
              ))}
          </Cartao>
        </div>
      </div>

      {resumo && (
        <EditarResumo
          p={p}
          onClose={() => setResumo(false)}
          onSalvo={() => {
            setResumo(false)
            setAviso('Resumo clínico atualizado.')
            recarregar()
          }}
        />
      )}
      {adendo && (
        <NovoAdendo
          e={adendo}
          onClose={() => setAdendo(null)}
          onSalvo={() => {
            setAdendo(null)
            setAviso('Adendo incluído.')
            recarregar()
          }}
        />
      )}
      {rascunho && (
        <Modal open onClose={() => setRascunho(null)} title="Rascunho da evolução" sub={quando(rascunho)} largura="860px">
          <EditorEvolucao consultaId={rascunho.appointmentId} aoMudar={recarregar} />
        </Modal>
      )}
    </>
  )
}

const quando = (e: Evolucao) =>
  `${rotuloDia(diaNaClinica(e.appointmentStartsAt), { day: 'numeric', month: 'long', year: 'numeric' })} · ${horaNaClinica(e.appointmentStartsAt)}`

const resumir = (t: string) => (t.length > 60 ? `${t.slice(0, 57)}…` : t)

function ItemEvolucao({ e, onAdendo, onRascunho }: { e: Evolucao; onAdendo: () => void; onRascunho: () => void }) {
  const rascunho = e.status === 'draft'
  return (
    <li className={`rounded-xl p-4 ring-1 ${rascunho ? 'bg-amber-50/60 ring-amber-200' : 'bg-white ring-slate-200'}`}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="font-semibold text-slate-900">
          <span className="capitalize-first">{quando(e)}</span>
        </p>
        <span className="text-sm text-slate-600">
          <Icon name={TIPO[e.appointmentType].icone} /> {TIPO[e.appointmentType].rotulo} · {e.mine ? 'Você' : e.doctorName}
        </span>
        <span className="ml-auto">
          {rascunho ? (
            <Badge tom="alerta" icone="pencil">
              Rascunho seu
            </Badge>
          ) : (
            <Badge tom="ok" icone="check2-circle">
              Finalizada
            </Badge>
          )}
        </span>
      </div>
      <CamposLeitura e={e} />
      {e.addenda.length > 0 && (
        <ul className="mt-3 space-y-2" aria-label="Adendos">
          {e.addenda.map((a) => (
            <li key={a.id} className="rounded-lg border-l-4 border-marca-700 bg-marca-50 p-3 text-sm">
              <p className="text-xs font-semibold text-marca-900">
                Adendo · {a.doctorName} · {dataCurta(a.createdAt)}, {horaNaClinica(a.createdAt)}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-slate-900 [overflow-wrap:anywhere]">{a.text}</p>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3">
        {rascunho ? (
          <Btn variante="s" tamanho="sm" onClick={onRascunho}>
            <Icon name="pencil" /> Continuar rascunho
          </Btn>
        ) : (
          <Btn variante="s" tamanho="sm" onClick={onAdendo}>
            <Icon name="plus-lg" /> Adicionar adendo
          </Btn>
        )}
      </div>
    </li>
  )
}

function EditarResumo({ p, onClose, onSalvo }: { p: Prontuario; onClose: () => void; onSalvo: () => void }) {
  const [campos, setCampos] = useState<CamposResumo>({
    allergies: p.summary?.allergies ?? '',
    medications: p.summary?.medications ?? '',
    problems: p.summary?.problems ?? '',
    history: p.summary?.history ?? '',
  })
  const [erro, setErro] = useState('')
  const salvar = useMutation({
    mutationFn: () => prontuarioApi.salvarResumo(p.patientId, campos),
    onSuccess: onSalvo,
    onError: (e) => setErro(mensagemErro(e)),
  })
  return (
    <Modal
      open
      onClose={onClose}
      title="Atualizar resumo clínico"
      sub={p.patientName}
      largura="680px"
      footer={
        <>
          <Btn variante="s" onClick={onClose}>
            Cancelar
          </Btn>
          <Btn carregando={salvar.isPending} onClick={() => salvar.mutate()}>
            Salvar
          </Btn>
        </>
      }
    >
      <Aviso>{erro}</Aviso>
      {CAMPOS_RESUMO.map(([k, rotulo]) => (
        <AreaTexto
          key={k}
          id={`resumo-${k}`}
          label={rotulo}
          rows={3}
          maxLength={10000}
          value={campos[k] ?? ''}
          onChange={(e) => setCampos({ ...campos, [k]: e.target.value })}
        />
      ))}
      <p className="text-xs text-slate-600">A versão anterior fica guardada. O resumo é visto pelos médicos que atendem o paciente.</p>
    </Modal>
  )
}

function NovoAdendo({ e, onClose, onSalvo }: { e: Evolucao; onClose: () => void; onSalvo: () => void }) {
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState('')
  const salvar = useMutation({
    mutationFn: () => prontuarioApi.adendo(e.id, texto),
    onSuccess: onSalvo,
    onError: (x) => setErro(mensagemErro(x)),
  })
  return (
    <Modal
      open
      onClose={onClose}
      title="Adicionar adendo"
      sub={`Evolução de ${quando(e)}`}
      footer={
        <>
          <Btn variante="s" onClick={onClose}>
            Cancelar
          </Btn>
          <Btn carregando={salvar.isPending} disabled={!texto.trim()} onClick={() => salvar.mutate()}>
            Incluir adendo
          </Btn>
        </>
      }
    >
      <Aviso>{erro}</Aviso>
      <AreaTexto id="adendo-texto" label="Adendo" rows={5} maxLength={10000} value={texto} onChange={(x) => setTexto(x.target.value)} />
      <p className="text-xs text-slate-600">O adendo fica com a sua assinatura e a data, e não pode ser alterado nem apagado.</p>
    </Modal>
  )
}
