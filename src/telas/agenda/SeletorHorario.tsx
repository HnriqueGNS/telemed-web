import { useQuery, type QueryKey } from '@tanstack/react-query'
import { useState } from 'react'
import { Aviso, Icon } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { diaNaClinica, hojeNaClinica, horaNaClinica, rotuloDia, somarDias } from '../../lib/horario'

/**
 * Dia e horário livre, de 7 em 7 dias (usado pela equipe e pelo paciente). Os horários vêm da API em UTC
 * e aparecem no fuso da clínica. ultimoDia limita a navegação (o paciente marca até 60 dias à frente).
 */
export function SeletorHorario({
  chave,
  buscar,
  filtrar = () => true,
  diaInicial,
  ultimoDia,
  horario,
  onHorario,
}: {
  chave: (de: string, ate: string) => QueryKey
  buscar: (de: string, ate: string, signal?: AbortSignal) => Promise<string[]>
  filtrar?: (h: string) => boolean
  diaInicial?: string
  ultimoDia?: string
  horario: string | null
  onHorario: (iso: string) => void
}) {
  const hoje = hojeNaClinica()
  const [inicio, setInicio] = useState(() => (diaInicial && diaInicial > hoje ? diaInicial : hoje))
  const [dia, setDia] = useState<string | null>(null)
  const fim = ultimoDia && somarDias(inicio, 6) > ultimoDia ? ultimoDia : somarDias(inicio, 6)
  const horarios = useQuery({ queryKey: chave(inicio, fim), queryFn: ({ signal }) => buscar(inicio, fim, signal) })
  const livres = (horarios.data ?? []).filter(filtrar)
  const porDia = (d: string) => livres.filter((h) => diaNaClinica(h) === d)
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(inicio, i)).filter((d) => d <= fim)
  const diaAtivo = dia && dias.includes(dia) ? dia : (dias.find((d) => porDia(d).length) ?? dias[0])
  const podeAvancar = !ultimoDia || somarDias(inicio, 7) <= ultimoDia
  const SETA =
    'grid h-8 w-8 place-items-center rounded-lg ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700'

  return (
    <>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-800">Dia</p>
        <div className="flex gap-1">
          <button
            type="button"
            aria-label="Semana anterior"
            disabled={inicio <= hoje}
            onClick={() => setInicio(inicio > somarDias(hoje, 7) ? somarDias(inicio, -7) : hoje)}
            className={SETA}
          >
            <Icon name="chevron-left" />
          </button>
          <button type="button" aria-label="Próxima semana" disabled={!podeAvancar} onClick={() => setInicio(somarDias(inicio, 7))} className={SETA}>
            <Icon name="chevron-right" />
          </button>
        </div>
      </div>
      <div className="mb-4 grid grid-cols-4 gap-2 sm:grid-cols-7" role="group" aria-label="Dia">
        {dias.map((d) => {
          const n = porDia(d).length
          return (
            <button
              key={d}
              type="button"
              aria-pressed={diaAtivo === d}
              onClick={() => setDia(d)}
              className={`rounded-lg px-2 py-2 text-sm font-semibold ring-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700 ${diaAtivo === d ? 'bg-marca-700 text-white ring-marca-700' : n ? 'bg-white text-slate-800 ring-slate-300 hover:bg-slate-50' : 'bg-slate-50 text-slate-500 ring-slate-200'}`}
            >
              <span className="block">{rotuloDia(d, { weekday: 'short' }).replace('.', '')}</span>
              <span className="block tabular-nums">{rotuloDia(d, { day: '2-digit', month: '2-digit' })}</span>
              <span className={`block text-xs font-normal ${diaAtivo === d ? 'text-teal-50' : ''}`}>
                {horarios.isSuccess ? `${n} livre${n === 1 ? '' : 's'}` : '…'}
              </span>
            </button>
          )
        })}
      </div>
      <p className="mb-1.5 text-sm font-medium text-slate-800">Horário livre</p>
      {horarios.isPending && <p className="text-sm text-slate-600">Carregando horários…</p>}
      {horarios.isError && <Aviso>{mensagemErro(horarios.error)}</Aviso>}
      {horarios.isSuccess && porDia(diaAtivo).length === 0 && <p className="text-sm text-slate-600">Sem horários livres neste dia. Escolha outro.</p>}
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" role="group" aria-label="Horários">
        {porDia(diaAtivo).map((h) => (
          <button
            key={h}
            type="button"
            aria-pressed={horario === h}
            onClick={() => onHorario(h)}
            className={`h-10 rounded-lg text-sm font-semibold tabular-nums ring-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700 ${horario === h ? 'bg-marca-700 text-white ring-marca-700' : 'bg-white text-slate-800 ring-slate-300 hover:bg-slate-50'}`}
          >
            {horaNaClinica(h)}
          </button>
        ))}
      </div>
    </>
  )
}
