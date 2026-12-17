import { useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useSair, useSessao } from '../../auth/sessao'
import { ANO_ATUAL } from '../../lib/datas'
import { NOME_PAPEL } from '../../lib/papeis'
import { Avatar, Badge, Btn, Icon, Modal } from '../ui'

type ItemNav = readonly [to: string, rotulo: string, icone: string]

const NAV_EQUIPE: readonly ItemNav[] = [
  ['/painel', 'Painel', 'grid'],
  ['/agenda', 'Agenda', 'calendar'],
  ['/cadastros', 'Pacientes e médicos', 'people'],
]
const NAV_ADMIN: readonly ItemNav[] = [['/pedidos-do-titular', 'Pedidos do titular', 'inbox']]
// Paciente: só as telas dele (spec telas-do-paciente).
const NAV_PACIENTE: readonly ItemNav[] = [
  ['/painel', 'Início', 'house'],
  ['/consultas', 'Minhas consultas', 'calendar-check'],
  ['/documentos', 'Meus documentos', 'file-earmark-medical'],
  ['/privacidade', 'Privacidade e termos', 'file-earmark-lock'],
]

function navDe(roles: readonly string[]): readonly ItemNav[] {
  if (roles.includes('Patient') && roles.length === 1) return NAV_PACIENTE
  return roles.includes('Admin') ? [...NAV_EQUIPE, ...NAV_ADMIN] : NAV_EQUIPE
}

type Props = { titulo: string; sub?: ReactNode; acao?: ReactNode; children: ReactNode }

/** Casco único das telas logadas: faixa azul-petróleo com título e ação, navegação horizontal e conteúdo. */
export function Casco({ titulo, sub, acao, children }: Props) {
  const { data: me } = useSessao()
  const sair = useSair()
  const [menu, setMenu] = useState(false)
  const [conta, setConta] = useState(false)
  if (!me) return null
  const NAV = navDe(me.roles)

  const classeTopo = ({ isActive }: { isActive: boolean }) =>
    `inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-200 ${
      isActive ? 'bg-white text-marca-900' : 'text-teal-50 hover:bg-white/10'
    }`
  const classeMenu = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3 py-3 font-medium ${isActive ? 'bg-marca-50 text-marca-900' : 'text-slate-800 hover:bg-slate-50'}`

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-marca-900"
      >
        Pular para o conteúdo
      </a>
      <header className="relative overflow-clip bg-marca-900 text-white">
        <div className="pointer-events-none absolute -right-24 -top-32 h-80 w-80 rounded-full bg-teal-400/20 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto flex max-w-6xl items-center gap-3 px-4 pt-4 sm:px-6">
          <NavLink
            to="/painel"
            className="flex items-center gap-2 rounded-lg text-lg font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-200"
          >
            <Icon name="heart-pulse" className="text-teal-300" /> Telemed
          </NavLink>
          <nav aria-label="Principal" className="ml-4 hidden flex-1 items-center gap-1 md:flex">
            {NAV.map(([to, t, i]) => (
              <NavLink key={to} to={to} className={classeTopo}>
                <Icon name={i} />
                {t}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <button
              type="button"
              onClick={() => setConta(true)}
              aria-label={`Minha conta: ${me.fullName}`}
              className="flex items-center gap-2 rounded-full p-1 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-200 md:pr-3"
            >
              <Avatar nome={me.fullName} tamanho="h-9 w-9 text-xs" tom="bg-teal-300 text-marca-900" />
              <span className="hidden text-sm font-medium lg:inline">{me.fullName}</span>
            </button>
            <button
              type="button"
              onClick={() => setMenu(true)}
              aria-label="Abrir menu"
              className="grid h-10 w-10 place-items-center rounded-lg hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-200 md:hidden"
            >
              <Icon name="list" className="text-xl" />
            </button>
          </div>
        </div>
        <div className="relative mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 px-4 pb-7 pt-7 sm:px-6">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold leading-tight sm:text-3xl">{titulo}</h1>
            {sub && <p className="mt-1 text-teal-50">{sub}</p>}
          </div>
          {acao}
        </div>
      </header>

      <main id="conteudo" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-6 focus:outline-none sm:px-6">
        {children}
      </main>
      <footer className="mx-auto max-w-6xl px-4 pb-10 pt-2 text-xs text-slate-500 sm:px-6">
        <Icon name="shield-check" /> Dados de saúde protegidos · © {ANO_ATUAL} Telemed
      </footer>

      <Modal open={menu} onClose={() => setMenu(false)} title="Menu" largura="420px">
        <nav aria-label="Principal (celular)" className="space-y-1">
          {NAV.map(([to, t, i]) => (
            <NavLink key={to} to={to} className={classeMenu} onClick={() => setMenu(false)}>
              <Icon name={i} />
              {t}
            </NavLink>
          ))}
          <NavLink to="/seguranca" className={classeMenu} onClick={() => setMenu(false)}>
            <Icon name="shield-lock" />
            Segurança da conta
          </NavLink>
        </nav>
        <Btn variante="s" className="mt-4 w-full" onClick={sair}>
          <Icon name="box-arrow-right" /> Sair
        </Btn>
      </Modal>

      <Modal open={conta} onClose={() => setConta(false)} title="Minha conta" largura="420px">
        <div className="mb-4 flex items-center gap-3">
          <Avatar nome={me.fullName} tamanho="h-12 w-12" />
          <div className="min-w-0">
            <p className="font-semibold text-slate-900">{me.fullName}</p>
            <p className="truncate text-sm text-slate-600">{me.email}</p>
          </div>
        </div>
        <div className="mb-4 flex flex-wrap gap-1.5">
          {me.roles.map((p) => (
            <Badge key={p} tom="marca">
              {NOME_PAPEL[p] ?? p}
            </Badge>
          ))}
          <Badge tom={me.twoFactorEnabled ? 'ok' : 'alerta'} icone={me.twoFactorEnabled ? 'shield-check' : 'shield-lock'}>
            2FA {me.twoFactorEnabled ? 'ativo' : 'desativado'}
          </Badge>
        </div>
        <div className="grid gap-2">
          <NavLink
            to="/seguranca"
            onClick={() => setConta(false)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-white px-4 font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-marca-700/30"
          >
            <Icon name="shield-lock" /> Segurança da conta
          </NavLink>
          <Btn variante="s" onClick={sair}>
            <Icon name="box-arrow-right" /> Sair
          </Btn>
        </div>
      </Modal>
    </div>
  )
}
