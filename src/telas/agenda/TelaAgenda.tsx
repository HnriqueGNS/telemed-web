import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { STATUS, TIPO, MOTIVO, agendaApi, chaveConsultas, type Consulta } from '../../api/agenda'
import { CHAVE_MEDICOS, medicosApi } from '../../api/medicos'
import { useSessao } from '../../auth/sessao'
import { Casco } from '../../components/casco/Casco'
import { Abas, Avatar, Aviso, Badge, Btn, Cartao, Icon, Modal, Vazio } from '../../components/ui'
import { hojeNaClinica, horaNaClinica, inicioDaSemana, diaNaClinica, minutosNaClinica, rotuloDia, somarDias, hhmm } from '../../lib/horario'
import { CarregandoBloco, FalhaBloco } from '../cadastros/Blocos'
import { CancelarConsulta, DetalheConsulta } from './DetalheConsulta'
import { NovaConsulta, type Preenchimento } from './NovaConsulta'

type Visao = 'dia' | 'semana'

/** Agenda da clínica (spec agenda). Recepção e admin marcam, remarcam e cancelam; o médico vê só as dele. */
export function TelaAgenda() {
  const { data: me } = useSessao()
  const editor = !!me?.roles.some((r) => r === 'Reception' || r === 'Admin')
  const [visao, setVisao] = useState<Visao>(() => (typeof window !== 'undefined' && window.innerWidth < 768 ? 'dia' : 'semana'))
  // O Painel abre a agenda num dia ou já com uma consulta aberta (state da navegação).
  const location = useLocation()
  const navigate = useNavigate()
  const inicial = location.state as { dia?: string; aberta?: string } | null
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null })
  }, [location.state, location.pathname, navigate])
  const [dia, setDia] = useState(() => inicial?.dia ?? hojeNaClinica())
  const [selecionados, setSelecionados] = useState<string[] | null>(null)
  const [filtro, setFiltro] = useState(false)
  const [aberta, setAberta] = useState<string | null>(() => inicial?.aberta ?? null)
  const [cancelar, setCancelar] = useState<Consulta | null>(null)
  const [nova, setNova] = useState<Preenchimento | null>(null)
  const [aviso, setAviso] = useState('')

  const de = visao === 'dia' ? dia : inicioDaSemana(dia)
  const ate = visao === 'dia' ? dia : somarDias(de, 6)
  const consultas = useQuery({
    queryKey: chaveConsultas(de, ate),
    queryFn: ({ signal }) => agendaApi.consultas(de, ate, signal),
    placeholderData: keepPreviousData,
  })
  const medicos = useQuery({ queryKey: CHAVE_MEDICOS, queryFn: ({ signal }) => medicosApi.listar(signal), enabled: editor })
  // Médicos que aparecem no filtro: os ativos e os que têm consulta no período (inclusive desativados).
  const opcoes = useMemo(() => {
    const mapa = new Map<string, string>()
    for (const m of medicos.data ?? []) if (m.access !== 'deactivated') mapa.set(m.id, m.fullName)
    for (const c of consultas.data ?? []) mapa.set(c.doctorId, c.doctorName)
    return [...mapa].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome))
  }, [medicos.data, consultas.data])

  const visiveis = (consultas.data ?? []).filter((c) => !selecionados || selecionados.includes(c.doctorId))
  const doDia = (d: string) => visiveis.filter((c) => diaNaClinica(c.startsAt) === d).sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const selecionada = (consultas.data ?? []).find((c) => c.id === aberta) ?? null
  const passo = visao === 'dia' ? 1 : 7
  const hoje = hojeNaClinica()
  const periodo =
    visao === 'dia'
      ? rotuloDia(dia)
      : `${rotuloDia(de, { day: 'numeric', month: 'short' })} a ${rotuloDia(ate, { day: 'numeric', month: 'short', year: 'numeric' })}`

  return (
    <Casco
      titulo="Agenda"
      sub={editor ? 'Consultas da clínica' : 'Suas consultas'}
      acao={
        editor ? (
          <Btn variante="claro" onClick={() => setNova({})}>
            <Icon name="plus-lg" /> Nova consulta
          </Btn>
        ) : undefined
      }
    >
      <Aviso tom="ok">{aviso}</Aviso>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={visao === 'dia' ? 'Dia anterior' : 'Semana anterior'}
            onClick={() => setDia(somarDias(dia, -passo))}
            className={SETA}
          >
            <Icon name="chevron-left" />
          </button>
          <Btn variante="s" tamanho="sm" className="!h-10" onClick={() => setDia(hoje)}>
            Hoje
          </Btn>
          <button
            type="button"
            aria-label={visao === 'dia' ? 'Próximo dia' : 'Próxima semana'}
            onClick={() => setDia(somarDias(dia, passo))}
            className={SETA}
          >
            <Icon name="chevron-right" />
          </button>
        </div>
        <p className="order-last min-w-0 basis-full font-semibold text-slate-900 sm:order-none sm:basis-0 sm:flex-1" aria-live="polite">
          {periodo}
        </p>
        <Abas
          className="ml-auto sm:ml-0"
          rotulo="Visualização"
          valor={visao}
          onChange={setVisao}
          itens={[
            ['dia', 'Dia'],
            ['semana', 'Semana'],
          ]}
        />
        {editor && opcoes.length > 1 && (
          <Btn variante="s" tamanho="sm" className="!h-10" onClick={() => setFiltro(true)}>
            <Icon name="funnel" /> Médicos{' '}
            <span className="rounded-full bg-slate-100 px-1.5 text-xs">
              {selecionados ? selecionados.length : opcoes.length}/{opcoes.length}
            </span>
          </Btn>
        )}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2" aria-label="Legenda">
        {(['confirmed', 'awaiting_confirmation', 'completed', 'no_show', 'cancelled'] as const).map((s) => (
          <Badge key={s} tom={STATUS[s].tom}>
            {STATUS[s].rotulo}
          </Badge>
        ))}
        <span className="inline-flex items-center gap-1 text-xs text-slate-600">
          <Icon name="camera-video" /> Teleconsulta
        </span>
        <span className="inline-flex items-center gap-1 text-xs text-slate-600">
          <Icon name="building" /> Presencial
        </span>
      </div>

      {consultas.isPending && (
        <Cartao corpo="p-0">
          <CarregandoBloco />
        </Cartao>
      )}
      {consultas.isError && !consultas.data && (
        <Cartao corpo="p-0">
          <FalhaBloco erro={consultas.error} onTentar={() => void consultas.refetch()} />
        </Cartao>
      )}
      {consultas.data && visao === 'semana' && (
        <GradeSemana
          dias={Array.from({ length: 7 }, (_, i) => somarDias(de, i))}
          hoje={hoje}
          doDia={doDia}
          onAbrir={setAberta}
          onDia={(d) => {
            setDia(d)
            setVisao('dia')
          }}
        />
      )}
      {consultas.data && visao === 'dia' && (
        <Cartao corpo="p-2 sm:p-3">
          {doDia(dia).length === 0 ? (
            <Vazio
              icone="calendar"
              titulo="Nenhuma consulta neste dia"
              texto={editor && dia >= hoje ? 'Use "Nova consulta" para marcar um horário.' : undefined}
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {doDia(dia).map((c) => (
                <LinhaConsulta key={c.id} c={c} mostrarMedico={editor} onAbrir={() => setAberta(c.id)} />
              ))}
            </ul>
          )}
          {editor && dia >= hoje && doDia(dia).length > 0 && (
            <button type="button" onClick={() => setNova({ dia })} className={`mt-2 ${LIVRE}`}>
              <Icon name="plus-lg" /> Marcar outra consulta neste dia
            </button>
          )}
        </Cartao>
      )}

      {selecionada && !cancelar && !nova && (
        <DetalheConsulta
          key={selecionada.id}
          c={selecionada}
          editor={editor}
          onClose={() => setAberta(null)}
          onCancelar={() => setCancelar(selecionada)}
          onRemarcar={() => setNova({ remarcar: selecionada })}
          avisar={(t) => {
            setAberta(null)
            setAviso(t)
          }}
        />
      )}
      {cancelar && (
        <CancelarConsulta
          c={cancelar}
          onClose={() => setCancelar(null)}
          onCancelada={() => {
            setCancelar(null)
            setAberta(null)
            setAviso('Consulta cancelada e horário liberado. O paciente é avisado por e-mail, se já tiver criado o acesso.')
          }}
        />
      )}
      {nova && (
        <NovaConsulta
          inicial={nova}
          onClose={() => setNova(null)}
          onSalva={(c, remarcada) => {
            setNova(null)
            setAberta(null)
            setDia(diaNaClinica(c.startsAt))
            setAviso(
              `${remarcada ? 'Consulta remarcada' : 'Consulta marcada'} para ${rotuloDia(diaNaClinica(c.startsAt), { day: 'numeric', month: 'long' })} às ${horaNaClinica(c.startsAt)}. O paciente confirma a presença na conta dele.`,
            )
          }}
        />
      )}
      {filtro && (
        <FiltroMedicos
          opcoes={opcoes}
          atuais={selecionados ?? opcoes.map((o) => o.id)}
          onClose={() => setFiltro(false)}
          onAplicar={(ids) => {
            setSelecionados(ids.length === opcoes.length ? null : ids)
            setFiltro(false)
          }}
        />
      )}
    </Casco>
  )
}

