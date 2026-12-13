import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { authApi } from '../../api/auth'
import { ErroApi } from '../../api/cliente'
import { Aviso, Btn, Icon, Input } from '../../components/ui'
import { emailValido, guidValido } from '../../lib/validacao'
import { LayoutPublico, Selo } from './recuperacao'
import { useLinkDoEmail } from './linkDoEmail'

type Fase = 'confirmando' | 'confirmado' | 'invalido' | 'falha'

/** Página do link de confirmação do cadastro (/confirmar-email?u=&t=). */
export function TelaConfirmarEmail() {
  const navigate = useNavigate()
  const { userId, token } = useLinkDoEmail()
  const [fase, setFase] = useState<Fase>(guidValido(userId) && token ? 'confirmando' : 'invalido')
  const [tentativa, setTentativa] = useState(0)
  const [email, setEmail] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)
  // O StrictMode monta duas vezes: a confirmação vai uma vez por tentativa.
  const enviada = useRef(-1)

  useEffect(() => {
    if (fase !== 'confirmando' || enviada.current === tentativa) return
    enviada.current = tentativa
    authApi
      .confirmarEmail(userId, token)
      .then(() => setFase('confirmado'))
      .catch((err: unknown) => setFase(err instanceof ErroApi && err.sinais.invalidLink === true ? 'invalido' : 'falha'))
  }, [fase, tentativa, userId, token])

  const irParaLogin = () => navigate('/acesso', { replace: true })

  async function pedirNovo(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (!emailValido(email)) return setErro('Informe um e-mail válido.')
    setCarregando(true)
    try {
      await authApi.reenviarConfirmacao(email.trim())
      setEnviado(true)
    } catch (err) {
      setErro(err instanceof ErroApi ? err.message : 'Algo deu errado. Tente de novo em instantes.')
    } finally {
      setCarregando(false)
    }
  }

  return (
    <LayoutPublico>
      {fase === 'confirmando' && (
        <div role="status">
          <Selo icone="arrow-repeat" tom="marca" />
          <h1 className="text-2xl font-semibold text-slate-900">Confirmando seu e-mail…</h1>
        </div>
      )}

      {fase === 'confirmado' && (
        <div>
          <Selo icone="envelope-check" tom="ok" />
          <h1 className="mb-1 text-2xl font-semibold text-slate-900">E-mail confirmado</h1>
          <p className="mb-6 text-sm text-slate-600">Sua conta está pronta. Entre com o e-mail e a senha que você cadastrou.</p>
          <Btn className="w-full" onClick={irParaLogin}>
            Entrar
          </Btn>
        </div>
      )}

      {fase === 'falha' && (
        <div role="alert">
          <Selo icone="wifi-off" tom="alerta" />
          <h1 className="mb-1 text-2xl font-semibold text-slate-900">Não foi possível confirmar agora</h1>
          <p className="mb-6 text-sm text-slate-600">Verifique a conexão e tente de novo. O link continua valendo.</p>
          <Btn
            className="w-full"
            onClick={() => {
              setFase('confirmando')
              setTentativa((t) => t + 1)
            }}
          >
            Tentar de novo
          </Btn>
        </div>
      )}

      {fase === 'invalido' && (
        <div>
          <Selo icone="hourglass-bottom" tom="alerta" />
          <h1 className="mb-1 text-2xl font-semibold text-slate-900">Link de confirmação inválido ou expirado</h1>
          <p className="mb-6 text-sm text-slate-600">Informe seu e-mail para receber um link novo.</p>
          {enviado ? (
            <Aviso tom="ok">Se houver uma conta aguardando confirmação com este e-mail, enviamos um link novo.</Aviso>
          ) : (
            <form onSubmit={pedirNovo} noValidate>
              <Aviso>{erro}</Aviso>
              <Input id="ce-email" label="E-mail" icone="envelope" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
              <Btn type="submit" className="w-full" carregando={carregando}>
                Enviar novo link
              </Btn>
            </form>
          )}
          <Btn variante="s" className="mt-3 w-full" onClick={irParaLogin}>
            <Icon name="arrow-left" /> Voltar para o login
          </Btn>
        </div>
      )}
    </LayoutPublico>
  )
}
