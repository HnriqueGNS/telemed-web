import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import {
  SITUACAO_DOCUMENTO,
  TIPO_DOCUMENTO,
  chaveDocumentosConsulta,
  documentosApi,
  pdfDoMedico,
  resumoDocumento,
  type ConteudoDocumento,
  type Documento,
  type ItemReceita,
  type TipoDocumento,
} from '../../api/documentos'
import { AreaTexto, Aviso, Badge, Btn, Icon, Input, Modal, Select, Vazio } from '../../components/ui'
import { dataCurta } from '../../lib/datas'
import { mensagemErro } from '../../lib/erros'
import { hojeNaClinica, horaNaClinica } from '../../lib/horario'
import { sairPara } from '../../lib/navegacao'
import { CarregandoBloco, FalhaBloco } from '../cadastros/Blocos'

const MAX_ITENS = 20
const MAX_EXAMES = 30

/**
 * Documentos da consulta (spec documentos): emitir receita, atestado ou pedido de exames, assinar pelo certificado em
 * nuvem do médico, baixar e cancelar. A assinatura acontece fora do Telemed, na página do PSC.
 */
export function DocumentosConsulta({ consultaId, aoMudar }: { consultaId: string; aoMudar?: () => void }) {
  const client = useQueryClient()
  const [novo, setNovo] = useState<TipoDocumento | null>(null)
  const [descartar, setDescartar] = useState<Documento | null>(null)
  const [cancelar, setCancelar] = useState<Documento | null>(null)
  const [erro, setErro] = useState('')
  const docs = useQuery({ queryKey: chaveDocumentosConsulta(consultaId), queryFn: ({ signal }) => documentosApi.daConsulta(consultaId, signal) })
  const recarregar = () => {
    void client.invalidateQueries({ queryKey: chaveDocumentosConsulta(consultaId) })
    aoMudar?.()
  }
  const assinar = useMutation({
    mutationFn: (d: Documento) => documentosApi.assinar(d.id),
    onSuccess: (r) => sairPara(r.authorizeUrl),
    onError: (e) => setErro(mensagemErro(e)),
  })

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(TIPO_DOCUMENTO) as TipoDocumento[]).map((t) => (
          <Btn key={t} variante="s" tamanho="sm" onClick={() => setNovo(t)}>
            <Icon name={TIPO_DOCUMENTO[t].icone} /> {TIPO_DOCUMENTO[t].rotulo}
          </Btn>
        ))}
      </div>
      <Aviso>{erro}</Aviso>
      {docs.isPending && <CarregandoBloco />}
      {docs.isError && <FalhaBloco erro={docs.error} onTentar={() => void docs.refetch()} />}
      {docs.isSuccess &&
        (docs.data.length === 0 ? (
          <Vazio
            icone="file-earmark-medical"
            titulo="Nenhum documento nesta consulta"
            texto="Receitas, atestados e pedidos de exames emitidos aqui aparecem nesta lista."
          />
        ) : (
          <ul className="space-y-3" aria-label="Documentos da consulta">
            {docs.data.map((d) => (
              <LinhaDocumento
                key={d.id}
                d={d}
                acoes={
                  d.status === 'pending' ? (
                    <>
                      <Btn tamanho="sm" carregando={assinar.isPending && assinar.variables?.id === d.id} onClick={() => assinar.mutate(d)}>
                        <Icon name="pen" /> Assinar
                      </Btn>
                      <Btn variante="fantasma" tamanho="sm" onClick={() => setDescartar(d)}>
                        Descartar
                      </Btn>
                    </>
                  ) : (
                    <>
                      <BaixarPdf href={pdfDoMedico(d.id)} />
                      {d.status === 'signed' && d.mine && (
                        <Btn variante="fantasma" tamanho="sm" onClick={() => setCancelar(d)}>
                          Cancelar…
                        </Btn>
                      )}
                    </>
                  )
                }
              />
            ))}
          </ul>
        ))}

      {novo && <NovoDocumento consultaId={consultaId} tipo={novo} onClose={() => setNovo(null)} />}
      {descartar && (
        <Descartar
          d={descartar}
          onClose={() => setDescartar(null)}
          onFeito={() => {
            setDescartar(null)
            recarregar()
          }}
        />
      )}
      {cancelar && (
        <Cancelar
          d={cancelar}
          onClose={() => setCancelar(null)}
          onFeito={() => {
            setCancelar(null)
            recarregar()
          }}
        />
      )}
    </>
  )
}

