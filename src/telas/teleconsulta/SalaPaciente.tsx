import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ErroApi } from '../../api/cliente'
import { pagamentosApi } from '../../api/pagamentos'
import { teleApi } from '../../api/teleconsulta'
import { Aviso, Btn, Cartao, Icon, Vazio } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { sairPara } from '../../lib/navegacao'
import { diaNaClinica, horaNaClinica, rotuloDia } from '../../lib/horario'
import { CarregandoBloco } from '../cadastros/Blocos'
import { Chamada, type FimDaChamada } from './Chamada'
import type { Escolha } from './dispositivos'
import { Previa } from './Previa'

const LINK = 'font-semibold text-marca-700 underline underline-offset-2 hover:text-marca-900'

/**
 * Sala de espera do paciente. Enquanto a tela está aberta, avisa a API a cada 5 s (o médico vê que ele chegou);
 * quando o médico inicia, a resposta traz o token e a chamada começa.
 */
export function SalaPaciente({ id }: { id: string }) {
  const [escolha, setEscolha] = useState<Escolha>({})
  const [token, setToken] = useState<string | null>(null)
  const [fim, setFim] = useState<FimDaChamada | null>(null)
  const espera = useQuery({
    queryKey: ['sala-paciente', id],
    queryFn: async ({ signal }) => {
      const sala = await teleApi.esperar(id, signal)
      if (sala.token) setToken(sala.token)
      return sala
    },
    enabled: !token && fim !== 'encerrada',
    refetchInterval: (q) => (q.state.data?.state === 'ended' ? false : q.state.error ? 15_000 : 5_000),
    refetchIntervalInBackground: true,
    retry: false,
    gcTime: 0,
  })
  const sala = espera.data
  const erro = espera.error

  if (sala?.state === 'ended' || fim === 'encerrada') {
    return (
      <Cartao>
        <Vazio
          icone="check2-circle"
          titulo="Consulta encerrada"
          texto="O médico encerrou a teleconsulta. Obrigado!"
          acao={
            <Link to="/painel" className={LINK}>
              Voltar ao início
            </Link>
          }
        />
      </Cartao>
    )
  }

  if (token) {
    return (
      <div className="mx-auto max-w-4xl">
        {fim ? (
          <Cartao>
            <Vazio
              icone={fim === 'falha' ? 'wifi-off' : 'box-arrow-left'}
              titulo={fim === 'falha' ? 'A conexão com a chamada caiu' : 'Você saiu da chamada'}
              texto="Se a consulta ainda não terminou, você pode voltar."
              acao={
                <Btn
                  onClick={() => {
                    setFim(null)
                    setToken(null)
                  }}
                >
                  <Icon name="arrow-repeat" /> Voltar para a chamada
                </Btn>
              }
            />
          </Cartao>
        ) : (
          <Chamada
            token={token}
            escolha={escolha}
            nomeDoOutro={sala?.doctorName ?? 'o médico'}
            onFim={setFim}
            acoes={
              <button
                type="button"
                onClick={() => setFim('saiu')}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-rose-600 px-5 font-semibold text-white hover:bg-rose-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-rose-300"
              >
                <Icon name="telephone-x" /> Sair
              </button>
            }
          />
        )}
      </div>
    )
  }

  const recusa = erro instanceof ErroApi ? erro : null
  const abreEm = typeof recusa?.sinais.opensAt === 'string' ? recusa.sinais.opensAt : null

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Cartao titulo="Sua câmera e seu microfone">
        <Previa ativo escolha={escolha} onEscolha={setEscolha} />
      </Cartao>
      <Cartao titulo="Sala de espera">
        {espera.isPending && <CarregandoBloco />}
        {recusa?.sinais.consentRequired === true && (
          <Aviso tom="alerta" className="mb-0">
            Para entrar na teleconsulta, aceite a versão vigente dos termos.{' '}
            <Link to="/privacidade" className={LINK}>
              Ver termos
            </Link>
          </Aviso>
        )}
        {abreEm && (
          <p className="text-sm text-slate-700">
            <Icon name="clock" /> A sala de espera abre{' '}
            <strong className="capitalize-first">
              {rotuloDia(diaNaClinica(abreEm), { weekday: 'long', day: 'numeric', month: 'long' })} às {horaNaClinica(abreEm)}
            </strong>
            , 15 minutos antes do horário. Deixe esta página aberta ou volte mais tarde.
          </p>
        )}
        {recusa?.sinais.paymentRequired === true && <PagarParaEntrar id={id} />}
        {erro && !recusa?.sinais.consentRequired && !recusa?.sinais.paymentRequired && !abreEm && (
          <Aviso className="mb-0">{mensagemErro(erro)}</Aviso>
        )}
        {sala && (
          <div role="status">
            <p className="flex items-center gap-2 font-semibold text-slate-900">
              <span className="relative flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:hidden" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500" />
              </span>
              Você está na sala de espera
            </p>
            <p className="mt-2 text-sm text-slate-600">
              {sala.doctorName} vai iniciar a consulta das {horaNaClinica(sala.startsAt)}. Quando isso acontecer, a chamada abre aqui sozinha.
            </p>
          </div>
        )}
        <ul className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
          <li className="flex gap-2">
            <Icon name="headphones" className="mt-0.5 text-marca-700" /> Fones de ouvido ajudam a manter a conversa privada.
          </li>
          <li className="flex gap-2">
            <Icon name="shield-lock" className="mt-0.5 text-marca-700" /> A consulta não é gravada.
          </li>
        </ul>
      </Cartao>
    </div>
  )
}

/** A clínica pede o pagamento antes da teleconsulta (spec pagamentos): a sala abre depois de pago. */
function PagarParaEntrar({ id }: { id: string }) {
  const [erro, setErro] = useState('')
  const pagar = useMutation({
    mutationFn: () => pagamentosApi.checkout(id),
    onSuccess: ({ checkoutUrl }) => sairPara(checkoutUrl),
    onError: (e) => setErro(mensagemErro(e)),
  })
  return (
    <div>
      <Aviso tom="alerta">A clínica pede o pagamento antes da teleconsulta. Assim que o pagamento for confirmado, você entra na sala.</Aviso>
      <Aviso>{erro}</Aviso>
      <Btn carregando={pagar.isPending} onClick={() => pagar.mutate()}>
        <Icon name="credit-card" /> Pagar a consulta
      </Btn>
      <p className="mt-2 text-xs text-slate-600">Se preferir pagar de outro jeito, fale com a recepção da clínica.</p>
    </div>
  )
}
