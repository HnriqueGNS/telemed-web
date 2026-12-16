import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { authApi } from '../../api/auth'
import { ErroApi } from '../../api/cliente'
import { chaveTermos, termosApi } from '../../api/termos'
import { Aviso, Btn, Icon, Input, Modal, linkClasse } from '../../components/ui'
import { dataCurta } from '../../lib/datas'
import { guidValido, senhaValida } from '../../lib/validacao'
import { useLinkDoEmail } from './linkDoEmail'
import { LayoutPublico, RegrasSenha, Selo } from './recuperacao'

const mensagem = (e: unknown) => (e instanceof ErroApi ? e.message : 'Algo deu errado. Tente de novo em instantes.')

/**
 * Página do convite pessoal (/convite?u=&t=). O paciente cadastrado pela recepção cria a senha e aceita
 * os termos vigentes da clínica; o médico e o admin só criam a senha e configuram o 2FA ao entrar. O link vale 7 dias
 * e uma única vez.
 */
export function TelaConvite() {
  const navigate = useNavigate()
  const { userId, token } = useLinkDoEmail()
  const linkOk = guidValido(userId) && !!token
  const [senha, setSenha] = useState('')
  const [conf, setConf] = useState('')
  const [aceite, setAceite] = useState(false)
  const [ver, setVer] = useState(false)
  const [tentou, setTentou] = useState(false)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [fase, setFase] = useState<'form' | 'feito' | 'invalido'>(linkOk ? 'form' : 'invalido')
  const [termosAbertos, setTermosAbertos] = useState(false)

  // Confere o link antes de mostrar o formulário (uma vez: retry desligado e sem refetch).
  const convite = useQuery({
    queryKey: ['convite', userId],
    queryFn: () => authApi.conferirConvite(userId, token),
    enabled: linkOk && fase === 'form',
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
  const linkInvalido = convite.error instanceof ErroApi && convite.error.sinais.invalidLink === true
  // Médico e admin (equipe) não aceitam os termos do paciente: criam a senha e configuram o 2FA ao entrar.
  // Lista fechada: qualquer outro valor segue o fluxo do paciente, que exige o aceite dos termos.
  const equipe = convite.data?.kind === 'doctor' || convite.data?.kind === 'admin'
  const clinica = convite.data && !equipe ? convite.data.clinicId : null
  const termos = useQuery({
    queryKey: chaveTermos(clinica),
    queryFn: ({ signal }) => termosApi.vigentes(clinica!, signal),
    enabled: !!clinica,
    retry: false,
  })
  const vigentes = termos.data
  const pronto = equipe || !!vigentes

  const erros = {
    senha: !senhaValida(senha) && 'A senha ainda não atende a todos os requisitos.',
    conf: conf !== senha && 'As senhas não conferem.',
    aceite: !equipe && !aceite && 'Aceite os termos para criar o acesso.',
  }

  async function criar(e: FormEvent) {
    e.preventDefault()
    setTentou(true)
    setErro('')
    if (!pronto || Object.values(erros).some(Boolean)) return
    setCarregando(true)
    try {
      await authApi.aceitarConvite({ userId, token, password: senha, termsVersion: equipe ? undefined : vigentes?.version })
      setSenha('')
      setConf('')
      setFase('feito')
    } catch (err) {
      if (err instanceof ErroApi && err.sinais.invalidLink === true) setFase('invalido')
      else if (err instanceof ErroApi && typeof err.sinais.currentVersion === 'string') {
        // A clínica publicou outra versão enquanto a pessoa lia: mostra a nova e pede o aceite de novo.
        setAceite(false)
        setErro(err.message)
        void termos.refetch()
      } else setErro(mensagem(err))
    } finally {
      setCarregando(false)
    }
  }

  const irParaLogin = () => navigate('/acesso', { replace: true })

  return (
    <LayoutPublico>
      {(fase === 'invalido' || linkInvalido) && (
        <div>
          <Selo icone="hourglass-bottom" tom="alerta" />
          <h1 className="mb-1 text-2xl font-semibold text-slate-900">Este convite não vale mais</h1>
          <p className="mb-6 text-sm text-slate-600">
            Ele venceu, já foi usado ou está incompleto. Se você ainda não criou o acesso, peça um novo convite à recepção da clínica. Se já criou,
            entre com o seu e-mail e senha.
          </p>
          <Btn className="w-full" onClick={irParaLogin}>
            Ir para o login
          </Btn>
        </div>
      )}

      {fase === 'feito' && (
        <div>
          <Selo icone="check2-circle" tom="ok" />
          <h1 className="mb-1 text-2xl font-semibold text-slate-900">Acesso criado</h1>
          <p className="mb-6 text-sm text-slate-600">
            Entre com o e-mail {convite.data?.email} e a senha que você acabou de criar.
            {equipe && ' Em seguida, configure a verificação em duas etapas com um aplicativo autenticador no celular.'}
          </p>
          <Btn className="w-full" onClick={irParaLogin}>
            Entrar
          </Btn>
        </div>
      )}

      {fase === 'form' && !linkInvalido && (convite.isPending || (clinica && termos.isPending)) && (
        <div role="status">
          <Selo icone="arrow-repeat" tom="marca" />
          <h1 className="text-2xl font-semibold text-slate-900">Abrindo o convite…</h1>
        </div>
      )}

      {fase === 'form' && !linkInvalido && (convite.isError || termos.isError) && (
        <div role="alert">
          <Selo icone="wifi-off" tom="alerta" />
          <h1 className="mb-1 text-2xl font-semibold text-slate-900">Não foi possível abrir o convite agora</h1>
          <p className="mb-6 text-sm text-slate-600">{mensagem(convite.error ?? termos.error)} O convite continua valendo.</p>
          <Btn className="w-full" onClick={() => void (convite.isError ? convite.refetch() : termos.refetch())}>
            Tentar de novo
          </Btn>
        </div>
      )}

      {fase === 'form' && convite.data && termos.isSuccess && !vigentes && (
        <div>
          <Selo icone="hourglass-split" tom="alerta" />
          <h1 className="mb-1 text-2xl font-semibold text-slate-900">Ainda não dá para criar o acesso</h1>
          <p className="text-sm text-slate-600">A clínica ainda não publicou os termos de uso. Fale com a recepção.</p>
        </div>
      )}

      {fase === 'form' && convite.data && pronto && (
        <form onSubmit={criar} noValidate>
          <h1 className="mb-1 text-2xl font-semibold text-slate-900">Olá, {convite.data.firstName}</h1>
          <p className="mb-5 text-sm text-slate-600">
            {equipe
              ? `${convite.data.kind === 'admin' ? 'Você foi cadastrado como administrador da clínica' : 'A sua clínica cadastrou você como médico'} no Telemed. Crie uma senha; no primeiro acesso, você vai configurar a verificação em duas etapas, obrigatória para ver dados clínicos.`
              : 'A sua clínica cadastrou você no Telemed. Crie uma senha para acessar suas consultas e seus dados.'}
          </p>
          <Aviso>{erro}</Aviso>
          <div className="mb-4 flex items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm ring-1 ring-slate-200">
            <Icon name="envelope" className="text-slate-500" />
            <span className="min-w-0">
              <span className="block text-xs text-slate-600">Seu e-mail de acesso</span>
              <span className="block truncate font-medium text-slate-900">{convite.data.email}</span>
            </span>
          </div>
          <Input
            id="cv-senha"
            label="Senha"
            icone="lock"
            type={ver ? 'text' : 'password'}
            autoComplete="new-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            erro={tentou && erros.senha}
            aria-describedby="regras-convite"
          />
          <RegrasSenha id="regras-convite" senha={senha} ver={ver} setVer={setVer} />
          <Input
            id="cv-conf"
            label="Confirmar senha"
            icone="lock"
            type={ver ? 'text' : 'password'}
            autoComplete="new-password"
            value={conf}
            onChange={(e) => setConf(e.target.value)}
            erro={tentou && erros.conf}
          />
          {vigentes && (
            <label className="mb-1 flex items-start gap-3 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={aceite}
                onChange={(e) => setAceite(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-marca-700"
                aria-invalid={tentou && erros.aceite ? true : undefined}
                aria-describedby={tentou && erros.aceite ? 'erro-aceite-convite' : undefined}
              />
              <span>
                Li e aceito os{' '}
                <button type="button" className={linkClasse} onClick={() => setTermosAbertos(true)}>
                  Termos de Uso e a Política de Privacidade
                </button>{' '}
                (versão {vigentes.version}).
              </span>
            </label>
          )}
          {tentou && erros.aceite && (
            <p id="erro-aceite-convite" className="mb-2 text-sm text-rose-700">
              {erros.aceite}
            </p>
          )}
          <Btn type="submit" className="mt-5 w-full" carregando={carregando}>
            Criar acesso
          </Btn>
        </form>
      )}

      {vigentes && (
        <Modal
          open={termosAbertos}
          onClose={() => setTermosAbertos(false)}
          title="Termos de Uso e Política de Privacidade"
          sub={`Versão ${vigentes.version} · em vigor desde ${dataCurta(vigentes.effectiveFrom)}`}
          largura="680px"
          footer={
            <>
              <Btn variante="s" onClick={() => setTermosAbertos(false)}>
                Fechar
              </Btn>
              <Btn
                onClick={() => {
                  setAceite(true)
                  setTermosAbertos(false)
                }}
              >
                Li e aceito
              </Btn>
            </>
          }
        >
          <div className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{vigentes.content}</div>
        </Modal>
      )}
    </LayoutPublico>
  )
}
