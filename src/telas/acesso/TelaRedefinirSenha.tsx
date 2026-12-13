import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { authApi } from '../../api/auth'
import { ErroApi } from '../../api/cliente'
import { Aviso, Btn, Icon, Input } from '../../components/ui'
import { guidValido, senhaValida } from '../../lib/validacao'
import { LayoutPublico, RegrasSenha, Selo } from './recuperacao'
import { useLinkDoEmail } from './linkDoEmail'

/** Página do link de "Esqueci minha senha" (/redefinir-senha?u=&t=). */
export function TelaRedefinirSenha() {
  const navigate = useNavigate()
  const { userId, token } = useLinkDoEmail()
  const [fase, setFase] = useState<'form' | 'feito' | 'invalido'>(guidValido(userId) && token ? 'form' : 'invalido')
  const [senha, setSenha] = useState('')
  const [conf, setConf] = useState('')
  const [ver, setVer] = useState(false)
  const [tentou, setTentou] = useState(false)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  const erros = {
    senha: !senhaValida(senha) && 'A senha ainda não atende a todos os requisitos.',
    conf: conf !== senha && 'As senhas não conferem.',
  }
  const irParaLogin = () => navigate('/acesso', { replace: true })

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setTentou(true)
    setErro('')
    if (erros.senha || erros.conf) return
    setCarregando(true)
    try {
      await authApi.redefinirSenha(userId, token, senha)
      setSenha('')
      setConf('')
      setFase('feito')
    } catch (err) {
      if (err instanceof ErroApi && err.sinais.invalidLink === true) setFase('invalido')
      else setErro(err instanceof ErroApi ? err.message : 'Algo deu errado. Tente de novo em instantes.')
    } finally {
      setCarregando(false)
    }
  }

  return (
    <LayoutPublico>
      {fase === 'invalido' && (
        <div>
          <Selo icone="hourglass-bottom" tom="alerta" />
          <h1 className="mb-1 text-2xl font-semibold text-slate-900">Este link não vale mais</h1>
          <p className="mb-6 text-sm text-slate-600">Ele expirou, já foi usado ou está incompleto. Peça um link novo; o anterior deixa de funcionar.</p>
          <Btn className="w-full" onClick={() => navigate('/acesso', { replace: true, state: { abrir: 'esqueci' } })}>
            Pedir novo link
          </Btn>
          <Btn variante="s" className="mt-3 w-full" onClick={irParaLogin}>
            <Icon name="arrow-left" /> Voltar para o login
          </Btn>
        </div>
      )}

      {fase === 'feito' && (
        <div>
          <Selo icone="check2-circle" tom="ok" />
          <h1 className="mb-1 text-2xl font-semibold text-slate-900">Senha alterada</h1>
          <p className="mb-6 text-sm text-slate-600">
            Por segurança, encerramos as sessões abertas em outros aparelhos. Se você usa a verificação em duas etapas, ela continua valendo.
          </p>
          <Btn className="w-full" onClick={irParaLogin}>
            Ir para o login
          </Btn>
        </div>
      )}

      {fase === 'form' && (
        <form onSubmit={salvar} noValidate>
          <h1 className="mb-1 text-2xl font-semibold text-slate-900">Crie uma nova senha</h1>
          <p className="mb-6 text-sm text-slate-600">Use uma senha que você não usa em outros sites.</p>
          <Aviso>{erro}</Aviso>
          <Input
            id="rs-senha"
            label="Nova senha"
            icone="lock"
            type={ver ? 'text' : 'password'}
            autoComplete="new-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            erro={tentou && erros.senha}
            aria-describedby="regras-nova"
          />
          <RegrasSenha id="regras-nova" senha={senha} ver={ver} setVer={setVer} />
          <Input
            id="rs-conf"
            label="Confirmar nova senha"
            icone="lock"
            type={ver ? 'text' : 'password'}
            autoComplete="new-password"
            value={conf}
            onChange={(e) => setConf(e.target.value)}
            erro={tentou && erros.conf}
          />
          <Btn type="submit" className="mt-2 w-full" carregando={carregando}>
            Salvar nova senha
          </Btn>
        </form>
      )}
    </LayoutPublico>
  )
}
