import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { authApi } from '../../api/auth'
import { ErroApi } from '../../api/cliente'
import { CHAVE_ME, useSessao } from '../../auth/sessao'
import { Casco } from '../../components/casco/Casco'
import { Avatar, Aviso, Badge, Btn, Cartao, Icon, Input, Modal, OlhoSenha, OtpInput, Vazio } from '../../components/ui'
import { NOME_PAPEL, exige2fa } from '../../lib/papeis'
import { Configurar2FA } from '../acesso/Configurar2FA'

const BOAS_PRATICAS = [
  ['shield-check', 'Nunca compartilhe o código do autenticador, nem com a equipe da clínica.'],
  ['key', 'Cada código de recuperação vale uma única vez.'],
  ['phone', 'Trocou de celular? Desative e ative de novo para gerar outra chave.'],
] as const

/** Segurança da conta: ativar e desativar a verificação em duas etapas, e ver os dados de acesso. */
export function TelaSeguranca() {
  const client = useQueryClient()
  const { data: me } = useSessao()
  const [ativando, setAtivando] = useState(false)
  const [desativando, setDesativando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [senha, setSenha] = useState('')
  const [ver, setVer] = useState(false)
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  if (!me) return null
  const obrigatorio = exige2fa(me)
  const ativo = me.twoFactorEnabled

  const recarregarSessao = () => client.invalidateQueries({ queryKey: CHAVE_ME })
  // 401 no meio de uma ação: a sessão caiu. Sem "me", a rota protegida leva de volta ao Acesso.
  const sessaoExpirada = () => client.setQueryData(CHAVE_ME, null)

  function abrirDesativar() {
    setErro('')
    setSenha('')
    setCodigo('')
    setDesativando(true)
  }

  async function desativar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (!senha || codigo.length < 6) return setErro('Informe a senha e o código de 6 dígitos.')
    setCarregando(true)
    try {
      await authApi.desativar2fa(senha, codigo)
      setDesativando(false)
      setSenha('')
      setCodigo('')
      setAviso('Verificação em duas etapas desativada.')
      await recarregarSessao()
    } catch (err) {
      if (err instanceof ErroApi && err.status === 401) return sessaoExpirada()
      setErro(err instanceof ErroApi ? err.message : 'Não foi possível desativar. Tente de novo.')
      setCodigo('')
    } finally {
      setCarregando(false)
    }
  }

  return (
    <Casco titulo="Segurança da conta" sub="Verificação em duas etapas e dados de acesso">
      <Aviso tom="ok">{aviso}</Aviso>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Cartao
          titulo="Verificação em duas etapas"
          acao={
            // Durante a ativação o selo some: a sessão só é recarregada quando a pessoa conclui.
            ativando ? undefined : ativo ? (
              <Badge tom="ok" icone="shield-check">
                Ativa
              </Badge>
            ) : (
              <Badge tom="alerta" icone="exclamation-triangle">
                Desativada
              </Badge>
            )
          }
        >
          {ativando ? (
            <Configurar2FA
              email={me.email}
              onCancelar={() => setAtivando(false)}
              onSessaoExpirada={sessaoExpirada}
              onConcluir={() => {
                setAtivando(false)
                setAviso('Verificação em duas etapas ativada.')
                void recarregarSessao()
              }}
            />
          ) : ativo ? (
            <div>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-emerald-50 text-2xl text-emerald-700" aria-hidden="true">
                  <Icon name="phone" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900">Aplicativo autenticador</p>
                  <p className="text-sm text-slate-600">A cada login pedimos o código de 6 dígitos gerado no seu celular.</p>
                </div>
              </div>
              <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
                  <dt className="text-sm text-slate-600">Códigos de recuperação</dt>
                  <dd className="mt-1 font-semibold text-slate-900">Gerados na ativação, de uso único</dd>
                </div>
                <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
                  <dt className="text-sm text-slate-600">Exigência</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {obrigatorio ? 'Obrigatória para médicos e administradores' : 'Opcional para o seu perfil'}
                  </dd>
                </div>
              </dl>
              <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
                <Btn variante="s" type="button" onClick={abrirDesativar} disabled={obrigatorio} aria-describedby={obrigatorio ? 'obrigatorio' : undefined}>
                  Desativar
                </Btn>
                {obrigatorio && (
                  <p id="obrigatorio" className="text-sm text-slate-600">
                    Não é possível desativar: o seu perfil exige a verificação em duas etapas.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <Vazio
              icone="shield-lock"
              titulo="Proteja sua conta com um segundo fator"
              texto="Além da senha, pediremos um código do seu celular a cada login."
              acao={
                <Btn
                  type="button"
                  onClick={() => {
                    setAviso('')
                    setAtivando(true)
                  }}
                >
                  <Icon name="shield-lock" /> Ativar agora
                </Btn>
              }
            />
          )}
        </Cartao>

        <div className="space-y-6">
          <Cartao titulo="Sua conta">
            <div className="flex items-center gap-3">
              <Avatar nome={me.fullName} />
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{me.fullName}</p>
                <p className="truncate text-sm text-slate-600">{me.email}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {me.roles.map((r) => (
                <Badge key={r} tom="marca">
                  {NOME_PAPEL[r]}
                </Badge>
              ))}
            </div>
          </Cartao>
          <Cartao titulo="Boas práticas">
            <ul className="space-y-3 text-sm text-slate-700">
              {BOAS_PRATICAS.map(([icone, texto]) => (
                <li key={texto} className="flex gap-2.5">
                  <Icon name={icone} className="mt-0.5 text-marca-700" />
                  {texto}
                </li>
              ))}
            </ul>
          </Cartao>
        </div>
      </div>

      <Modal
        open={desativando}
        onClose={() => setDesativando(false)}
        title="Desativar verificação em duas etapas"
        sub="Confirme com a sua senha e um código do aplicativo."
        footer={
          <>
            <Btn variante="s" type="button" onClick={() => setDesativando(false)}>
              Cancelar
            </Btn>
            <Btn variante="perigo" form="f-desativar" carregando={carregando}>
              Desativar
            </Btn>
          </>
        }
      >
        <form id="f-desativar" onSubmit={desativar} noValidate>
          <Aviso tom="alerta">Sem o segundo fator, sua conta fica protegida só pela senha.</Aviso>
          <Aviso>{erro}</Aviso>
          <Input
            id="d-senha"
            label="Senha"
            type={ver ? 'text' : 'password'}
            autoComplete="current-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            sufixo={<OlhoSenha ver={ver} setVer={setVer} />}
          />
          <p className="mb-1.5 text-sm font-medium text-slate-800">Código do aplicativo</p>
          <OtpInput value={codigo} onChange={setCodigo} autoFocus={false} invalid={!!erro} />
          <p className="mt-4 text-sm text-slate-600">Sem acesso ao aplicativo? Fale com o administrador da clínica.</p>
        </form>
      </Modal>
    </Casco>
  )
}
