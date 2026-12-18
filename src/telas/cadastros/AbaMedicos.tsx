import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ErroApi } from '../../api/cliente'
import { CHAVE_CLINICA, CHAVE_MEDICOS, ESPECIALIDADES, UFS, medicosApi, type AcessoMedico, type Medico } from '../../api/medicos'
import { PrecosMedico } from './PrecosMedico'
import { reais } from '../../api/pagamentos'
import { Aviso, Avatar, Badge, Btn, Cartao, Icon, Input, Modal, Select, Vazio } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { emailValido, nomeCompleto, soDigitos } from '../../lib/validacao'
import { AgendaMedico } from './AgendaMedico'
import { CarregandoBloco, FalhaBloco } from './Blocos'

function BadgeMedico({ a }: { a: AcessoMedico }) {
  if (a === 'invited')
    return (
      <Badge tom="marca" icone="envelope">
        Convite enviado
      </Badge>
    )
  if (a === 'twofa_pending')
    return (
      <Badge tom="perigo" icone="shield-lock">
        2FA pendente
      </Badge>
    )
  if (a === 'deactivated') return <Badge icone="person-slash">Desativado</Badge>
  return (
    <Badge tom="ok" icone="shield-check">
      2FA ativo
    </Badge>
  )
}

const SITUACAO: Record<AcessoMedico, string> = {
  invited: 'Convite enviado, senha ainda não criada',
  twofa_pending: 'Senha criada; falta configurar o 2FA (obrigatório)',
  active: 'Ativo, com 2FA',
  deactivated: 'Acesso desativado',
}

/** Aba Médicos: a equipe consulta; recepção e admin cadastram e convidam; só o admin desativa e reativa. */
export function AbaMedicos({ editor, admin, meuEmail }: { editor: boolean; admin: boolean; meuEmail: string }) {
  const [aberto, setAberto] = useState<string | null>(null)
  const [form, setForm] = useState<'novo' | Medico | null>(null)
  const [aviso, setAviso] = useState('')
  const lista = useQuery({ queryKey: CHAVE_MEDICOS, queryFn: ({ signal }) => medicosApi.listar(signal) })
  const medicos = lista.data ?? []
  const sem2fa = medicos.filter((m) => m.access === 'invited' || m.access === 'twofa_pending').length
  const selecionado = medicos.find((m) => m.id === aberto) ?? null

  return (
    <div>
      <Aviso tom="ok">{aviso}</Aviso>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          {lista.isSuccess &&
            (sem2fa > 0
              ? `${sem2fa} médico(s) ainda sem verificação em duas etapas, obrigatória para acessar dados clínicos.`
              : 'Todos os médicos ativos usam verificação em duas etapas.')}
        </p>
        {editor && (
          <Btn onClick={() => setForm('novo')}>
            <Icon name="person-plus" /> Novo médico
          </Btn>
        )}
      </div>

      {lista.isPending && (
        <Cartao corpo="p-0">
          <CarregandoBloco />
        </Cartao>
      )}
      {lista.isError && (
        <Cartao corpo="p-0">
          <FalhaBloco erro={lista.error} onTentar={() => void lista.refetch()} />
        </Cartao>
      )}
      {lista.isSuccess && medicos.length === 0 && (
        <Cartao>
          <Vazio
            icone="person-badge"
            titulo="Nenhum médico cadastrado"
            texto={editor ? 'Cadastre o primeiro médico para enviar o convite.' : undefined}
          />
        </Cartao>
      )}
      {medicos.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {medicos.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => setAberto(m.id)}
                className={`flex h-full w-full flex-col rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-marca-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700 ${m.access === 'deactivated' ? 'opacity-75' : ''}`}
              >
                <span className="flex items-start gap-3">
                  <Avatar nome={m.fullName} tamanho="h-12 w-12" tom={m.access === 'deactivated' ? 'bg-slate-100 text-slate-600' : undefined} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-slate-900">{m.fullName}</span>
                    <span className="block text-sm text-slate-600">{m.specialty}</span>
                    <span className="block text-sm tabular-nums text-slate-600">
                      CRM {m.crm}/{m.crmState}
                    </span>
                  </span>
                </span>
                <span className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <BadgeMedico a={m.access} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selecionado && !form && (
        <DetalheMedico
          key={selecionado.id}
          m={selecionado}
          editor={editor}
          admin={admin}
          proprio={!!selecionado.email && selecionado.email.toLowerCase() === meuEmail.toLowerCase()}
          onClose={() => setAberto(null)}
          onEditar={() => setForm(selecionado)}
          avisar={setAviso}
        />
      )}
      {form && (
        <FormMedico
          inicial={form === 'novo' ? null : form}
          medicos={medicos}
          onClose={() => setForm(null)}
          onSalvo={(m, texto) => {
            setForm(null)
            setAberto(m.id)
            setAviso(texto)
          }}
        />
      )}
    </div>
  )
}

