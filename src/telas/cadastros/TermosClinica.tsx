import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { CHAVE_TERMOS_ADMIN, termosApi } from '../../api/termos'
import { Aviso, Btn, Cartao, Input, Modal } from '../../components/ui'
import { dataCurta } from '../../lib/datas'
import { mensagemErro } from '../../lib/erros'
import { CarregandoBloco, FalhaBloco } from './Blocos'

const VERSAO = /^\d{1,3}(\.\d{1,3}){0,2}$/

/** Próxima versão sugerida: 1.0 vira 1.1; sem versões, 1.0. */
function proximaVersao(atual?: string) {
  if (!atual) return '1.0'
  const [maior, menor = '0'] = atual.split('.')
  return `${maior}.${Number(menor) + 1}`
}

/** Termos de Uso e Política de Privacidade da clínica (só o admin). Sem termos publicados, o paciente não cria acesso. */
export function TermosClinica() {
  const versoes = useQuery({ queryKey: CHAVE_TERMOS_ADMIN, queryFn: ({ signal }) => termosApi.publicadas(signal) })
  const [publicando, setPublicando] = useState(false)
  const [publicada, setPublicada] = useState('')
  const atual = versoes.data?.[0]

  return (
    <Cartao titulo="Termos de uso e privacidade" corpo={versoes.data ? 'p-5' : 'p-0'}>
      {versoes.isPending && <CarregandoBloco />}
      {versoes.isError && <FalhaBloco erro={versoes.error} onTentar={() => void versoes.refetch()} />}
      {versoes.data && (
        <>
          <Aviso tom="ok">{publicada ? `Versão ${publicada} publicada. Ela já vale para novos cadastros.` : ''}</Aviso>
          {atual ? (
            <p className="mb-4 text-sm text-slate-700">
              Versão vigente: <b>{atual.version}</b>, desde {dataCurta(atual.effectiveFrom)}.
            </p>
          ) : (
            <Aviso tom="alerta">A clínica ainda não publicou os termos. Sem eles, os pacientes não conseguem criar o acesso.</Aviso>
          )}
          <Btn variante={atual ? 's' : 'p'} onClick={() => setPublicando(true)}>
            {atual ? 'Publicar nova versão' : 'Publicar os termos'}
          </Btn>
          {versoes.data.length > 1 && (
            <ul className="mt-4 space-y-1 text-sm text-slate-600">
              {versoes.data.slice(1).map((v) => (
                <li key={v.version}>
                  Versão {v.version}, de {dataCurta(v.effectiveFrom)}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {publicando && (
        <PublicarTermos
          sugerida={proximaVersao(atual?.version)}
          existentes={versoes.data?.map((v) => v.version) ?? []}
          primeira={!atual}
          onClose={() => setPublicando(false)}
          onPublicada={(v) => {
            setPublicando(false)
            setPublicada(v)
          }}
        />
      )}
    </Cartao>
  )
}

function PublicarTermos({
  sugerida,
  existentes,
  primeira,
  onClose,
  onPublicada,
}: {
  sugerida: string
  existentes: string[]
  primeira: boolean
  onClose: () => void
  onPublicada: (versao: string) => void
}) {
  const client = useQueryClient()
  const [versao, setVersao] = useState(sugerida)
  const [texto, setTexto] = useState('')
  const [mudancas, setMudancas] = useState('')
  const [tentou, setTentou] = useState(false)
  const [erroApi, setErroApi] = useState('')

  const itens = mudancas
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const e = {
    versao: (!VERSAO.test(versao.trim()) && 'Use o formato 1.0 ou 1.0.1.') || (existentes.includes(versao.trim()) && 'Esta versão já foi publicada.'),
    texto: texto.trim().length < 20 && 'Cole o texto completo dos termos.',
    mudancas: (itens.length > 10 && 'Resuma em até 10 itens.') || (itens.some((i) => i.length > 300) && 'Cada item deve ter até 300 caracteres.'),
  }

  const publicar = useMutation({
    mutationFn: () => termosApi.publicar({ version: versao.trim(), content: texto.trim(), changes: itens }),
    onSuccess: async (r) => {
      await client.invalidateQueries({ queryKey: CHAVE_TERMOS_ADMIN })
      onPublicada(r.version)
    },
    onError: (err) => setErroApi(mensagemErro(err)),
  })

  function enviar(ev: FormEvent) {
    ev.preventDefault()
    setTentou(true)
    setErroApi('')
    if (!Object.values(e).some(Boolean)) publicar.mutate()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={primeira ? 'Publicar os termos' : 'Publicar nova versão'}
      sub="Termos de Uso e Política de Privacidade da clínica"
      largura="720px"
      footer={
        <>
          <Btn variante="s" onClick={onClose}>
            Cancelar
          </Btn>
          <Btn type="submit" form="form-termos" carregando={publicar.isPending}>
            Publicar
          </Btn>
        </>
      }
    >
      <form id="form-termos" noValidate onSubmit={enviar}>
        <Aviso>{erroApi}</Aviso>
        <Aviso tom="info">
          {primeira
            ? 'A versão passa a valer na hora e é a que o paciente aceita ao criar o acesso. Use o texto aprovado pela clínica.'
            : 'A versão passa a valer na hora. Quem aceitou a anterior precisa aceitar de novo na próxima vez que entrar.'}
        </Aviso>
        <Input
          id="tm-versao"
          label="Versão"
          value={versao}
          onChange={(ev) => setVersao(ev.target.value)}
          erro={tentou && e.versao}
          wrap="mb-4 max-w-40"
        />
        <AreaTexto id="tm-texto" label="Texto dos termos" linhas={10} valor={texto} onChange={setTexto} erro={tentou && e.texto} />
        {!primeira && (
          <AreaTexto
            id="tm-mudancas"
            label="O que mudou (opcional)"
            ajuda="Um item por linha, até 10. Aparece para o paciente antes de aceitar de novo."
            linhas={3}
            valor={mudancas}
            onChange={setMudancas}
            erro={tentou && e.mudancas}
          />
        )}
      </form>
    </Modal>
  )
}

function AreaTexto({
  id,
  label,
  ajuda,
  linhas,
  valor,
  onChange,
  erro,
}: {
  id: string
  label: string
  ajuda?: string
  linhas: number
  valor: string
  onChange: (v: string) => void
  erro: string | false
}) {
  const descricao = erro ? `${id}-e` : ajuda ? `${id}-a` : undefined
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-800">
        {label}
      </label>
      <textarea
        id={id}
        rows={linhas}
        value={valor}
        onChange={(ev) => onChange(ev.target.value)}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descricao}
        className={`w-full rounded-lg border bg-white p-3 text-base text-slate-900 outline-none focus:border-marca-700 focus:ring-4 focus:ring-marca-700/15 ${erro ? 'border-rose-500' : 'border-slate-300'}`}
      />
      {ajuda && !erro && (
        <p id={`${id}-a`} className="mt-1 text-xs text-slate-600">
          {ajuda}
        </p>
      )}
      {erro && (
        <p id={`${id}-e`} className="mt-1 text-sm text-rose-700">
          {erro}
        </p>
      )}
    </div>
  )
}
