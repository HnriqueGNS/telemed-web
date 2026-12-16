import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { agendaApi, chaveBloqueios, chaveGrade, type Grade, type IntervaloGrade } from '../../api/agenda'
import type { Medico } from '../../api/medicos'
import { Abas, Aviso, Btn, Icon, Input, Modal, Select, Vazio } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { dataIso } from '../../lib/datas'
import { NOMES_DIAS, hojeNaClinica } from '../../lib/horario'
import { CarregandoBloco, FalhaBloco } from './Blocos'

const DURACOES = [15, 20, 30, 45, 60] as const
// Semana começando na segunda.
const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0] as const

type Aba = 'grade' | 'bloqueios'

/** Grade semanal e bloqueios do médico (spec agenda, decisões 1 e 2). Recepção e admin editam; o médico só vê. */
export function AgendaMedico({ m, editor, onClose }: { m: Medico; editor: boolean; onClose: () => void }) {
  const [aba, setAba] = useState<Aba>('grade')
  const grade = useQuery({ queryKey: chaveGrade(m.id), queryFn: ({ signal }) => agendaApi.grade(m.id, signal) })
  return (
    <Modal
      open
      onClose={onClose}
      title="Agenda do médico"
      sub={m.fullName}
      largura="720px"
      footer={aba === 'grade' && editor && grade.data ? <SalvarGradeRodape /> : undefined}
    >
      <Abas
        className="mb-5 w-full"
        rotulo="Agenda do médico"
        valor={aba}
        onChange={setAba}
        itens={[
          ['grade', 'Grade semanal'],
          ['bloqueios', 'Bloqueios'],
        ]}
      />
      {aba === 'grade' && grade.isPending && <CarregandoBloco />}
      {aba === 'grade' && grade.isError && <FalhaBloco erro={grade.error} onTentar={() => void grade.refetch()} />}
      {aba === 'grade' && grade.data && (editor ? <EditarGrade key={m.id} m={m} inicial={grade.data} /> : <VerGrade g={grade.data} />)}
      {aba === 'bloqueios' && <Bloqueios m={m} editor={editor} />}
    </Modal>
  )
}

function SalvarGradeRodape() {
  return (
    <Btn type="submit" form="f-grade">
      Salvar grade
    </Btn>
  )
}

const tiposDe = (g: Pick<Grade, 'offersTelehealth' | 'offersInPerson'>) =>
  [g.offersTelehealth && 'Teleconsulta', g.offersInPerson && 'Presencial'].filter(Boolean).join(' e ')

