import QRCode from 'qrcode'
import { useCallback, useEffect, useRef, useState } from 'react'
import { authApi, type Setup2fa } from '../../api/auth'
import { ErroApi } from '../../api/cliente'
import { Aviso, Btn, Copiar, Etapas, Icon, OtpInput } from '../../components/ui'

type Props = {
  email: string
  /** Versão para a coluna estreita do Acesso. */
  compacto?: boolean
  onConcluir: () => void
  onCancelar?: () => void
  /** A API devolveu 401 no meio da ativação: a sessão caiu e a pessoa precisa entrar de novo. */
  onSessaoExpirada: () => void
}

function baixarCodigos(email: string, codigos: string[]) {
  const texto = ['Telemed · códigos de recuperação', `Conta: ${email}`, 'Cada código vale uma única vez.', '', ...codigos, ''].join('\n')
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: 'telemed-codigos-de-recuperacao.txt' })
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Ativação do 2FA (TOTP) em três etapas: escanear, confirmar e guardar os códigos de recuperação.
 * Usado no primeiro acesso de médico/admin e, depois, na tela de Segurança.
 */
export function Configurar2FA({ email, compacto, onConcluir, onCancelar, onSessaoExpirada }: Props) {
  const [passo, setPasso] = useState(0)
  const [setup, setSetup] = useState<Setup2fa | null>(null)
  const [qr, setQr] = useState('')
  const [erroSetup, setErroSetup] = useState('')
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [codigos, setCodigos] = useState<string[]>([])
  const [guardei, setGuardei] = useState(false)

  // Cada chamada de setup gera uma chave nova no servidor: chamar uma vez só, inclusive no StrictMode.
  const iniciado = useRef(false)
  const gerarChave = useCallback(async () => {
    setErroSetup('')
    try {
      const s = await authApi.setup2fa()
      setSetup(s)
      setQr(await QRCode.toDataURL(s.otpauthUri, { margin: 1, width: 320, errorCorrectionLevel: 'M' }))
    } catch (e) {
      if (e instanceof ErroApi && e.status === 409) return onConcluir() // 2FA já estava ativo
      if (e instanceof ErroApi && e.status === 401) return onSessaoExpirada()
      setErroSetup(e instanceof ErroApi ? e.message : 'Não foi possível gerar a chave. Tente de novo.')
    }
  }, [onConcluir, onSessaoExpirada])

  useEffect(() => {
    if (iniciado.current) return
    iniciado.current = true
    void gerarChave()
  }, [gerarChave])

  async function confirmar(c: string) {
    setErro('')
    setCarregando(true)
    try {
      const r = await authApi.ativar2fa(c)
      setCodigos(r.recoveryCodes)
      setPasso(2)
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) return onSessaoExpirada()
      setErro(e instanceof ErroApi ? e.message : 'Código inválido.')
      setCodigo('')
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div>
      <div className="mb-6">
        <Etapas itens={['Escanear', 'Confirmar', 'Guardar códigos']} atual={passo} rotulo="Etapas da ativação" />
      </div>

      {passo === 0 && (
        <div>
          <p className="mb-5 text-slate-700">
            Abra o aplicativo autenticador (Google Authenticator, Microsoft Authenticator ou outro compatível com TOTP) e escaneie o código abaixo.
          </p>
          <Aviso>{erroSetup}</Aviso>
          {erroSetup ? (
            <Btn variante="s" type="button" onClick={() => void gerarChave()}>
              <Icon name="arrow-repeat" /> Tentar de novo
            </Btn>
          ) : (
            <div className={`flex flex-col items-center gap-6 rounded-xl bg-slate-50 p-5 ring-1 ring-slate-200 ${compacto ? '' : 'sm:flex-row sm:items-start'}`}>
              {qr ? (
                <img src={qr} width={168} height={168} alt="QR code para cadastrar o Telemed no aplicativo autenticador" className="rounded-lg bg-white p-1 ring-1 ring-slate-200" />
              ) : (
                <div className="grid h-[168px] w-[168px] place-items-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200" role="status">
                  <Icon name="arrow-repeat" className="animate-spin text-xl" />
                  <span className="sr-only">Gerando o QR code…</span>
                </div>
              )}
              <div className="w-full min-w-0">
                <p className="text-sm font-semibold text-slate-900">Não consegue escanear?</p>
                <p className="mb-3 text-sm text-slate-600">
                  Digite esta chave no aplicativo, com o e-mail <span className="break-all font-medium text-slate-800">{email}</span>:
                </p>
                {setup && (
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="rounded-lg bg-white px-3 py-2 font-mono text-sm tracking-wider text-slate-900 ring-1 ring-slate-200">{setup.sharedKey}</code>
                    <Copiar texto={setup.sharedKey.replace(/\s/g, '')} rotulo="Copiar chave" />
                  </div>
                )}
              </div>
            </div>
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            {onCancelar && (
              <Btn variante="s" type="button" onClick={onCancelar}>
                Cancelar
              </Btn>
            )}
            <Btn type="button" disabled={!setup} onClick={() => setPasso(1)}>
              Já escaneei <Icon name="arrow-right" />
            </Btn>
          </div>
        </div>
      )}

      {passo === 1 && (
        <div>
          <p className="mb-5 text-slate-700">Digite o código de 6 dígitos que aparece no aplicativo para confirmar que tudo funcionou.</p>
          <Aviso>{erro}</Aviso>
          <div className="max-w-sm">
            <OtpInput value={codigo} onChange={setCodigo} onComplete={confirmar} disabled={carregando} invalid={!!erro} />
          </div>
          <p className="mt-3 h-5 text-sm text-slate-600" aria-live="polite">
            {carregando ? 'Verificando…' : ''}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Btn
              variante="s"
              type="button"
              onClick={() => {
                setErro('')
                setPasso(0)
              }}
            >
              <Icon name="arrow-left" /> Voltar ao QR code
            </Btn>
          </div>
        </div>
      )}

      {passo === 2 && (
        <div>
          <Aviso tom="ok">Verificação em duas etapas ativada.</Aviso>
          <p className="mb-1 font-semibold text-slate-900">Guarde seus códigos de recuperação</p>
          <p className="mb-4 text-sm text-slate-600">
            Se perder o celular, cada código permite entrar uma única vez. <b>Eles não serão exibidos de novo</b>: guarde num gerenciador de senhas ou em papel, em local
            seguro.
          </p>
          <ul className={`mb-4 grid gap-2 font-mono text-sm ${compacto ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-5'}`} aria-label="Códigos de recuperação">
            {codigos.map((c) => (
              <li key={c} className="rounded-lg bg-slate-50 px-2 py-2 text-center tracking-wide text-slate-900 ring-1 ring-slate-200">
                {c}
              </li>
            ))}
          </ul>
          <div className="mb-5 flex flex-wrap gap-2">
            <Copiar texto={codigos.join('\n')} rotulo={`Copiar os ${codigos.length} códigos`} />
            <Btn type="button" variante="s" tamanho="sm" onClick={() => baixarCodigos(email, codigos)}>
              <Icon name="download" /> Baixar .txt
            </Btn>
          </div>
          <label className="mb-5 flex cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" checked={guardei} onChange={(e) => setGuardei(e.target.checked)} className="mt-0.5 h-5 w-5 accent-marca-700" />
            <span>Guardei meus códigos de recuperação em local seguro.</span>
          </label>
          <Btn type="button" disabled={!guardei} onClick={onConcluir}>
            Concluir
          </Btn>
        </div>
      )}
    </div>
  )
}
