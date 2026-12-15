import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { ErroApi } from '../../api/cliente'
import {
  CHAVE_CONSENTIMENTO,
  CHAVE_MEUS_PEDIDOS,
  DIAS_DOWNLOAD,
  NOME_TIPO,
  PRAZO_DIAS,
  privacidadeApi,
  type Consentimento,
  type Pedido,
  type TipoPedido,
} from '../../api/privacidade'
import { CHAVE_ME, useSessao } from '../../auth/sessao'
import { Casco } from '../../components/casco/Casco'
import { Aviso, Badge, Btn, Cartao, Icon, Modal, Vazio, type Tom } from '../../components/ui'
import { dataCurta } from '../../lib/datas'

type ModalAberto = 'ler' | 'aceitar' | 'revogar' | 'copia' | 'corrigir' | 'excluir' | null

const SITUACAO: Record<Consentimento['status'], [rotulo: string, tom: Tom, icone: string]> = {
  active: ['Aceito', 'ok', 'check-circle'],
  outdated: ['Versão antiga', 'alerta', 'exclamation-triangle'],
  revoked: ['Revogado', 'perigo', 'x-circle'],
  pending: ['Pendente', 'alerta', 'exclamation-triangle'],
}

const SITUACAO_PEDIDO: Record<Pedido['status'], [rotulo: string, tom: Tom]> = {
  open: ['Em análise', 'alerta'],
  completed: ['Atendido', 'ok'],
  refused: ['Recusado', 'perigo'],
}

const PROTECAO = [
  ['shield-lock', 'CPF, telefone e dados de saúde ficam criptografados.'],
  ['clock-history', 'Cada aceite, revogação e pedido fica registrado.'],
  ['building', 'Só a sua clínica vê os seus dados.'],
] as const