function VerGrade({ g }: { g: Grade }) {
  return (
    <div>
      <dl className="mb-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
          <dt className="text-xs text-slate-600">Duração da consulta</dt>
          <dd className="mt-0.5 font-medium text-slate-900">{g.slotMinutes} minutos</dd>
        </div>
        <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
          <dt className="text-xs text-slate-600">Atende</dt>
          <dd className="mt-0.5 font-medium text-slate-900">{tiposDe(g)}</dd>
        </div>
      </dl>
      {g.rules.length === 0 ? (
        <Vazio icone="calendar-x" titulo="Sem grade de atendimento" texto="A recepção ou a administração configura os horários." />
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
          {ORDEM_DIAS.filter((d) => g.rules.some((r) => r.dayOfWeek === d)).map((d) => (
            <li key={d} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <span className="font-medium text-slate-900">{NOMES_DIAS[d]}</span>
              <span className="text-sm tabular-nums text-slate-700">
                {g.rules
                  .filter((r) => r.dayOfWeek === d)
                  .map((r) => `${r.start}–${r.end}`)
                  .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

type Linha = IntervaloGrade & { chave: number }
let proxima = 0

function EditarGrade({ m, inicial }: { m: Medico; inicial: Grade }) {
  const client = useQueryClient()
  const [duracao, setDuracao] = useState(inicial.slotMinutes)
  const [tele, setTele] = useState(inicial.offersTelehealth)
  const [presencial, setPresencial] = useState(inicial.offersInPerson)
  const [linhas, setLinhas] = useState<Linha[]>(() => inicial.rules.map((r) => ({ ...r, chave: proxima++ })))
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState('')
  // O botão de salvar fica no rodapé: rola até a mensagem (abaixo do cabeçalho fixo do popup) para ela não ficar escondida.
  const topo = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (erro || ok) topo.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [erro, ok])

  const salvar = useMutation({
    mutationFn: () =>
      agendaApi.salvarGrade(m.id, {
        slotMinutes: duracao,
        offersTelehealth: tele,
        offersInPerson: presencial,
        rules: linhas.map(({ dayOfWeek, start, end }) => ({ dayOfWeek, start, end })),
      }),
    onSuccess: (g) => {
      client.setQueryData(chaveGrade(m.id), g)
      void client.invalidateQueries({ queryKey: ['horarios'] })
      setOk('Grade salva. Vale para os próximos horários; consultas já marcadas não mudam.')
    },
    onError: (e) => setErro(mensagemErro(e)),
  })

  function problema(): string {
    if (!tele && !presencial) return 'Marque ao menos um tipo de consulta.'
    for (const d of ORDEM_DIAS) {
      const doDia = linhas.filter((l) => l.dayOfWeek === d).sort((a, b) => a.start.localeCompare(b.start))
      if (doDia.some((l) => !l.start || !l.end || l.start >= l.end)) return `${NOMES_DIAS[d]}: cada intervalo precisa terminar depois de começar.`
      if (doDia.some((l, i) => i > 0 && l.start < doDia[i - 1].end)) return `${NOMES_DIAS[d]}: há intervalos sobrepostos.`
    }
    return ''
  }

  function enviar(e: FormEvent) {
    e.preventDefault()
    setOk('')
    const p = problema()
    setErro(p)
    if (!p) salvar.mutate()
  }

  const mudar = (chave: number, campo: 'start' | 'end', valor: string) =>
    setLinhas(linhas.map((l) => (l.chave === chave ? { ...l, [campo]: valor } : l)))
  const adicionar = (d: number) => {
    const ultimo = linhas
      .filter((l) => l.dayOfWeek === d)
      .sort((a, b) => a.end.localeCompare(b.end))
      .at(-1)
    const novo =
      ultimo && ultimo.end < '18:00' ? { start: ultimo.end < '13:00' ? '14:00' : ultimo.end, end: '18:00' } : { start: '08:00', end: '12:00' }
    setLinhas([...linhas, { dayOfWeek: d, ...novo, chave: proxima++ }])
  }

  return (
    <form id="f-grade" noValidate onSubmit={enviar}>
      <div ref={topo} className="scroll-mt-24">
        <Aviso>{erro}</Aviso>
        <Aviso tom="ok">{ok}</Aviso>
      </div>
      {salvar.isPending && (
        <p className="mb-3 text-sm text-slate-600" role="status">
          Salvando…
        </p>
      )}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Select id="gr-duracao" label="Duração da consulta" value={duracao} onChange={(e) => setDuracao(Number(e.target.value))}>
          {DURACOES.map((d) => (
            <option key={d} value={d}>
              {d} minutos
            </option>
          ))}
        </Select>
        <fieldset className="mb-4">
          <legend className="mb-1.5 text-sm font-medium text-slate-800">Atende</legend>
          <div className="flex h-11 flex-wrap items-center gap-x-5 gap-y-2">
            <label className="flex items-center gap-2 text-sm text-slate-800">
              <input type="checkbox" className="h-5 w-5 accent-marca-700" checked={tele} onChange={(e) => setTele(e.target.checked)} />
              <Icon name="camera-video" /> Teleconsulta
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-800">
              <input type="checkbox" className="h-5 w-5 accent-marca-700" checked={presencial} onChange={(e) => setPresencial(e.target.checked)} />
              <Icon name="building" /> Presencial
            </label>
          </div>
        </fieldset>
      </div>
      <p className="mb-2 text-sm font-medium text-slate-800">Horários de atendimento (horário de Brasília)</p>
      <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
        {ORDEM_DIAS.map((d) => {
          const doDia = linhas.filter((l) => l.dayOfWeek === d)
          return (
            <li key={d} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-start sm:gap-4">
              <span className={`w-20 shrink-0 pt-2 font-medium ${doDia.length ? 'text-slate-900' : 'text-slate-500'}`}>{NOMES_DIAS[d]}</span>
              <div className="min-w-0 flex-1 space-y-2">
                {doDia.length === 0 && <p className="pt-2 text-sm text-slate-500">Não atende</p>}
                {doDia.map((l) => (
                  <div key={l.chave} className="flex items-center gap-2">
                    <Input
                      id={`gr-${l.chave}-ini`}
                      aria-label={`${NOMES_DIAS[d]}, início`}
                      type="time"
                      step={300}
                      wrap=""
                      className="!h-10 w-32"
                      value={l.start}
                      onChange={(e) => mudar(l.chave, 'start', e.target.value)}
                    />
                    <span className="text-slate-500">até</span>
                    <Input
                      id={`gr-${l.chave}-fim`}
                      aria-label={`${NOMES_DIAS[d]}, fim`}
                      type="time"
                      step={300}
                      wrap=""
                      className="!h-10 w-32"
                      value={l.end}
                      onChange={(e) => mudar(l.chave, 'end', e.target.value)}
                    />
                    <button
                      type="button"
                      aria-label={`Remover intervalo de ${NOMES_DIAS[d]}`}
                      onClick={() => setLinhas(linhas.filter((x) => x.chave !== l.chave))}
                      className="grid h-10 w-10 place-items-center rounded-lg text-slate-600 hover:bg-rose-50 hover:text-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700"
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                ))}
              </div>
              <Btn type="button" variante="fantasma" tamanho="sm" onClick={() => adicionar(d)} aria-label={`Adicionar intervalo em ${NOMES_DIAS[d]}`}>
                <Icon name="plus-lg" /> Intervalo
              </Btn>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-sm text-slate-600">A grade vale para os próximos horários; consultas já marcadas não mudam.</p>
    </form>
  )
}

function Bloqueios({ m, editor }: { m: Medico; editor: boolean }) {
  const client = useQueryClient()
  const hoje = hojeNaClinica()
  const [inicio, setInicio] = useState(hoje)
  const [fim, setFim] = useState(hoje)
  const [erro, setErro] = useState('')
  const lista = useQuery({ queryKey: chaveBloqueios(m.id), queryFn: ({ signal }) => agendaApi.bloqueios(m.id, signal) })
  const atualizar = () => {
    void client.invalidateQueries({ queryKey: chaveBloqueios(m.id) })
    void client.invalidateQueries({ queryKey: ['horarios'] })
  }
  const bloquear = useMutation({
    mutationFn: () => agendaApi.bloquear(m.id, inicio, fim),
    onSuccess: () => {
      setErro('')
      atualizar()
    },
    onError: (e) => setErro(mensagemErro(e)),
  })
  const remover = useMutation({
    mutationFn: (id: string) => agendaApi.desbloquear(m.id, id),
    onSuccess: atualizar,
    onError: (e) => setErro(mensagemErro(e)),
  })

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (!inicio || !fim || fim < inicio) return setErro('O fim precisa ser no mesmo dia ou depois do início.')
    if (fim < hoje) return setErro('O período não pode terminar no passado.')
    bloquear.mutate()
  }

  return (
    <div>
      <p className="mb-4 text-sm text-slate-600">
        Dias de férias, congresso ou folga: o médico não recebe novas consultas. As consultas já marcadas nesses dias continuam e devem ser remarcadas
        na agenda.
      </p>
      <Aviso>{erro}</Aviso>
      {editor && (
        <form noValidate onSubmit={enviar} className="mb-5 flex flex-wrap items-end gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
          <Input id="bl-ini" label="De" type="date" min={hoje} wrap="" className="!h-10" value={inicio} onChange={(e) => setInicio(e.target.value)} />
          <Input
            id="bl-fim"
            label="Até"
            type="date"
            min={inicio || hoje}
            wrap=""
            className="!h-10"
            value={fim}
            onChange={(e) => setFim(e.target.value)}
          />
          <Btn type="submit" tamanho="sm" className="!h-10" carregando={bloquear.isPending}>
            <Icon name="calendar-x" /> Bloquear período
          </Btn>
        </form>
      )}
      {lista.isPending && <CarregandoBloco />}
      {lista.isError && <FalhaBloco erro={lista.error} onTentar={() => void lista.refetch()} />}
      {lista.isSuccess && lista.data.length === 0 && (
        <Vazio icone="calendar-check" titulo="Nenhum bloqueio" texto="O médico atende em todos os dias da grade." />
      )}
      {lista.isSuccess && lista.data.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
          {lista.data.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="font-medium tabular-nums text-slate-900">
                {b.startDate === b.endDate ? dataIso(b.startDate) : `${dataIso(b.startDate)} a ${dataIso(b.endDate)}`}
              </span>
              {editor && (
                <Btn
                  variante="s"
                  tamanho="sm"
                  carregando={remover.isPending && remover.variables === b.id}
                  onClick={() => remover.mutate(b.id)}
                  aria-label={`Remover bloqueio de ${dataIso(b.startDate)}`}
                >
                  <Icon name="trash" /> Remover
                </Btn>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
