import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { CHAVE_REGRAS_PAGAMENTO, pagamentosApi, type RegrasPagamento, type SalvarRegrasPagamento } from '../../api/pagamentos'
import { Aviso, Badge, Btn, Cartao, Copiar, Input, Modal } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { CarregandoBloco, FalhaBloco } from './Blocos'

/** Regras de pagamento da clínica e credenciais do Mercado Pago (spec pagamentos). Só o admin. */
export function PagamentosClinica() {
  const q = useQuery({ queryKey: CHAVE_REGRAS_PAGAMENTO, queryFn: ({ signal }) => pagamentosApi.regras(signal) })
  return (
    <Cartao titulo="Pagamentos" corpo={q.data ? 'p-5' : 'p-0'}>
      {q.isPending && <CarregandoBloco />}
      {q.isError && <FalhaBloco erro={q.error} onTentar={() => void q.refetch()} />}
      {q.data && <Regras r={q.data} />}
    </Cartao>
  )
}

function Regras({ r }: { r: RegrasPagamento }) {
  const client = useQueryClient()
  const [credenciais, setCredenciais] = useState(false)
  const [remover, setRemover] = useState(false)
  const [ok, setOk] = useState('')
  const [erro, setErro] = useState('')

  const salvar = useMutation({
    mutationFn: (dados: SalvarRegrasPagamento) => pagamentosApi.salvarRegras(dados),
    onSuccess: (atual, dados) => {
      client.setQueryData(CHAVE_REGRAS_PAGAMENTO, atual)
      setRemover(false)
      setOk(
        dados.removeCredentials
          ? 'Credenciais removidas. A clínica deixa de receber online.'
          : dados.requireTelehealthPrepayment !== r.requireTelehealthPrepayment
            ? dados.requireTelehealthPrepayment
              ? 'A sala da teleconsulta só abre depois do pagamento.'
              : 'A sala da teleconsulta abre mesmo sem pagamento.'
            : 'Regras de pagamento salvas.',
      )
    },
    onError: (e) => setErro(mensagemErro(e)),
  })

  function alternar(valor: boolean) {
    setOk('')
    setErro('')
    salvar.mutate({ requireTelehealthPrepayment: valor })
  }

  return (
    <>
      <Aviso tom="ok">{ok}</Aviso>
      <Aviso>{erro}</Aviso>
      <label className="flex items-start gap-3 rounded-xl p-3 ring-1 ring-slate-200">
        <input
          type="checkbox"
          checked={r.requireTelehealthPrepayment}
          disabled={salvar.isPending}
          onChange={(e) => alternar(e.target.checked)}
          className="mt-0.5 h-5 w-5 accent-marca-700"
        />
        <span>
          <span className="font-medium text-slate-900">Teleconsulta só com pagamento antes</span>
          <span className="mt-0.5 block text-sm text-slate-600">
            A sala só abre para o paciente com a consulta paga ou isenta. Nada é cancelado sozinho; consultas sem valor não são afetadas.
          </span>
        </span>
      </label>

      <div className="mt-5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold text-slate-900">Pagamento online</h3>
          {r.testGateway ? (
            <Badge tom="alerta">Ambiente de teste</Badge>
          ) : r.hasCredentials ? (
            <Badge tom="ok">Mercado Pago conectado</Badge>
          ) : (
            <Badge tom="neutro">Desligado</Badge>
          )}
        </div>
        {r.testGateway ? (
          <p className="mt-1 text-sm text-slate-600">
            Este servidor usa um pagamento de teste, sem dinheiro de verdade. As credenciais não se aplicam.
          </p>
        ) : !r.onlineAvailable && !r.hasCredentials ? (
          <p className="mt-1 text-sm text-slate-600">
            O servidor não tem pagamento online configurado. A recepção registra os pagamentos feitos na clínica.
          </p>
        ) : (
          <>
            <p className="mt-1 text-sm text-slate-600">
              O paciente paga por Pix, cartão ou boleto na página do Mercado Pago, e o valor cai direto na conta da clínica. O Telemed não vê dados de
              cartão.
            </p>
            <p className="mt-3 text-sm font-medium text-slate-800">URL de notificações (webhook)</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-800 ring-1 ring-slate-200 [overflow-wrap:anywhere]">
                {r.webhookUrl}
              </code>
              <Copiar texto={r.webhookUrl} />
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Cadastre esta URL nas notificações (evento Pagamentos) da aplicação da clínica no Mercado Pago.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Btn variante={r.hasCredentials ? 's' : 'p'} tamanho="sm" onClick={() => setCredenciais(true)}>
                {r.hasCredentials ? 'Trocar credenciais' : 'Conectar Mercado Pago'}
              </Btn>
              {r.hasCredentials && (
                <Btn variante="s" tamanho="sm" className="!text-rose-700" onClick={() => setRemover(true)}>
                  Remover credenciais
                </Btn>
              )}
            </div>
          </>
        )}
      </div>

      {credenciais && (
        <Credenciais
          exigir={r.requireTelehealthPrepayment}
          onClose={() => setCredenciais(false)}
          onSalvo={(atual) => {
            client.setQueryData(CHAVE_REGRAS_PAGAMENTO, atual)
            setCredenciais(false)
            setOk('Mercado Pago conectado. Os pacientes já podem pagar online.')
          }}
        />
      )}
      <Modal
        open={remover}
        onClose={() => setRemover(false)}
        title="Remover as credenciais?"
        footer={
          <>
            <Btn variante="s" onClick={() => setRemover(false)}>
              Cancelar
            </Btn>
            <Btn
              variante="perigo"
              carregando={salvar.isPending}
              onClick={() => salvar.mutate({ requireTelehealthPrepayment: r.requireTelehealthPrepayment, removeCredentials: true })}
            >
              Remover credenciais
            </Btn>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          Os pacientes deixam de pagar online, e os estornos automáticos param até novas credenciais. Pagamentos já recebidos continuam na conta do
          Mercado Pago.
        </p>
      </Modal>
    </>
  )
}

function Credenciais({ exigir, onClose, onSalvo }: { exigir: boolean; onClose: () => void; onSalvo: (r: RegrasPagamento) => void }) {
  const [token, setToken] = useState('')
  const [segredo, setSegredo] = useState('')
  const [erro, setErro] = useState('')
  const [erros, setErros] = useState<{ token?: string; segredo?: string }>({})
  const salvar = useMutation({
    mutationFn: () => pagamentosApi.salvarRegras({ requireTelehealthPrepayment: exigir, accessToken: token.trim(), webhookSecret: segredo.trim() }),
    onSuccess: onSalvo,
    onError: (e) => setErro(mensagemErro(e)),
  })

  function enviar(ev: FormEvent) {
    ev.preventDefault()
    setErro('')
    const e = {
      token: token.trim().length < 10 ? 'Cole o Access Token de produção da aplicação.' : undefined,
      segredo: segredo.trim().length < 10 ? 'Cole a assinatura secreta das notificações.' : undefined,
    }
    setErros(e)
    if (!e.token && !e.segredo) salvar.mutate()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Conectar Mercado Pago"
      sub="Credenciais da conta da clínica"
      footer={
        <>
          <Btn variante="s" onClick={onClose}>
            Cancelar
          </Btn>
          <Btn type="submit" form="form-mp" carregando={salvar.isPending}>
            Testar e salvar
          </Btn>
        </>
      }
    >
      <form id="form-mp" onSubmit={enviar} noValidate autoComplete="off">
        <Aviso>{erro}</Aviso>
        <Input
          id="mp-token"
          label="Access Token"
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          erro={erros.token}
          ajuda="Em Suas integrações > aplicação > Credenciais de produção."
        />
        <Input
          id="mp-segredo"
          label="Assinatura secreta das notificações"
          type="password"
          value={segredo}
          onChange={(e) => setSegredo(e.target.value)}
          erro={erros.segredo}
          ajuda="Em Webhooks > Configurar notificações, depois de salvar a URL."
        />
        <p className="text-sm text-slate-600">
          O Telemed testa o token no Mercado Pago antes de salvar. As credenciais ficam criptografadas e não aparecem de novo nesta tela.
        </p>
      </form>
    </Modal>
  )
}