export function BaixarPdf({ href }: { href: string }) {
  return (
    <a
      href={href}
      download
      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-sm font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700"
    >
      <Icon name="download" /> Baixar PDF
    </a>
  )
}

const quandoDocumento = (instante: string) => `${dataCurta(instante)}, ${horaNaClinica(instante)}`

/** Linha de um documento: tipo, situação, resumo do conteúdo e as ações. */
export function LinhaDocumento({ d, acoes, mostrarMedico }: { d: Documento; acoes?: ReactNode; mostrarMedico?: boolean }) {
  const tipo = TIPO_DOCUMENTO[d.type]
  const situacao = SITUACAO_DOCUMENTO[d.status]
  return (
    <li className="rounded-xl p-4 ring-1 ring-slate-200">
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-marca-50 text-marca-700" aria-hidden="true">
          <Icon name={tipo.icone} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-slate-900">{tipo.rotulo}</p>
          <p className="text-sm text-slate-600 [overflow-wrap:anywhere]">{resumoDocumento(d.content)}</p>
          <p className="mt-1 text-xs text-slate-600">
            {d.signedAt ? `Assinado em ${quandoDocumento(d.signedAt)}` : `Criado em ${quandoDocumento(d.createdAt)}`}
            {mostrarMedico && ` · ${d.mine ? 'Você' : d.doctorName}`}
            {d.verificationCode && ` · código ${d.verificationCode}`}
          </p>
          {d.status === 'cancelled' && d.cancelReason && (
            <p className="mt-1 text-xs text-rose-800 [overflow-wrap:anywhere]">Cancelado: {d.cancelReason}</p>
          )}
          {d.testSignature && <p className="mt-1 text-xs font-semibold text-amber-800">Assinatura de teste, sem valor legal.</p>}
        </div>
        <Badge tom={situacao.tom} icone={situacao.icone}>
          {situacao.rotulo}
        </Badge>
      </div>
      {acoes && <div className="mt-3 flex flex-wrap gap-2">{acoes}</div>}
    </li>
  )
}

const TITULO_NOVO: Record<TipoDocumento, string> = {
  prescription: 'Nova receita',
  certificate: 'Novo atestado',
  exam_request: 'Novo pedido de exames',
}

