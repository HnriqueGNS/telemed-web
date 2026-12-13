import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { authApi } from '../../api/auth'
import { ErroApi } from '../../api/cliente'
import { Aviso, Btn, Icon, Input, linkClasse } from '../../components/ui'
import { REGRAS_SENHA, emailValido } from '../../lib/validacao'
import { PainelMarca } from './PainelMarca'
import { mascaraEmail } from './linkDoEmail'

/** Validade do link de senha definida na API (decisão 6 da spec). */
export const LINK_SENHA_MINUTOS = 30
const ESPERA_REENVIO_S = 60

const mensagem = (e: unknown) => (e instanceof ErroApi ? e.message : 'Algo deu errado. Tente de novo em instantes.')

function useEspera(segundos: number, inicial: number) {
  const [resta, setResta] = useState(inicial)
  useEffect(() => {
    if (!resta) return
    const t = setTimeout(() => setResta((r) => r - 1), 1000)
    return () => clearTimeout(t)
  }, [resta])
  return [resta, () => setResta(segundos)] as const
}

/** Reenvio com espera de 60 s entre pedidos. */
export function BtnReenviar({ onReenviar, esperar = true }: { onReenviar: () => Promise<void>; esperar?: boolean }) {
  const [resta, iniciar] = useEspera(ESPERA_REENVIO_S, esperar ? ESPERA_REENVIO_S : 0)
  const [carregando, setCarregando] = useState(false)
  return (
    <Btn
      variante="s"
      type="button"
      disabled={resta > 0}
      carregando={carregando}
      onClick={async () => {
        setCarregando(true)
        try {
          await onReenviar()
        } finally {
          setCarregando(false)
          iniciar()
        }
      }}
    >
      <Icon name="arrow-clockwise" /> {resta > 0 ? `Reenviar em ${resta} s` : 'Reenviar e-mail'}
    </Btn>
  )
}

/** Conteúdo do popup "Esqueci minha senha": a resposta é sempre a mesma, exista a conta ou não. */
export function EsqueciSenha({ emailInicial }: { emailInicial: string }) {
  const [email, setEmail] = useState(emailInicial)
  const [enviado, setEnviado] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [carregando, setCarregando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (!emailValido(email)) return setErro('Informe um e-mail válido.')
    setCarregando(true)
    try {
      await authApi.esqueciSenha(email.trim())
      setEnviado(email.trim().toLowerCase())
    } catch (err) {
      setErro(mensagem(err))
    } finally {
      setCarregando(false)
    }
  }

  if (enviado) {
    return (
      <div>
        <div role="status" className="mb-4 flex items-start gap-3 rounded-xl bg-marca-50 p-4 text-marca-900 ring-1 ring-marca-100">
          <Icon name="envelope-check" className="mt-0.5 text-xl text-marca-700" />
          <p className="text-sm">
            Se houver uma conta com <b>{mascaraEmail(enviado)}</b>, enviamos um link para criar uma nova senha. Ele vale por {LINK_SENHA_MINUTOS} minutos e
            só pode ser usado uma vez.
          </p>
        </div>
        <p className="mb-4 text-sm text-slate-600">Não chegou? Confira a caixa de spam ou peça de novo daqui a pouco.</p>
        <Aviso tom="ok">{aviso}</Aviso>
        <Aviso>{erro}</Aviso>
        <div className="flex flex-wrap gap-2">
          <BtnReenviar
            onReenviar={async () => {
              setAviso('')
              setErro('')
              try {
                await authApi.esqueciSenha(enviado)
                setAviso('Se a conta existir, um novo link foi enviado. O anterior deixa de valer.')
              } catch (err) {
                setErro(mensagem(err))
              }
            }}
          />
          <Btn
            variante="s"
            type="button"
            onClick={() => {
              setEnviado('')
              setAviso('')
            }}
          >
            Usar outro e-mail
          </Btn>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={enviar} noValidate>
      <p className="mb-4 text-sm text-slate-600">Informe o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.</p>
      <Aviso>{erro}</Aviso>
      <Input id="es-email" label="E-mail" icone="envelope" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
      <Btn type="submit" className="w-full" carregando={carregando}>
        Enviar link
      </Btn>
      <p className="mt-4 text-xs text-slate-600">Por segurança, a mensagem é a mesma exista ou não uma conta com este e-mail.</p>
    </form>
  )
}

/** Mostrada depois do cadastro e quando o login pede a confirmação do e-mail. */
export function ConfirmeEmail({
  email,
  acabouDeEnviar,
  onCorrigir,
  onVoltar,
}: {
  email: string
  acabouDeEnviar: boolean
  onCorrigir?: () => void
  onVoltar: () => void
}) {
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  return (
    <div>
      <span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-marca-50 text-2xl text-marca-700">
        <Icon name="envelope-open" />
      </span>
      <h1 className="mb-1 text-2xl font-semibold text-slate-900">Confirme seu e-mail</h1>
      <p className="mb-6 text-sm text-slate-600">
        {acabouDeEnviar ? 'Enviamos um link para ' : 'Sua conta ainda não foi ativada. O link de confirmação foi enviado para '}
        <b className="break-all text-slate-800">{email}</b>. Abra a mensagem e use o link para ativar a conta.
      </p>
      <Aviso tom="ok">{aviso}</Aviso>
      <Aviso>{erro}</Aviso>
      <div className="flex flex-wrap gap-2">
        <BtnReenviar
          esperar={acabouDeEnviar}
          onReenviar={async () => {
            setAviso('')
            setErro('')
            try {
              await authApi.reenviarConfirmacao(email)
              setAviso('Link de confirmação reenviado. Confira também a caixa de spam.')
            } catch (err) {
              setErro(mensagem(err))
            }
          }}
        />
        {onCorrigir && (
          <Btn variante="s" type="button" onClick={onCorrigir}>
            <Icon name="pencil" /> Corrigir o e-mail
          </Btn>
        )}
      </div>
      <button type="button" className={`${linkClasse} mt-6 text-sm`} onClick={onVoltar}>
        <Icon name="arrow-left" /> Voltar para o login
      </button>
    </div>
  )
}

export function RegrasSenha({ id, senha, ver, setVer }: { id: string; senha: string; ver: boolean; setVer: (v: boolean) => void }) {
  return (
    <div id={id} className="-mt-1 mb-4 flex flex-wrap gap-1.5" aria-label="Requisitos da senha">
      {REGRAS_SENHA.map((r) => {
        const ok = r.ok(senha)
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
  )
}

/** Páginas abertas pelos links dos e-mails: o mesmo layout do Acesso. */
export function LayoutPublico({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-white text-slate-800 lg:grid-cols-[1.05fr_1fr]">
      <PainelMarca />
      <main className="flex items-start justify-center px-5 py-8 sm:px-10 lg:items-center">
        <div className="w-full max-w-md" aria-live="polite">
          {children}
        </div>
      </main>
    </div>
  )
}

export function Selo({ icone, tom }: { icone: string; tom: 'ok' | 'alerta' | 'marca' }) {
  const cor = { ok: 'bg-emerald-50 text-emerald-700', alerta: 'bg-amber-50 text-amber-700', marca: 'bg-marca-50 text-marca-700' }[tom]
  return (
    <span className={`mb-4 grid h-12 w-12 place-items-center rounded-full text-2xl ${cor}`}>
      <Icon name={icone} className={icone === 'arrow-repeat' ? 'animate-spin' : ''} />
    </span>
  )
}