const SETA =
  'grid h-10 w-10 place-items-center rounded-lg ring-1 ring-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700'
const LIVRE =
  'flex w-full items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-600 hover:border-marca-700 hover:text-marca-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700'

export function LinhaConsulta({ c, mostrarMedico, onAbrir }: { c: Consulta; mostrarMedico: boolean; onAbrir: () => void }) {
  const st = STATUS[c.status]
  const apagada = c.status === 'cancelled' || c.status === 'completed' || c.status === 'no_show'
  return (
    <li>
      <button
        type="button"
        onClick={onAbrir}
        className="group flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700 sm:gap-4"
      >
        <span className={`w-12 shrink-0 font-semibold tabular-nums ${apagada ? 'text-slate-500' : 'text-slate-900'}`}>
          {horaNaClinica(c.startsAt)}
        </span>
        <span className={`h-10 w-1 shrink-0 rounded-full ${st.barra}`} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className={`block truncate font-medium ${c.status === 'cancelled' ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
            {c.patientName}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1">
              <Icon name={TIPO[c.type].icone} />
              {TIPO[c.type].rotulo}
            </span>
            · {MOTIVO[c.reason]}
            {mostrarMedico && <> · {c.doctorName}</>}
          </span>
        </span>
        <span className="hidden sm:block">
          <Badge tom={st.tom}>{st.rotulo}</Badge>
        </span>
        <Icon name="chevron-right" className="text-slate-400 group-hover:text-slate-700" />
      </button>
    </li>
  )
}

const ALT = 48 // px por meia hora

function GradeSemana({
  dias,
  hoje,
  doDia,
  onAbrir,
  onDia,
}: {
  dias: string[]
  hoje: string
  doDia: (d: string) => Consulta[]
  onAbrir: (id: string) => void
  onDia: (d: string) => void
}) {
  const todas = dias.flatMap(doDia)
  // Das 7h às 19h, esticando para caber consultas fora desse horário.
  const inicio = Math.min(7 * 60, ...todas.map((c) => Math.floor(minutosNaClinica(c.startsAt) / 60) * 60))
  const fim = Math.max(19 * 60, ...todas.map((c) => Math.ceil((minutosNaClinica(c.startsAt) + duracao(c)) / 60) * 60))
  const px = (min: number) => ((min - inicio) / 30) * ALT
  const horas = Array.from({ length: (fim - inicio) / 60 }, (_, i) => inicio + i * 60)

  return (
    <Cartao corpo="p-0">
      <div className="overflow-x-auto">
        <div className="min-w-[860px]">
          <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-slate-200">
            <span />
            {dias.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onDia(d)}
                aria-label={`Ver ${rotuloDia(d)}`}
                className={`px-2 py-3 text-center text-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-marca-700 ${d === hoje ? 'text-marca-700' : 'text-slate-700'}`}
              >
                <span className="block text-xs uppercase">{rotuloDia(d, { weekday: 'short' }).replace('.', '')}</span>
                <span
                  className={`mx-auto mt-0.5 grid h-8 w-8 place-items-center rounded-full text-base font-semibold ${d === hoje ? 'bg-marca-700 text-white' : ''}`}
                >
                  {Number(d.slice(8))}
                </span>
              </button>
            ))}
          </div>
          <div className="relative grid grid-cols-[56px_repeat(7,minmax(0,1fr))]" style={{ height: px(fim) }}>
            <div className="relative">
              {horas.map((h) => (
                <span key={h} className="absolute right-2 -translate-y-1/2 text-xs text-slate-500" style={{ top: px(h) || 8 }}>
                  {hhmm(h)}
                </span>
              ))}
            </div>
            {dias.map((d) => {
              const lista = doDia(d)
              const raias = distribuir(lista)
              return (
                <div
                  key={d}
                  className="relative border-l border-slate-100"
                  style={{ backgroundImage: `repeating-linear-gradient(to bottom, #f1f5f9 0 1px, transparent 1px ${ALT * 2}px)` }}
                >
                  {lista.map((c) => {
                    const { raia, total } = raias.get(c.id)!
                    const ini = minutosNaClinica(c.startsAt)
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onAbrir(c.id)}
                        aria-label={`${horaNaClinica(c.startsAt)}, ${c.patientName}, ${TIPO[c.type].rotulo}, ${STATUS[c.status].rotulo}`}
                        style={{
                          top: px(ini) + 2,
                          height: Math.max(px(ini + duracao(c)) - px(ini) - 4, 22),
                          left: `calc(${(raia / total) * 100}% + 2px)`,
                          width: `calc(${100 / total}% - 4px)`,
                        }}
                        className={`absolute overflow-hidden rounded-lg border-l-4 px-2 py-1 text-left text-xs shadow-sm transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700 ${STATUS[c.status].bloco}`}
                      >
                        <span className="flex items-center gap-1 font-semibold">
                          <Icon name={TIPO[c.type].icone} />
                          {horaNaClinica(c.startsAt)}
                        </span>
                        <span className="block truncate">{c.patientName}</span>
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </Cartao>
  )
}

const duracao = (c: Consulta) => Math.round((new Date(c.endsAt).getTime() - new Date(c.startsAt).getTime()) / 60000)

/** Consultas que se sobrepõem no mesmo dia (médicos diferentes) ficam lado a lado. */
function distribuir(lista: Consulta[]) {
  const res = new Map<string, { raia: number; total: number }>()
  let grupo: { c: Consulta; raia: number }[] = []
  let fimGrupo = 0
  const fechar = () => {
    const total = Math.max(1, ...grupo.map((g) => g.raia + 1))
    for (const g of grupo) res.set(g.c.id, { raia: g.raia, total })
    grupo = []
  }
  for (const c of lista) {
    const ini = new Date(c.startsAt).getTime()
    const fim = new Date(c.endsAt).getTime()
    if (grupo.length && ini >= fimGrupo) fechar()
    const ocupadas = new Set(grupo.filter((g) => new Date(g.c.endsAt).getTime() > ini).map((g) => g.raia))
    let raia = 0
    while (ocupadas.has(raia)) raia++
    grupo.push({ c, raia })
    fimGrupo = Math.max(fimGrupo, fim)
  }
  fechar()
  return res
}

function FiltroMedicos({
  opcoes,
  atuais,
  onClose,
  onAplicar,
}: {
  opcoes: { id: string; nome: string }[]
  atuais: string[]
  onClose: () => void
  onAplicar: (ids: string[]) => void
}) {
  const [rasc, setRasc] = useState(atuais)
  return (
    <Modal
      open
      onClose={onClose}
      title="Filtrar por médico"
      footer={
        <>
          <Btn variante="s" onClick={() => setRasc(opcoes.map((o) => o.id))}>
            Selecionar todos
          </Btn>
          <Btn disabled={!rasc.length} onClick={() => onAplicar(rasc)}>
            Aplicar
          </Btn>
        </>
      }
    >
      <fieldset>
        <legend className="sr-only">Médicos exibidos na agenda</legend>
        <ul className="space-y-2">
          {opcoes.map((m) => (
            <li key={m.id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl p-3 ring-1 ring-slate-200 hover:bg-slate-50">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-marca-700"
                  checked={rasc.includes(m.id)}
                  onChange={(e) => setRasc(e.target.checked ? [...rasc, m.id] : rasc.filter((x) => x !== m.id))}
                />
                <Avatar nome={m.nome} tamanho="h-9 w-9 text-xs" />
                <span className="font-medium text-slate-900">{m.nome}</span>
              </label>
            </li>
          ))}
        </ul>
        {!rasc.length && <p className="mt-3 text-sm text-rose-700">Selecione pelo menos um médico.</p>}
      </fieldset>
    </Modal>
  )
}