function DetalheMedico({
  m,
  editor,
  admin,
  proprio,
  onClose,
  onEditar,
  avisar,
}: {
  m: Medico
  editor: boolean
  admin: boolean
  proprio: boolean
  onClose: () => void
  onEditar: () => void
  avisar: (t: string) => void
}) {
  const client = useQueryClient()
  const [erro, setErro] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const [agenda, setAgenda] = useState(false)
  const [precos, setPrecos] = useState(false)

  const convite = useMutation({
    mutationFn: () => medicosApi.reenviarConvite(m.id),
    onSuccess: () => {
      avisar(`Convite reenviado para ${m.email}.`)
      onClose()
    },
    onError: (e) => setErro(mensagemErro(e)),
  })
  const situacao = useMutation({
    mutationFn: () => (m.access === 'deactivated' ? medicosApi.reativar(m.id) : medicosApi.desativar(m.id)),
    onSuccess: (atual) => {
      client.setQueryData<Medico[]>(CHAVE_MEDICOS, (l) => l?.map((x) => (x.id === atual.id ? atual : x)))
      void client.invalidateQueries({ queryKey: CHAVE_CLINICA })
      avisar(
        atual.access === 'deactivated'
          ? `Acesso de ${atual.fullName} desativado. As sessões abertas caem em até 1 minuto.`
          : atual.access === 'invited'
            ? `Acesso de ${atual.fullName} reativado. Reenvie o convite: o anterior deixou de valer.`
            : `Acesso de ${atual.fullName} reativado.`,
      )
      onClose()
    },
    onError: (e) => {
      setConfirmar(false)
      setErro(mensagemErro(e))
    },
  })

  const desativado = m.access === 'deactivated'
  const podeEditar = editor && !desativado
  const podeSituacao = admin && !proprio

  if (agenda) return <AgendaMedico m={m} editor={editor && !desativado} onClose={() => setAgenda(false)} />

  if (precos) return <PrecosMedico m={m} onClose={() => setPrecos(false)} avisar={avisar} />

  if (confirmar) {
    return (
      <Modal
        open
        onClose={() => setConfirmar(false)}
        title="Desativar o acesso?"
        footer={
          <>
            <Btn variante="s" onClick={() => setConfirmar(false)}>
              Cancelar
            </Btn>
            <Btn variante="perigo" carregando={situacao.isPending} onClick={() => situacao.mutate()}>
              Desativar acesso
            </Btn>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          <strong className="font-semibold text-slate-900">{m.fullName}</strong> deixa de entrar no Telemed, e as sessões abertas caem em até 1
          minuto. O cadastro e o histórico ficam guardados, e o admin pode reativar depois.
        </p>
      </Modal>
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={m.fullName}
      sub={`${m.specialty} · CRM ${m.crm}/${m.crmState}`}
      largura="620px"
      footer={
        <>
          <Btn variante="s" onClick={() => setAgenda(true)}>
            <Icon name="calendar-week" /> Agenda do médico
          </Btn>
          {admin && (
            <Btn variante="s" onClick={() => setPrecos(true)}>
              <Icon name="cash-coin" /> Valores
            </Btn>
          )}
          {podeSituacao && !desativado && (
            <Btn variante="s" onClick={() => setConfirmar(true)}>
              <Icon name="person-slash" /> Desativar acesso
            </Btn>
          )}
          {podeSituacao && desativado && (
            <Btn variante="s" carregando={situacao.isPending} onClick={() => situacao.mutate()}>
              <Icon name="person-check" /> Reativar acesso
            </Btn>
          )}
          {podeEditar && m.access === 'invited' && (
            <Btn variante="s" carregando={convite.isPending} onClick={() => convite.mutate()}>
              <Icon name="envelope" /> Reenviar convite
            </Btn>
          )}
          {podeEditar && (
            <Btn onClick={onEditar}>
              <Icon name="pencil" /> Editar dados
            </Btn>
          )}
        </>
      }
    >
      <Aviso>{erro}</Aviso>
      {m.access === 'twofa_pending' && (
        <Aviso tom="alerta">O médico já criou a senha, mas só vê dados clínicos depois de configurar o 2FA no próximo acesso.</Aviso>
      )}
      <dl className="grid gap-3 sm:grid-cols-2">
        {[
          ['E-mail', m.email ?? '—'],
          ['Registro', `CRM ${m.crm}/${m.crmState}`],
          ['Especialidade', m.specialty],
          ['Situação', SITUACAO[m.access]],
          ['Teleconsulta', m.telehealthPriceCents != null ? reais(m.telehealthPriceCents) : 'Sem cobrança'],
          ['Presencial', m.inPersonPriceCents != null ? reais(m.inPersonPriceCents) : 'Sem cobrança'],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <dt className="text-xs text-slate-600">{k}</dt>
            <dd className="mt-0.5 font-medium text-slate-900 [overflow-wrap:anywhere]">{v}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  )
}

const VAZIO = { nome: '', crm: '', uf: 'SP', esp: 'Clínica médica', email: '', convite: true }

function FormMedico({
  inicial,
  medicos,
  onClose,
  onSalvo,
}: {
  inicial: Medico | null
  medicos: Medico[]
  onClose: () => void
  onSalvo: (m: Medico, aviso: string) => void
}) {
  const client = useQueryClient()
  // Montado a cada abertura.
  const [f, setF] = useState(() =>
    inicial
      ? { nome: inicial.fullName, crm: inicial.crm, uf: inicial.crmState, esp: inicial.specialty, email: inicial.email ?? '', convite: false }
      : VAZIO,
  )
  const [tentou, setTentou] = useState(false)
  const [erroApi, setErroApi] = useState<{ campo: string; texto: string } | null>(null)
  const emailFixo = !!inicial && inicial.access !== 'invited'
  const crm = soDigitos(f.crm).replace(/^0+/, '')

  const erroCrm = (): string | false => {
    if (!crm || crm.length > 7) return 'Informe o número do CRM, só com dígitos.'
    const repetido = medicos.some((m) => m.id !== inicial?.id && m.crm === crm && m.crmState === f.uf)
    return repetido ? 'Este CRM já está cadastrado na clínica.' : false
  }
  const e = {
    nome: !nomeCompleto(f.nome) && 'Informe nome e sobrenome.',
    crm: erroCrm(),
    esp: f.esp.trim().length < 3 && 'Escolha a especialidade.',
    email: !emailFixo && !emailValido(f.email) && 'Informe um e-mail válido.',
  }
  const doServidor = (campo: string) => (erroApi?.campo === campo ? erroApi.texto : false)

  const salvar = useMutation({
    mutationFn: () => {
      const dados = { fullName: f.nome.trim(), crm, crmState: f.uf, specialty: f.esp.trim() }
      return inicial
        ? medicosApi.corrigir(inicial.id, { ...dados, email: emailFixo ? null : f.email.trim() })
        : medicosApi.criar({ ...dados, email: f.email.trim(), sendInvite: f.convite })
    },
    onSuccess: (m) => {
      void client.invalidateQueries({ queryKey: CHAVE_MEDICOS })
      void client.invalidateQueries({ queryKey: CHAVE_CLINICA })
      client.setQueryData<Medico[]>(CHAVE_MEDICOS, (l) =>
        l ? (l.some((x) => x.id === m.id) ? l.map((x) => (x.id === m.id ? m : x)) : [...l, m]) : l,
      )
      onSalvo(m, inicial ? 'Dados do médico atualizados.' : f.convite ? `Médico cadastrado. Convite enviado para ${m.email}.` : 'Médico cadastrado.')
    },
    onError: (err) => {
      const campo = err instanceof ErroApi && typeof err.sinais.field === 'string' ? err.sinais.field : ''
      setErroApi({ campo, texto: mensagemErro(err) })
    },
  })

  function enviar(ev: FormEvent) {
    ev.preventDefault()
    setTentou(true)
    setErroApi(null)
    if (!Object.values(e).some(Boolean)) salvar.mutate()
  }

  const especialidades: string[] = ESPECIALIDADES.includes(f.esp as (typeof ESPECIALIDADES)[number])
    ? [...ESPECIALIDADES]
    : [f.esp, ...ESPECIALIDADES]

  return (
    <Modal
      open
      onClose={onClose}
      title={inicial ? 'Editar médico' : 'Novo médico'}
      largura="620px"
      footer={
        <>
          <Btn variante="s" onClick={onClose}>
            Cancelar
          </Btn>
          <Btn type="submit" form="f-med" carregando={salvar.isPending}>
            {inicial ? 'Salvar alterações' : f.convite ? 'Cadastrar e convidar' : 'Cadastrar médico'}
          </Btn>
        </>
      }
    >
      <form id="f-med" noValidate onSubmit={enviar}>
        <Aviso>{erroApi && !['fullName', 'crm', 'crmState', 'specialty', 'email'].includes(erroApi.campo) ? erroApi.texto : ''}</Aviso>
        <Input
          id="fm-nome"
          label="Nome completo"
          autoComplete="off"
          value={f.nome}
          onChange={(ev) => setF({ ...f, nome: ev.target.value })}
          erro={(tentou && e.nome) || doServidor('fullName')}
        />
        <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-x-3">
          <Input
            id="fm-crm"
            label="CRM"
            inputMode="numeric"
            autoComplete="off"
            value={f.crm}
            onChange={(ev) => setF({ ...f, crm: soDigitos(ev.target.value).slice(0, 7) })}
            erro={(tentou && e.crm) || doServidor('crm')}
          />
          <Select id="fm-uf" label="UF" value={f.uf} onChange={(ev) => setF({ ...f, uf: ev.target.value })} erro={doServidor('crmState')}>
            {UFS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </Select>
        </div>
        <Select
          id="fm-esp"
          label="Especialidade"
          value={f.esp}
          onChange={(ev) => setF({ ...f, esp: ev.target.value })}
          erro={(tentou && e.esp) || doServidor('specialty')}
        >
          {especialidades.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </Select>
        <Input
          id="fm-email"
          label="E-mail"
          type="email"
          autoComplete="off"
          value={f.email}
          onChange={(ev) => setF({ ...f, email: ev.target.value })}
          disabled={emailFixo}
          erro={(tentou && e.email) || doServidor('email')}
          ajuda={emailFixo ? 'O médico já criou o acesso: o e-mail de entrada não muda por aqui.' : undefined}
        />
        {!inicial && (
          <label className="flex items-start gap-3 rounded-xl bg-marca-50 p-3 text-sm text-marca-900 ring-1 ring-marca-100">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 accent-marca-700"
              checked={f.convite}
              onChange={(ev) => setF({ ...f, convite: ev.target.checked })}
            />
            <span>
              Enviar convite por e-mail para o médico criar o acesso.{' '}
              <span className="text-marca-800">No primeiro acesso, ele configura a verificação em duas etapas. O link vale 7 dias.</span>
            </span>
          </label>
        )}
      </form>
    </Modal>
  )
}