/** Formulário do documento em popup. "Assinar e emitir" cria o documento e leva à página do certificado em nuvem. */
function NovoDocumento({ consultaId, tipo, onClose }: { consultaId: string; tipo: TipoDocumento; onClose: () => void }) {
  const [itens, setItens] = useState<ItemReceita[]>([{ medication: '', dosage: '', quantity: '' }])
  const [orientacoes, setOrientacoes] = useState('')
  const [modalidade, setModalidade] = useState<'absence' | 'attendance'>('absence')
  const [dias, setDias] = useState('1')
  const [inicio, setInicio] = useState(() => hojeNaClinica())
  const [cid, setCid] = useState('')
  const [cidAutorizado, setCidAutorizado] = useState(false)
  const [observacoes, setObservacoes] = useState('')
  const [exames, setExames] = useState<string[]>([''])
  const [indicacao, setIndicacao] = useState('')
  const [erro, setErro] = useState('')

  const corpo = (): ConteudoDocumento => ({
    type: tipo,
    prescription: tipo === 'prescription' ? { items: itens, notes: orientacoes || null } : null,
    certificate:
      tipo === 'certificate'
        ? {
            kind: modalidade,
            days: modalidade === 'absence' ? Number(dias) : null,
            startDate: modalidade === 'absence' ? inicio : null,
            cid10: cid.trim() || null,
            cidAuthorized: cidAutorizado,
            notes: observacoes || null,
          }
        : null,
    examRequest: tipo === 'exam_request' ? { exams: exames, clinicalIndication: indicacao || null } : null,
  })

  const emitir = useMutation({
    mutationFn: () => documentosApi.criar(consultaId, corpo()),
    onSuccess: (r) => sairPara(r.authorizeUrl),
    onError: (e) => setErro(mensagemErro(e)),
  })

  const mudarItem = (i: number, campo: keyof ItemReceita, valor: string) => setItens(itens.map((x, j) => (j === i ? { ...x, [campo]: valor } : x)))

  return (
    <Modal
      open
      onClose={onClose}
      title={TITULO_NOVO[tipo]}
      sub="Depois de emitido, o documento não muda: para corrigir, cancele e emita outro."
      largura="720px"
      footer={
        <>
          <Btn variante="s" onClick={onClose}>
            Cancelar
          </Btn>
          <Btn carregando={emitir.isPending || emitir.isSuccess} onClick={() => emitir.mutate()}>
            <Icon name="pen" /> Assinar e emitir
          </Btn>
        </>
      }
    >
      <Aviso>{erro}</Aviso>
      {tipo === 'prescription' && (
        <>
          <ol className="mb-4 space-y-4" aria-label="Medicamentos">
            {itens.map((item, i) => (
              <li key={i} className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-700">Medicamento {i + 1}</span>
                  {itens.length > 1 && (
                    <Btn
                      variante="fantasma"
                      tamanho="sm"
                      onClick={() => setItens(itens.filter((_, j) => j !== i))}
                      aria-label={`Remover medicamento ${i + 1}`}
                    >
                      <Icon name="trash" /> Remover
                    </Btn>
                  )}
                </div>
                <div className="grid gap-x-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                  <Input
                    id={`med-${i}`}
                    label="Medicamento e concentração"
                    maxLength={200}
                    value={item.medication}
                    onChange={(e) => mudarItem(i, 'medication', e.target.value)}
                    wrap="mb-3"
                  />
                  <Input
                    id={`qtd-${i}`}
                    label="Quantidade"
                    maxLength={100}
                    value={item.quantity}
                    onChange={(e) => mudarItem(i, 'quantity', e.target.value)}
                    wrap="mb-3"
                  />
                </div>
                <AreaTexto
                  id={`pos-${i}`}
                  label="Posologia"
                  rows={2}
                  maxLength={500}
                  value={item.dosage}
                  onChange={(e) => mudarItem(i, 'dosage', e.target.value)}
                  wrap=""
                />
              </li>
            ))}
          </ol>
          <Btn
            variante="s"
            tamanho="sm"
            className="mb-4"
            disabled={itens.length >= MAX_ITENS}
            onClick={() => setItens([...itens, { medication: '', dosage: '', quantity: '' }])}
          >
            <Icon name="plus-lg" /> Adicionar medicamento
          </Btn>
          <AreaTexto
            id="orientacoes"
            label="Orientações (opcional)"
            rows={3}
            maxLength={2000}
            value={orientacoes}
            onChange={(e) => setOrientacoes(e.target.value)}
          />
          <p className="text-xs text-slate-600">
            Só medicamentos sem controle especial. Receitas de controle especial ainda não são emitidas pelo Telemed.
          </p>
        </>
      )}

      {tipo === 'certificate' && (
        <>
          <Select
            id="modalidade"
            label="Tipo de atestado"
            value={modalidade}
            onChange={(e) => setModalidade(e.target.value as 'absence' | 'attendance')}
          >
            <option value="absence">Afastamento</option>
            <option value="attendance">Comparecimento à consulta</option>
          </Select>
          {modalidade === 'absence' ? (
            <div className="grid gap-x-3 sm:grid-cols-2">
              <Input id="dias" label="Dias de afastamento" type="number" min={1} max={365} value={dias} onChange={(e) => setDias(e.target.value)} />
              <Input id="inicio" label="A partir de" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
            </div>
          ) : (
            <p className="mb-4 text-sm text-slate-600">O atestado traz a data e o horário da consulta.</p>
          )}
          <Input
            id="cid-atestado"
            label="CID-10 (opcional)"
            placeholder="Ex.: J06.9"
            maxLength={10}
            value={cid}
            onChange={(e) => {
              setCid(e.target.value)
              if (!e.target.value.trim()) setCidAutorizado(false)
            }}
          />
          <label className={`mb-4 flex items-start gap-2 text-sm ${cid.trim() ? 'text-slate-800' : 'text-slate-500'}`}>
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-marca-700"
              disabled={!cid.trim()}
              checked={cidAutorizado}
              onChange={(e) => setCidAutorizado(e.target.checked)}
            />
            O paciente autorizou incluir o CID-10 no atestado.
          </label>
          <AreaTexto
            id="observacoes"
            label="Observações (opcional)"
            rows={3}
            maxLength={2000}
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
          />
        </>
      )}

      {tipo === 'exam_request' && (
        <>
          <ol className="mb-3 space-y-2" aria-label="Exames">
            {exames.map((ex, i) => (
              <li key={i} className="flex items-end gap-2">
                <Input
                  id={`exame-${i}`}
                  label={`Exame ${i + 1}`}
                  maxLength={200}
                  value={ex}
                  onChange={(e) => setExames(exames.map((x, j) => (j === i ? e.target.value : x)))}
                  wrap="mb-0 flex-1"
                />
                {exames.length > 1 && (
                  <Btn
                    variante="fantasma"
                    tamanho="sm"
                    className="mb-1"
                    onClick={() => setExames(exames.filter((_, j) => j !== i))}
                    aria-label={`Remover exame ${i + 1}`}
                  >
                    <Icon name="trash" />
                  </Btn>
                )}
              </li>
            ))}
          </ol>
          <Btn variante="s" tamanho="sm" className="mb-4" disabled={exames.length >= MAX_EXAMES} onClick={() => setExames([...exames, ''])}>
            <Icon name="plus-lg" /> Adicionar exame
          </Btn>
          <AreaTexto
            id="indicacao"
            label="Indicação clínica (opcional)"
            rows={3}
            maxLength={2000}
            value={indicacao}
            onChange={(e) => setIndicacao(e.target.value)}
          />
        </>
      )}

      <p className="flex items-start gap-2 rounded-xl bg-marca-50 p-3 text-sm text-marca-900">
        <Icon name="shield-lock" className="mt-0.5" />
        Ao emitir, você vai para a página do seu certificado digital em nuvem para autorizar a assinatura. Depois volta para cá.
      </p>
    </Modal>
  )
}

