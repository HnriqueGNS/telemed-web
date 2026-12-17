import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ErroApi } from '../../api/cliente'
import { TIPO_DOCUMENTO, documentosApi, type TipoDocumento, type Verificacao } from '../../api/documentos'
import { Aviso, Btn, Copiar, Icon, Input } from '../../components/ui'
import { dataCurta } from '../../lib/datas'
import { mensagemErro } from '../../lib/erros'
import { horaNaClinica } from '../../lib/horario'
import { LayoutPublico, Selo } from '../acesso/recuperacao'

const SO_CODIGO = /[^A-Za-z0-9]/g

/** Formata o que foi digitado como XXXX-XXXX-XXXX-XXXX. */
const formatar = (texto: string) =>
  texto
    .replace(SO_CODIGO, '')
    .toUpperCase()
    .slice(0, 16)
    .replace(/(.{4})(?=.)/g, '$1-')

/**
 * Verificação pública de um documento pelo código impresso ou pelo QR (spec documentos). Sem login.
 * Mostra só a situação, o médico, a clínica e o SHA-256 do PDF: nada do paciente nem do conteúdo.
 */
export function TelaValidar() {
  const { codigo = '' } = useParams()
  const navigate = useNavigate()
  const [digitado, setDigitado] = useState(formatar(codigo))
  const valido = codigo.replace(SO_CODIGO, '').length === 16
  const consulta = useQuery({
    queryKey: ['verificacao', codigo],
    queryFn: ({ signal }) => documentosApi.verificar(codigo, signal),
    enabled: valido,
    retry: false,
  })

  function conferir(e: FormEvent) {
    e.preventDefault()
    navigate(`/validar/${digitado}`)
  }

  const naoEncontrado = consulta.error instanceof ErroApi && consulta.error.status === 404
  const d = consulta.data

  return (
    <LayoutPublico>
      <h1 className="mb-1 text-2xl font-semibold text-slate-900">Conferir documento</h1>
      <p className="mb-6 text-sm text-slate-600">Digite o código impresso no rodapé da receita, do atestado ou do pedido de exames.</p>
      <form onSubmit={conferir} className="mb-6 flex items-end gap-2">
        <Input
          id="codigo"
          label="Código de verificação"
          placeholder="XXXX-XXXX-XXXX-XXXX"
          autoComplete="off"
          spellCheck={false}
          value={digitado}
          onChange={(e) => setDigitado(formatar(e.target.value))}
          wrap="mb-0 flex-1"
          className="font-mono tracking-wider"
        />
        <Btn type="submit" disabled={digitado.replace(SO_CODIGO, '').length !== 16}>
          Conferir
        </Btn>
      </form>

      {consulta.isFetching && <p className="text-sm text-slate-600">Conferindo…</p>}
      {naoEncontrado && <Aviso>Nenhum documento assinado com este código. Confira se digitou certo.</Aviso>}
      {consulta.isError && !naoEncontrado && <Aviso>{mensagemErro(consulta.error)}</Aviso>}

      {d && (
        <section aria-label="Resultado da conferência" className="rounded-2xl p-5 ring-1 ring-slate-200">
          <Selo icone={d.status === 'signed' ? 'patch-check' : 'x-octagon'} tom={d.status === 'signed' ? 'ok' : 'alerta'} />
          <h2 className="text-lg font-semibold text-slate-900">
            {titulo(d.type, d.status)}
          </h2>
          {d.status === 'cancelled' && d.cancelledAt && (
            <p className="text-sm text-rose-800">
              Cancelado em {dataCurta(d.cancelledAt)}, às {horaNaClinica(d.cancelledAt)}. Este documento não vale mais.
            </p>
          )}
          {d.testSignature && (
            <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm font-semibold text-amber-900">
              Emitido em ambiente de teste: a assinatura não tem valor legal.
            </p>
          )}
          <dl className="mt-4 space-y-2 text-sm">
            <Linha rotulo="Assinado em">
              {dataCurta(d.signedAt)}, às {horaNaClinica(d.signedAt)}
            </Linha>
            <Linha rotulo="Médico">
              {d.doctorName} · CRM {d.crm}/{d.crmState}
            </Linha>
            <Linha rotulo="Clínica">{d.clinicName}</Linha>
            <Linha rotulo="SHA-256 do PDF">
              <span className="block break-all font-mono text-xs">{d.pdfSha256}</span>
              <span className="mt-1 inline-block">
                <Copiar texto={d.pdfSha256} rotulo="Copiar SHA-256" />
              </span>
            </Linha>
          </dl>
          <p className="mt-4 text-xs text-slate-600">
            Para ter certeza de que o arquivo recebido é o mesmo, o SHA-256 dele precisa ser igual ao de cima. A assinatura digital ICP-Brasil do PDF
            pode ser conferida no validador do ITI:{' '}
            <a className="font-semibold text-marca-700 underline" href="https://validar.iti.gov.br" target="_blank" rel="noopener noreferrer">
              validar.iti.gov.br <Icon name="box-arrow-up-right" />
            </a>
          </p>
        </section>
      )}
    </LayoutPublico>
  )
}

/** Receita é feminino; atestado e pedido de exames, masculino. */
function titulo(tipo: TipoDocumento, status: Verificacao['status']) {
  const a = tipo === 'prescription' ? 'a' : 'o'
  return status === 'signed' ? `${TIPO_DOCUMENTO[tipo].rotulo} válid${a}` : `${TIPO_DOCUMENTO[tipo].rotulo} cancelad${a} pelo médico`
}

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">{rotulo}</dt>
      <dd className="text-slate-900">{children}</dd>
    </div>
  )
}
