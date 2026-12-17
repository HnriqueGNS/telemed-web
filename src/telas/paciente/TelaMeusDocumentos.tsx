import { useQuery } from '@tanstack/react-query'
import { CHAVE_MEUS_DOCUMENTOS, SITUACAO_DOCUMENTO, TIPO_DOCUMENTO, documentosApi, pdfDoPaciente } from '../../api/documentos'
import { Casco } from '../../components/casco/Casco'
import { Badge, Cartao, Icon, Vazio } from '../../components/ui'
import { dataCurta } from '../../lib/datas'
import { horaNaClinica } from '../../lib/horario'
import { CarregandoBloco, FalhaBloco } from '../cadastros/Blocos'
import { BaixarPdf } from '../prontuario/Documentos'

/** Meus documentos (spec documentos): receitas, atestados e pedidos de exames assinados, para baixar. */
export function TelaMeusDocumentos() {
  const docs = useQuery({ queryKey: CHAVE_MEUS_DOCUMENTOS, queryFn: ({ signal }) => documentosApi.meus(signal) })
  return (
    <Casco titulo="Meus documentos" sub="Receitas, atestados e pedidos de exames emitidos pelos seus médicos">
      {docs.isPending && <CarregandoBloco />}
      {docs.isError && <FalhaBloco erro={docs.error} onTentar={() => void docs.refetch()} />}
      {docs.isSuccess && (
        <Cartao corpo="p-2">
          {docs.data.length === 0 ? (
            <Vazio
              icone="file-earmark-medical"
              titulo="Nenhum documento ainda"
              texto="Quando o médico emitir uma receita, um atestado ou um pedido de exames, ele aparece aqui e você recebe um aviso por e-mail."
            />
          ) : (
            <ul className="divide-y divide-slate-100" aria-label="Meus documentos">
              {docs.data.map((d) => {
                const tipo = TIPO_DOCUMENTO[d.type]
                const situacao = SITUACAO_DOCUMENTO[d.status]
                return (
                  <li key={d.id} className="flex flex-wrap items-center gap-3 p-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-marca-50 text-marca-700" aria-hidden="true">
                      <Icon name={tipo.icone} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900">{tipo.rotulo}</p>
                      <p className="text-sm text-slate-600">
                        {d.doctorName}
                        {d.signedAt && ` · ${dataCurta(d.signedAt)}, ${horaNaClinica(d.signedAt)}`}
                      </p>
                      {d.status === 'cancelled' && (
                        <p className="mt-1 text-xs text-rose-800">
                          O médico cancelou este documento. Ele não vale mais; fale com a clínica se precisar de outro.
                        </p>
                      )}
                    </div>
                    {d.status === 'cancelled' && (
                      <Badge tom={situacao.tom} icone={situacao.icone}>
                        {situacao.rotulo}
                      </Badge>
                    )}
                    <BaixarPdf href={pdfDoPaciente(d.id)} />
                  </li>
                )
              })}
            </ul>
          )}
        </Cartao>
      )}
      <p className="mt-4 text-sm text-slate-600">
        <Icon name="qr-code" /> Cada documento traz um código e um QR para a farmácia ou o empregador conferirem a autenticidade.
      </p>
    </Casco>
  )
}
