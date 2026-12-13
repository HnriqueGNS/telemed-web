import { Icon } from '../../components/ui'
import { ANO_ATUAL } from '../../lib/datas'

function Ilustracao() {
  return (
    <svg viewBox="0 0 320 220" className="w-full max-w-sm" aria-hidden="true">
      <rect x="10" y="20" width="300" height="180" rx="18" fill="#ffffff" fillOpacity=".08" stroke="#ffffff" strokeOpacity=".25" />
      <rect x="26" y="36" width="180" height="148" rx="12" fill="#ffffff" fillOpacity=".1" />
      <circle cx="116" cy="92" r="24" fill="#5eead4" fillOpacity=".9" />
      <path d="M72 168c6-26 26-40 44-40s38 14 44 40" fill="#5eead4" fillOpacity=".9" />
      <rect x="218" y="36" width="76" height="62" rx="10" fill="#ffffff" fillOpacity=".14" />
      <circle cx="256" cy="60" r="12" fill="#fde68a" />
      <path d="M236 92c3-12 11-18 20-18s17 6 20 18" fill="#fde68a" />
      <path d="M218 140h18l8-18 12 34 10-24 6 8h22" fill="none" stroke="#5eead4" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const GARANTIAS = [
  ['shield-lock', 'Dados sensíveis criptografados'],
  ['fingerprint', 'Verificação em duas etapas para profissionais'],
  ['building-lock', 'Cada clínica só enxerga os próprios dados'],
] as const

/** Painel de marca do Acesso: coluna à esquerda no desktop, faixa curta no celular. */
export function PainelMarca() {
  return (
    <aside className="relative overflow-clip bg-marca-900 px-6 py-6 text-white lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12">
      <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-teal-400/20 blur-3xl" aria-hidden="true" />
      <p className="relative flex items-center gap-2 text-lg font-semibold">
        <Icon name="heart-pulse" className="text-teal-300" /> Telemed
      </p>
      <div className="relative hidden lg:block">
        <Ilustracao />
        <p className="mt-8 max-w-md text-3xl font-semibold leading-tight">Atendimento de qualquer lugar, com o cuidado de sempre.</p>
        <ul className="mt-6 space-y-3 text-teal-50">
          {GARANTIAS.map(([i, t]) => (
            <li key={t} className="flex items-center gap-3">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/10">
                <Icon name={i} />
              </span>
              {t}
            </li>
          ))}
        </ul>
      </div>
      <p className="relative mt-2 text-sm text-teal-100 lg:hidden">Atendimento de qualquer lugar, com o cuidado de sempre.</p>
      <p className="relative hidden text-xs text-teal-200/80 lg:block">© {ANO_ATUAL} Telemed</p>
    </aside>
  )
}