function Descartar({ d, onClose, onFeito }: { d: Documento; onClose: () => void; onFeito: () => void }) {
  const [erro, setErro] = useState('')
  const descartar = useMutation({ mutationFn: () => documentosApi.descartar(d.id), onSuccess: onFeito, onError: (e) => setErro(mensagemErro(e)) })
  return (
    <Modal
      open
      onClose={onClose}
      title={`Descartar ${TIPO_DOCUMENTO[d.type].rotulo.toLowerCase()}?`}
      footer={
        <>
          <Btn variante="s" onClick={onClose}>
            Voltar
          </Btn>
          <Btn variante="perigo" carregando={descartar.isPending} onClick={() => descartar.mutate()}>
            Descartar
          </Btn>
        </>
      }
    >
      <Aviso>{erro}</Aviso>
      <p className="text-sm text-slate-700">O documento ainda não foi assinado e será apagado. O paciente não chegou a recebê-lo.</p>
    </Modal>
  )
}

function Cancelar({ d, onClose, onFeito }: { d: Documento; onClose: () => void; onFeito: () => void }) {
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')
  const cancelar = useMutation({
    mutationFn: () => documentosApi.cancelar(d.id, motivo),
    onSuccess: onFeito,
    onError: (e) => setErro(mensagemErro(e)),
  })
  return (
    <Modal
      open
      onClose={onClose}
      title={`Cancelar ${TIPO_DOCUMENTO[d.type].rotulo.toLowerCase()}?`}
      sub={d.verificationCode ? `Código ${d.verificationCode}` : undefined}
      footer={
        <>
          <Btn variante="s" onClick={onClose}>
            Voltar
          </Btn>
          <Btn variante="perigo" carregando={cancelar.isPending} disabled={!motivo.trim()} onClick={() => cancelar.mutate()}>
            Cancelar documento
          </Btn>
        </>
      }
    >
      <Aviso>{erro}</Aviso>
      <AreaTexto id="motivo-cancelamento" label="Motivo" rows={3} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <p className="text-xs text-slate-600">
        O PDF continua guardado, mas a verificação pelo código passa a mostrar que o documento foi cancelado. O paciente vê o cancelamento na conta.
      </p>
    </Modal>
  )
}