/** Privacidade e termos do paciente: consentimento, histórico e pedidos do titular (spec telas-do-paciente). */
export function TelaPrivacidade() {
  const client = useQueryClient()
  const { data: me } = useSessao()
  const paciente = !!me?.roles.includes('Patient')
  const consentimento = useQuery({
    queryKey: CHAVE_CONSENTIMENTO,
    queryFn: ({ signal }) => privacidadeApi.consentimento(signal),
    enabled: paciente,
  })
  const pedidos = useQuery({
    queryKey: CHAVE_MEUS_PEDIDOS,
    queryFn: ({ signal }) => privacidadeApi.meusPedidos(signal),
    enabled: paciente,
  })
  const [modal, setModal] = useState<ModalAberto>(null)
  const [entendi, setEntendi] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [erroModal, setErroModal] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [baixando, setBaixando] = useState<string | null>(null)

  if (!me) return null
  // Só o paciente tem consentimento e pedidos do titular; a API recusaria os demais perfis.
  if (!paciente) return <Navigate to="/painel" replace />

  const c = consentimento.data
  const lista = pedidos.data ?? []
  const aberto = (t: TipoPedido) => lista.some((p) => p.type === t && p.status === 'open')

  function abrir(m: ModalAberto) {
    setErroModal('')
    setEntendi(false)
    setModal(m)
  }

  // Executa a ação do popup; 401 derruba a sessão (a rota protegida leva ao Acesso).
  async function executar(acao: () => Promise<unknown>, sucesso: string) {
    setErroModal('')
    setCarregando(true)
    try {
      await acao()
      setModal(null)
      setAviso(sucesso)
      setErro('')
      await client.invalidateQueries({ queryKey: CHAVE_CONSENTIMENTO })
      await client.invalidateQueries({ queryKey: CHAVE_MEUS_PEDIDOS })
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return client.setQueryData(CHAVE_ME, null)
      setErroModal(e instanceof ErroApi ? e.message : 'Não foi possível concluir. Tente de novo.')
      // Termos mudaram entre a leitura e o aceite: recarrega para mostrar a versão nova.
      if (e instanceof ErroApi && e.status === 409) await client.invalidateQueries({ queryKey: CHAVE_CONSENTIMENTO })
    } finally {
      setCarregando(false)
    }
  }

  async function baixar(p: Pedido) {
    setErro('')
    setBaixando(p.id)
    try {
      const { blob, nome } = await privacidadeApi.baixarCopia(p.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = nome ?? 'meus-dados-telemed.json'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return client.setQueryData(CHAVE_ME, null)
      setErro(e instanceof ErroApi ? e.message : 'Não foi possível baixar a cópia. Tente de novo.')
      if (e instanceof ErroApi && e.status === 410) await client.invalidateQueries({ queryKey: CHAVE_MEUS_PEDIDOS })
    } finally {
      setBaixando(null)
    }
  }

  const vigente = c?.currentTerms
  const rodape = (confirmar: ReactNode) => (
    <>
      <Btn variante="s" onClick={() => setModal(null)}>
        Cancelar
      </Btn>
      {confirmar}
    </>
  )

  return (
    <Casco titulo="Privacidade e termos" sub="Consentimento, histórico e seus direitos sobre os dados">
      <Aviso tom="ok">{aviso}</Aviso>
      <Aviso>{erro}</Aviso>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <Cartao
            titulo="Consentimento para uso dos seus dados"
            acao={
              c && (
                <Badge tom={SITUACAO[c.status][1]} icone={SITUACAO[c.status][2]}>
                  {SITUACAO[c.status][0]}
                </Badge>
              )
            }
          >
            {consentimento.isPending && <Carregando />}
            {consentimento.isError && <Falha mensagem={consentimento.error.message} onTentar={() => consentimento.refetch()} />}
            {c && (
              <>
                {c.status === 'active' && (
                  <p className="text-slate-700">
                    Você aceitou a versão <b>{c.acceptedVersion}</b> dos Termos e da Política de Privacidade em {dataCurta(c.acceptedAt!)}.
                  </p>
                )}
                {c.status === 'outdated' && vigente && (
                  <>
                    <Aviso tom="alerta">
                      Você aceitou a versão {c.acceptedVersion}. A versão {vigente.version} está em vigor desde {dataCurta(vigente.effectiveFrom)} e
                      precisa do seu aceite para novos agendamentos.
                    </Aviso>
                    {vigente.changes.length > 0 && (
                      <div className="mb-4 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
                        <p className="mb-2 text-sm font-semibold text-slate-900">O que mudou na versão {vigente.version}</p>
                        <ul className="space-y-1.5 text-sm text-slate-700">
                          {vigente.changes.map((m) => (
                            <li key={m} className="flex gap-2">
                              <Icon name="dot" className="mt-0.5" />
                              {m}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
                {c.status === 'revoked' && (
                  <Aviso tom="alerta">
                    Você revogou o consentimento em {dataCurta(c.revokedAt!)}. Novos agendamentos e teleconsultas ficam bloqueados até um novo aceite.
                  </Aviso>
                )}
                {c.status === 'pending' && (
                  <Aviso tom="alerta">Você ainda não aceitou os termos da clínica. Novos agendamentos ficam bloqueados até o aceite.</Aviso>
                )}
                {!vigente && <p className="text-sm text-slate-600">A clínica ainda não publicou os termos.</p>}
                {vigente && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                    <Btn variante="s" onClick={() => abrir('ler')}>
                      <Icon name="file-earmark-text" /> Ler os termos
                    </Btn>
                    {c.status === 'active' ? (
                      <Btn variante="s" className="!text-rose-700" onClick={() => abrir('revogar')}>
                        Revogar consentimento
                      </Btn>
                    ) : (
                      <Btn onClick={() => abrir('aceitar')}>
                        <Icon name="check-lg" /> Aceitar a versão {vigente.version}
                      </Btn>
                    )}
                  </div>
                )}
              </>
            )}
          </Cartao>

          <Cartao titulo="Histórico do consentimento">
            {c && c.history.length === 0 && <p className="text-sm text-slate-600">Nenhum aceite registrado.</p>}
            {c && c.history.length > 0 && (
              <ol className="relative ml-1.5 space-y-4 border-l border-slate-200 pl-5">
                {eventos(c).map((e) => (
                  <li key={e.chave} className="relative">
                    <span
                      className={`absolute -left-[27px] top-1 h-3.5 w-3.5 rounded-full ring-4 ring-white ${e.revogacao ? 'bg-rose-600' : 'bg-emerald-600'}`}
                      aria-hidden="true"
                    />
                    <p className="font-medium text-slate-900">{e.titulo}</p>
                    <p className="text-sm text-slate-600">{dataCurta(e.em)}</p>
                  </li>
                ))}
              </ol>
            )}
          </Cartao>
        </div>

        <div className="space-y-6">
          <Cartao titulo="Seus direitos sobre os dados">
            <p className="mb-4 text-sm text-slate-600">
              Os pedidos vão para a administração da sua clínica, que responde em até {PRAZO_DIAS} dias. O aviso chega por e-mail e a resposta aparece
              aqui.
            </p>
            <div className="grid gap-2">
              <Btn variante="s" className="!justify-start" disabled={aberto('copy')} onClick={() => abrir('copia')}>
                <Icon name="download" /> {aberto('copy') ? 'Pedido de cópia em análise' : 'Pedir cópia dos meus dados'}
              </Btn>
              <Btn variante="s" className="!justify-start" onClick={() => abrir('corrigir')}>
                <Icon name="pencil-square" /> Corrigir dados cadastrais
              </Btn>
              <Btn variante="s" className="!justify-start !text-rose-700" disabled={aberto('deletion')} onClick={() => abrir('excluir')}>
                <Icon name="trash" /> {aberto('deletion') ? 'Pedido de exclusão em análise' : 'Pedir exclusão da conta'}
              </Btn>
            </div>
          </Cartao>

          <Cartao titulo="Meus pedidos" corpo="p-2">
            {pedidos.isPending && <Carregando />}
            {pedidos.isError && <Falha mensagem={pedidos.error.message} onTentar={() => pedidos.refetch()} />}
            {pedidos.isSuccess && lista.length === 0 && (
              <Vazio icone="inbox" titulo="Nenhum pedido" texto="Os pedidos de cópia e de exclusão aparecem aqui, com a resposta da clínica." />
            )}
            {lista.length > 0 && (
              <ul className="divide-y divide-slate-100">
                {lista.map((p) => (
                  <li key={p.id} className="px-3 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-slate-900">{NOME_TIPO[p.type]}</p>
                      <Badge tom={SITUACAO_PEDIDO[p.status][1]}>{SITUACAO_PEDIDO[p.status][0]}</Badge>
                    </div>
                    <p className="mt-0.5 text-sm text-slate-600">
                      Pedido em {dataCurta(p.requestedAt)}
                      {p.status === 'open'
                        ? ` · resposta até ${dataCurta(p.dueAt)}`
                        : p.resolvedAt
                          ? ` · respondido em ${dataCurta(p.resolvedAt)}`
                          : ''}
                    </p>
                    {p.status === 'refused' && p.refusalReason && (
                      <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700 ring-1 ring-slate-200">
                        <span className="font-medium">Motivo da clínica:</span> {p.refusalReason}
                      </p>
                    )}
                    {p.type === 'copy' &&
                      p.status === 'completed' &&
                      (p.exportAvailable ? (
                        <Btn tamanho="sm" className="mt-2" carregando={baixando === p.id} onClick={() => baixar(p)}>
                          <Icon name="download" /> Baixar cópia
                        </Btn>
                      ) : (
                        <p className="mt-1 text-sm text-slate-600">O prazo de {DIAS_DOWNLOAD} dias para baixar terminou. Faça um novo pedido.</p>
                      ))}
                    {p.type === 'copy' && p.status === 'completed' && p.exportAvailable && (
                      <p className="mt-1 text-xs text-slate-600">Disponível até {dataCurta(p.exportAvailableUntil!)}.</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Cartao>

          <Cartao titulo="Como protegemos">
            <ul className="space-y-3 text-sm text-slate-700">
              {PROTECAO.map(([i, t]) => (
                <li key={t} className="flex gap-2.5">
                  <Icon name={i} className="mt-0.5 text-marca-700" />
                  {t}
                </li>
              ))}
            </ul>
          </Cartao>
        </div>
      </div>

      <Modal
        open={modal === 'ler'}
        onClose={() => setModal(null)}
        title="Termos e Política de Privacidade"
        footer={<Btn onClick={() => setModal(null)}>Fechar</Btn>}
      >
        <TextoTermos versao={vigente?.version} texto={vigente?.content} />
      </Modal>

      <Modal
        open={modal === 'aceitar'}
        onClose={() => setModal(null)}
        title={`Aceitar a versão ${vigente?.version ?? ''}`}
        footer={rodape(
          <Btn carregando={carregando} onClick={() => executar(() => privacidadeApi.aceitar(vigente!.version), 'Termos aceitos.')}>
            Li e aceito
          </Btn>,
        )}
      >
        <Aviso>{erroModal}</Aviso>
        <TextoTermos versao={vigente?.version} texto={vigente?.content} />
      </Modal>

      <Modal
        open={modal === 'revogar'}
        onClose={() => setModal(null)}
        title="Revogar consentimento"
        sub="Você pode aceitar de novo quando quiser."
        footer={rodape(
          <Btn
            variante="perigo"
            disabled={!entendi}
            carregando={carregando}
            onClick={() => executar(privacidadeApi.revogar, 'Consentimento revogado.')}
          >
            Revogar
          </Btn>,
        )}
      >
        <Aviso>{erroModal}</Aviso>
        <ul className="mb-4 space-y-2 text-sm text-slate-700">
          {[
            'Novos agendamentos e teleconsultas ficam bloqueados até um novo aceite.',
            'A revogação não desfaz o que foi feito antes dela.',
            'Seu prontuário continua guardado pelo prazo que a lei exige, com acesso restrito e registrado.',
            'As consultas já marcadas continuam; a clínica é avisada para falar com você.',
          ].map((t) => (
            <li key={t} className="flex gap-2">
              <Icon name="info-circle" className="mt-0.5 text-marca-700" />
              {t}
            </li>
          ))}
        </ul>
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" checked={entendi} onChange={(e) => setEntendi(e.target.checked)} className="mt-0.5 h-5 w-5 accent-marca-700" />
          <span>Entendi o que muda ao revogar.</span>
        </label>
      </Modal>

      <Modal
        open={modal === 'copia'}
        onClose={() => setModal(null)}
        title="Pedir cópia dos meus dados"
        footer={rodape(
          <Btn
            carregando={carregando}
            onClick={() => executar(() => privacidadeApi.pedir('copy'), 'Pedido de cópia registrado. O aviso chega por e-mail.')}
          >
            Enviar pedido
          </Btn>,
        )}
      >
        <Aviso>{erroModal}</Aviso>
        <p className="text-sm text-slate-700">
          A clínica prepara, em até {PRAZO_DIAS} dias, um arquivo com os dados da sua conta e do seu cadastro, seus aceites e os registros de acesso.
          O aviso chega por e-mail, e o arquivo só pode ser baixado aqui, depois do login, por {DIAS_DOWNLOAD} dias.
        </p>
      </Modal>

      <Modal
        open={modal === 'corrigir'}
        onClose={() => setModal(null)}
        title="Corrigir dados cadastrais"
        footer={<Btn onClick={() => setModal(null)}>Entendi</Btn>}
      >
        <p className="text-sm text-slate-700">
          Nome, CPF e data de nascimento são corrigidos pela recepção da sua clínica, que confere um documento. Telefone e e-mail você poderá alterar
          aqui em uma próxima versão.
        </p>
      </Modal>

      <Modal
        open={modal === 'excluir'}
        onClose={() => setModal(null)}
        title="Pedir exclusão da conta"
        footer={rodape(
          <Btn
            variante="perigo"
            carregando={carregando}
            onClick={() => executar(() => privacidadeApi.pedir('deletion'), 'Pedido de exclusão registrado. A clínica responde por e-mail.')}
          >
            Enviar pedido
          </Btn>,
        )}
      >
        <Aviso>{erroModal}</Aviso>
        <Aviso tom="alerta">O prontuário médico precisa ser guardado pelo prazo legal, mesmo depois da exclusão da conta.</Aviso>
        <p className="text-sm text-slate-700">
          A clínica responde em até {PRAZO_DIAS} dias. Com a exclusão, sua conta, seu e-mail, sua senha e seu telefone são apagados e você perde o
          acesso ao Telemed; nome, CPF, nascimento e o prontuário ficam guardados, com acesso restrito e registrado.
        </p>
        {aberto('copy') && (
          <p className="mt-3 text-sm text-slate-700">
            Seu pedido de cópia em análise é atendido antes da exclusão, para você conseguir baixar o arquivo.
          </p>
        )}
      </Modal>
    </Casco>
  )
}

/** Aceites e revogações, do mais recente para o mais antigo. */
function eventos(c: Consentimento) {
  const lista = c.history.flatMap((h, i) => [
    {
      chave: `a${i}`,
      titulo: `Aceite da versão ${h.version}`,
      em: h.grantedAt,
      revogacao: false,
    },
    ...(h.revokedAt
      ? [
          {
            chave: `r${i}`,
            titulo: 'Consentimento revogado',
            em: h.revokedAt,
            revogacao: true,
          },
        ]
      : []),
  ])
  return lista.sort((a, b) => b.em.localeCompare(a.em))
}

function TextoTermos({ versao, texto }: { versao?: string; texto?: string }) {
  return (
    <div className="space-y-3 text-sm text-slate-700">
      {versao && <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Versão {versao}</p>}
      <p className="whitespace-pre-line">{texto}</p>
    </div>
  )
}

function Carregando() {
  return (
    <p className="flex items-center gap-2 px-3 py-4 text-sm text-slate-600" role="status">
      <Icon name="arrow-repeat" className="animate-spin" /> Carregando…
    </p>
  )
}

function Falha({ mensagem, onTentar }: { mensagem: string; onTentar: () => void }) {
  return (
    <div className="px-3 py-3">
      <Aviso>{mensagem}</Aviso>
      <Btn variante="s" tamanho="sm" onClick={onTentar}>
        Tentar de novo
      </Btn>
    </div>
  )
}
