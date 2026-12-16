import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { authApi } from '../../api/auth'
import { ErroApi } from '../../api/cliente'
import { chaveTermos, termosApi } from '../../api/termos'
import { CHAVE_ME, useSair, useSessao } from '../../auth/sessao'
import { Abas, Aviso, Btn, Etapas, Icon, Input, Modal, OlhoSenha, OtpInput, linkClasse } from '../../components/ui'
import { ANO_ATUAL, dataCurta } from '../../lib/datas'
import { faltaConfigurar2fa } from '../../lib/papeis'
import {
  REGRAS_SENHA,
  cpfValido,
  emailValido,
  formatarCpf,
  guidValido,
  hojeIso,
  nascimentoValido,
  nomeCompleto,
  normalizarRecuperacao,
  senhaValida,
} from '../../lib/validacao'
import { Carregando } from '../comum/Estados'
import { Configurar2FA } from './Configurar2FA'
import { PainelMarca } from './PainelMarca'
import { ConfirmeEmail, EsqueciSenha } from './recuperacao'

type Aba = 'entrar' | 'criar'
const CADASTRO_VAZIO = { nome: '', cpf: '', nascimento: '', email: '', senha: '', confirma: '', aceite: false }
/** Só volta para caminhos internos do app ("/agenda"), nunca para outro site ("//exemplo.com"). */
const destinoSeguro = (v: unknown) => (typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') ? v : '/painel')
const mensagem = (e: unknown) => (e instanceof ErroApi ? e.message : 'Algo deu errado. Tente de novo em instantes.')

export function TelaAcesso() {
  const client = useQueryClient()
  const { data: me, isPending, error: erroSessao } = useSessao()
  const sair = useSair()
  const local = useLocation()
  const [params] = useSearchParams()
  // O cadastro de paciente vem do link de convite da clínica: /acesso?clinica=<id>
  const clinica = params.get('clinica')
  const temConvite = guidValido(clinica)

  const [aba, setAba] = useState<Aba>(temConvite ? 'criar' : 'entrar')
  const [passo, setPasso] = useState<0 | 1>(0) // 0 senha · 1 código do app
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [ver, setVer] = useState(false)
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [bloqueadoPara, setBloqueadoPara] = useState('')
  const [carregando, setCarregando] = useState(false)
  // "Pedir novo link" na página de senha volta para cá com o popup aberto.
  const [modal, setModal] = useState<'rec' | 'senha' | 'termos' | null>(() =>
    (local.state as { abrir?: unknown } | null)?.abrir === 'esqueci' ? 'senha' : null,
  )
  // E-mail que falta confirmar: depois do cadastro ou quando o login avisa.
  const [confirmar, setConfirmar] = useState<{ email: string; acabouDeEnviar: boolean } | null>(null)
  const [rec, setRec] = useState('')
  const [erroRec, setErroRec] = useState('')
  const [cad, setCad] = useState(CADASTRO_VAZIO)
  const [tentou, setTentou] = useState(false)
  // Termos vigentes da clínica do convite: o cadastro só existe com o aceite desta versão.
  const termos = useQuery({
    queryKey: chaveTermos(clinica),
    queryFn: ({ signal }) => termosApi.vigentes(clinica!, signal),
    enabled: temConvite,
    staleTime: 5 * 60_000,
    retry: false,
  })

  if (isPending) return <Carregando />
  const destino = destinoSeguro((local.state as { destino?: unknown } | null)?.destino)
  if (me && !faltaConfigurar2fa(me)) return <Navigate to={destino} replace />
  // Médico ou admin com senha certa, mas sem 2FA: só segue depois de configurar.
  const configurando = !!me && faltaConfigurar2fa(me)

  const recarregarSessao = () => client.invalidateQueries({ queryKey: CHAVE_ME })
  const trocarAba = (a: Aba) => {
    setAba(a)
    setErro('')
    setAviso('')
    setPasso(0)
    setTentou(false)
  }
  const bloqueado = !!bloqueadoPara && bloqueadoPara === email.trim().toLowerCase()

  async function entrar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setAviso('')
    if (!emailValido(email) || !senha) return setErro('Informe e-mail e senha.')
    setCarregando(true)
    try {
      const r = await authApi.login(email.trim(), senha)
      setSenha('')
      if (r.requiresTwoFactor) {
        setCodigo('')
        setPasso(1)
      } else {
        await recarregarSessao()
      }
    } catch (err) {
      if (err instanceof ErroApi && err.sinais.requiresEmailConfirmation === true) {
        setSenha('')
        setConfirmar({ email: email.trim(), acabouDeEnviar: false })
        return
      }
      if (err instanceof ErroApi && err.status === 423) setBloqueadoPara(email.trim().toLowerCase())
      setErro(mensagem(err))
    } finally {
      setCarregando(false)
    }
  }

  async function verificar(c: string) {
    setErro('')
    setCarregando(true)
    try {
      await authApi.login2fa(c)
      await recarregarSessao()
    } catch (err) {
      setErro(mensagem(err))
      setCodigo('')
    } finally {
      setCarregando(false)
    }
  }

  async function usarRecuperacao(e: FormEvent) {
    e.preventDefault()
    setErroRec('')
    const valor = normalizarRecuperacao(rec)
    if (valor.length < 8) return setErroRec('Digite o código de recuperação.')
    setCarregando(true)
    try {
      await authApi.loginRecuperacao(valor)
      setModal(null)
      setRec('')
      await recarregarSessao()
    } catch (err) {
      setErroRec(mensagem(err))
    } finally {
      setCarregando(false)
    }
  }

  const erros = {
    nome: !nomeCompleto(cad.nome) && 'Informe nome e sobrenome.',
    cpf: !cpfValido(cad.cpf) && 'CPF inválido.',
    nascimento: !nascimentoValido(cad.nascimento) && 'Informe uma data de nascimento válida.',
    email: !emailValido(cad.email) && 'Informe um e-mail válido.',
    senha: !senhaValida(cad.senha) && 'A senha ainda não atende a todos os requisitos.',
    confirma: cad.confirma !== cad.senha && 'As senhas não conferem.',
    aceite: !cad.aceite && 'Aceite os termos para criar a conta.',
  }
  const vigentes = termos.data

  async function cadastrar(e: FormEvent) {
    e.preventDefault()
    setTentou(true)
    setErro('')
    if (!temConvite || !vigentes || Object.values(erros).some(Boolean)) return
    setCarregando(true)
    try {
      await authApi.cadastrar({
        fullName: cad.nome.trim(),
        email: cad.email.trim(),
        password: cad.senha,
        clinicId: clinica,
        cpf: cad.cpf,
        birthDate: cad.nascimento,
        termsVersion: vigentes.version,
      })
      setEmail(cad.email.trim())
      // Guarda nome e e-mail para "Corrigir o e-mail"; CPF, nascimento, senha e aceite são pedidos de novo.
      setCad({ ...CADASTRO_VAZIO, nome: cad.nome, email: cad.email.trim() })
      setTentou(false)
      setConfirmar({ email: cad.email.trim(), acabouDeEnviar: true })
    } catch (err) {
      if (err instanceof ErroApi && err.status === 409 && typeof err.sinais.currentVersion === 'string') {
        // A clínica publicou outra versão enquanto a pessoa preenchia: lê de novo e pede um novo aceite.
        setCad((c) => ({ ...c, aceite: false }))
        setErro(err.message)
        void termos.refetch()
        return
      }
      // Os erros do Identity chegam em inglês e podem revelar se o e-mail já existe: mensagem neutra.
      setErro(err instanceof ErroApi && err.detalhes.length ? 'Não foi possível concluir o cadastro com estes dados.' : mensagem(err))
    } finally {
      setCarregando(false)
    }
  }

  const mudarCad = (k: 'nome' | 'nascimento' | 'email' | 'senha' | 'confirma') => (e: { target: { value: string } }) => setCad({ ...cad, [k]: e.target.value })
  const olho = <OlhoSenha ver={ver} setVer={setVer} />

  return (
    <div className="grid min-h-screen bg-white text-slate-800 lg:grid-cols-[1.05fr_1fr]">
      <PainelMarca />
      <main className="flex items-start justify-center px-5 py-8 sm:px-10 lg:items-center">
        <div className="w-full max-w-md">
          {!configurando && !confirmar && (
            <Abas className="mb-8 w-full" rotulo="Acesso" valor={aba} onChange={trocarAba} itens={[['entrar', 'Entrar'], ['criar', 'Criar conta']]} />
          )}
          {(aba === 'entrar' || configurando) && !confirmar && (
            <div className="mb-6">
              <Etapas
                itens={['Acesso', configurando ? 'Configurar verificação' : 'Verificação']}
                atual={configurando || passo === 1 ? 1 : 0}
                rotulo="Etapas do login"
              />
            </div>
          )}
          <Aviso tom="ok">{aviso}</Aviso>
          {!configurando && <Aviso>{erro || (erroSessao && `Não foi possível confirmar o seu acesso. ${erroSessao.message}`)}</Aviso>}

          {configurando && me && (
            <div>
              <h1 className="mb-1 text-2xl font-semibold text-slate-900">Ative a verificação em duas etapas</h1>
              <p className="mb-6 text-sm text-slate-600">
                Para proteger dados de pacientes, médicos e administradores precisam de um segundo fator antes de entrar.
              </p>
              <Configurar2FA
                compacto
                email={me.email}
                onConcluir={() => void recarregarSessao()}
                onCancelar={() => void sair()}
                onSessaoExpirada={() => {
                  setErro('Sua sessão expirou durante a ativação. Entre novamente para continuar.')
                  client.setQueryData(CHAVE_ME, null)
                }}
              />
            </div>
          )}

          {!configurando && confirmar && (
            <ConfirmeEmail
              key={confirmar.email}
              email={confirmar.email}
              acabouDeEnviar={confirmar.acabouDeEnviar}
              onCorrigir={
                confirmar.acabouDeEnviar
                  ? () => {
                      setConfirmar(null)
                      setAba('criar')
                    }
                  : undefined
              }
              onVoltar={() => {
                setConfirmar(null)
                trocarAba('entrar')
              }}
            />
          )}

          {!configurando && !confirmar && aba === 'entrar' && passo === 0 && (
            <form onSubmit={entrar} noValidate>
              <h1 className="mb-1 text-2xl font-semibold text-slate-900">Acesse sua conta</h1>
              <p className="mb-6 text-sm text-slate-600">Pacientes, médicos e equipe da clínica entram por aqui.</p>
              <Input id="email" label="E-mail" icone="envelope" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
              <Input
                id="senha"
                label="Senha"
                icone="lock"
                type={ver ? 'text' : 'password'}
                autoComplete="current-password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                sufixo={olho}
              />
              <div className="-mt-1 mb-6 text-right text-sm">
                <button type="button" className={linkClasse} onClick={() => setModal('senha')}>
                  Esqueci minha senha
                </button>
              </div>
              <Btn type="submit" className="w-full" carregando={carregando} disabled={bloqueado}>
                Continuar
              </Btn>
            </form>
          )}

          {!configurando && !confirmar && aba === 'entrar' && passo === 1 && (
            <div>
              <h1 className="mb-1 text-2xl font-semibold text-slate-900">Verificação em duas etapas</h1>
              <p className="mb-6 text-sm text-slate-600">Abra o aplicativo autenticador e digite o código de 6 dígitos.</p>
              <OtpInput value={codigo} onChange={setCodigo} onComplete={verificar} disabled={carregando} invalid={!!erro} />
              <p className="mt-3 h-5 text-sm text-slate-600" aria-live="polite">
                {carregando ? 'Verificando…' : ''}
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Btn
                  variante="s"
                  type="button"
                  onClick={() => {
                    setPasso(0)
                    setErro('')
                  }}
                >
                  <Icon name="arrow-left" /> Voltar
                </Btn>
                <Btn
                  variante="s"
                  type="button"
                  onClick={() => {
                    setErroRec('')
                    setModal('rec')
                  }}
                >
                  <Icon name="key" /> Usar recuperação
                </Btn>
              </div>
            </div>
          )}

          {!configurando && !confirmar && aba === 'criar' && !temConvite && (
            <div>
              <h1 className="mb-1 text-2xl font-semibold text-slate-900">Criar conta de paciente</h1>
              <Aviso tom="info" className="mt-4">
                O cadastro é feito pelo link de convite da sua clínica. Peça o link à recepção e abra-o neste navegador.
              </Aviso>
            </div>
          )}

          {!configurando && !confirmar && aba === 'criar' && temConvite && termos.isPending && (
            <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
              <Icon name="arrow-repeat" className="animate-spin" /> Carregando os termos da clínica…
            </p>
          )}

          {!configurando && !confirmar && aba === 'criar' && temConvite && termos.isError && (
            <div role="alert" className="rounded-lg bg-rose-50 px-3 py-3 text-sm text-rose-800 ring-1 ring-rose-200">
              <p className="flex gap-2">
                <Icon name="exclamation-triangle" className="mt-0.5" />
                Não foi possível carregar os termos da clínica. Verifique a conexão e tente de novo.
              </p>
              <Btn variante="s" className="mt-3" onClick={() => void termos.refetch()}>
                Tentar de novo
              </Btn>
            </div>
          )}

          {!configurando && !confirmar && aba === 'criar' && temConvite && termos.isSuccess && !vigentes && (
            <div>
              <h1 className="mb-1 text-2xl font-semibold text-slate-900">Criar conta de paciente</h1>
              <Aviso tom="alerta" className="mt-4">
                A clínica ainda não publicou os termos de uso, e o cadastro depende deles. Procure a recepção da sua clínica.
              </Aviso>
            </div>
          )}

          {!configurando && !confirmar && aba === 'criar' && temConvite && vigentes && (
            <form onSubmit={cadastrar} noValidate>
              <div className="mb-5 flex items-center gap-3 rounded-xl bg-marca-50 p-3 text-sm text-marca-900 ring-1 ring-marca-100">
                <Icon name="hospital" className="text-xl text-marca-700" />
                <span>
                  Você está criando uma conta de <b>paciente</b> pelo convite da sua clínica.
                </span>
              </div>
              <Input id="c-nome" label="Nome completo" autoComplete="name" value={cad.nome} onChange={mudarCad('nome')} erro={tentou && erros.nome} />
              <div className="grid gap-x-3 sm:grid-cols-2">
                <Input
                  id="c-cpf"
                  label="CPF"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="000.000.000-00"
                  value={cad.cpf}
                  onChange={(e) => setCad({ ...cad, cpf: formatarCpf(e.target.value) })}
                  erro={tentou && erros.cpf}
                  ajuda="Guardado criptografado."
                />
                <Input
                  id="c-nasc"
                  label="Data de nascimento"
                  type="date"
                  max={hojeIso()}
                  autoComplete="bday"
                  value={cad.nascimento}
                  onChange={mudarCad('nascimento')}
                  erro={tentou && erros.nascimento}
                />
              </div>
              <Input id="c-email" label="E-mail" type="email" autoComplete="email" value={cad.email} onChange={mudarCad('email')} erro={tentou && erros.email} />
              <div className="grid gap-x-3 sm:grid-cols-2">
                <Input
                  id="c-senha"
                  label="Senha"
                  type={ver ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={cad.senha}
                  onChange={mudarCad('senha')}
                  erro={tentou && erros.senha}
                  aria-describedby="regras"
                />
                <Input
                  id="c-conf"
                  label="Confirmar senha"
                  type={ver ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={cad.confirma}
                  onChange={mudarCad('confirma')}
                  erro={tentou && erros.confirma}
                />
              </div>
              <div id="regras" className="-mt-1 mb-4 flex flex-wrap gap-1.5" aria-label="Requisitos da senha">
                {REGRAS_SENHA.map((r) => {
                  const ok = r.ok(cad.senha)
                  return (
                    <span
                      key={r.id}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${ok ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-700'}`}
                    >
                      <Icon name={ok ? 'check-lg' : 'dot'} />
                      {r.rotulo}
                      <span className="sr-only">{ok ? ' atendido' : ' pendente'}</span>
                    </span>
                  )
                })}
                <button type="button" onClick={() => setVer(!ver)} className={`${linkClasse} ml-auto text-xs`} aria-pressed={ver}>
                  {ver ? 'Ocultar senhas' : 'Mostrar senhas'}
                </button>
              </div>
              <label className="mb-1 flex items-start gap-3 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={cad.aceite}
                  onChange={(e) => setCad({ ...cad, aceite: e.target.checked })}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-marca-700"
                  aria-invalid={tentou && erros.aceite ? true : undefined}
                  aria-describedby={tentou && erros.aceite ? 'erro-aceite' : undefined}
                />
                <span>
                  Li e aceito os{' '}
                  <button type="button" className={linkClasse} onClick={() => setModal('termos')}>
                    Termos de Uso e a Política de Privacidade
                  </button>{' '}
                  (versão {vigentes.version}).
                </span>
              </label>
              {tentou && erros.aceite && (
                <p id="erro-aceite" className="mb-2 text-sm text-rose-700">
                  {erros.aceite}
                </p>
              )}
              <Btn type="submit" className="mt-5 w-full" carregando={carregando}>
                Criar conta
              </Btn>
            </form>
          )}
          <p className="mt-8 flex items-center justify-center gap-1.5 text-xs text-slate-600 lg:hidden">
            <Icon name="shield-check" /> © {ANO_ATUAL} Telemed
          </p>
        </div>
      </main>

      <Modal open={modal === 'rec'} onClose={() => setModal(null)} title="Entrar com código de recuperação">
        <form onSubmit={usarRecuperacao} noValidate>
          <p className="mb-4 text-sm text-slate-600">Sem acesso ao aplicativo autenticador? Use um dos códigos que você guardou. Cada código vale uma única vez.</p>
          <Aviso>{erroRec}</Aviso>
          <Input
            id="rec"
            label="Código de recuperação"
            icone="key"
            placeholder="XXXXX-XXXXX"
            autoComplete="off"
            spellCheck={false}
            className="font-mono uppercase"
            value={rec}
            onChange={(e) => setRec(e.target.value.toUpperCase())}
          />
          <Btn type="submit" className="w-full" carregando={carregando}>
            Verificar e entrar
          </Btn>
        </form>
      </Modal>
      {vigentes && (
        <Modal
          open={modal === 'termos'}
          onClose={() => setModal(null)}
          title="Termos de Uso e Política de Privacidade"
          sub={`Versão ${vigentes.version} · em vigor desde ${dataCurta(vigentes.effectiveFrom)}`}
          largura="680px"
          footer={
            <>
              <Btn variante="s" onClick={() => setModal(null)}>
                Fechar
              </Btn>
              <Btn
                onClick={() => {
                  setCad((c) => ({ ...c, aceite: true }))
                  setModal(null)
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
      <Modal open={modal === 'senha'} onClose={() => setModal(null)} title="Esqueci minha senha">
        {modal === 'senha' && <EsqueciSenha emailInicial={email} />}
      </Modal>
    </div>
  )
}
