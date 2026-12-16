import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ErroApi } from '../../api/cliente'
import {
  CHAVE_PACIENTES,
  chaveFicha,
  chaveListaPacientes,
  pacientesApi,
  type Acesso,
  type ConsentimentoFicha,
  type Paciente,
} from '../../api/pacientes'
import { useSessao } from '../../auth/sessao'
import { Casco } from '../../components/casco/Casco'
import { Abas, Aviso, Avatar, Badge, Btn, Cartao, Icon, Input, Modal, Vazio, linkClasse } from '../../components/ui'
import { dataCurta, dataIso, idade } from '../../lib/datas'
import { cpfValido, emailValido, formatarCpf, formatarTelefone, hojeIso, nascimentoValido, nomeCompleto, soDigitos } from '../../lib/validacao'

type Aba = 'pacientes' | 'medicos' | 'clinica'
const ABAS: readonly Aba[] = ['pacientes', 'medicos', 'clinica']
const mensagem = (e: unknown) => (e instanceof ErroApi ? e.message : 'Algo deu errado. Tente de novo em instantes.')

function CarregandoBloco() {
  return (
    <p className="flex items-center gap-2 px-5 py-6 text-sm text-slate-600" role="status">
      <Icon name="arrow-repeat" className="animate-spin" /> Carregando…
    </p>
  )
}

function FalhaBloco({ erro, onTentar }: { erro: unknown; onTentar: () => void }) {
  return (
    <div className="p-5">
      <Aviso>{mensagem(erro)}</Aviso>
      <Btn variante="s" tamanho="sm" onClick={onTentar}>
        Tentar de novo
      </Btn>
    </div>
  )
}

function BadgeTermo({ c }: { c: ConsentimentoFicha }) {
  if (c.status === 'active')
    return (
      <Badge tom="ok" icone="check2-circle">
        Aceito v{c.version}
      </Badge>
    )
  if (c.status === 'outdated')
    return (
      <Badge tom="alerta" icone="exclamation-circle">
        Versão antiga v{c.version}
      </Badge>
    )
  if (c.status === 'revoked')
    return (
      <Badge tom="perigo" icone="x-circle">
        Revogado
      </Badge>
    )
  return <Badge icone="hourglass-split">Pendente</Badge>
}

function BadgeAcesso({ a }: { a: Acesso }) {
  if (a === 'invited')
    return (
      <Badge tom="marca" icone="envelope">
        Convite enviado
      </Badge>
    )
  if (a === 'unconfirmed')
    return (
      <Badge tom="alerta" icone="envelope-exclamation">
        E-mail a confirmar
      </Badge>
    )
  if (a === 'deleted') return <Badge icone="person-x">Conta excluída</Badge>
  return (
    <Badge tom="ok" icone="person-check">
      Acesso ativo
    </Badge>
  )
}

/** Pacientes e médicos (padrão Equilibrada, opção 3). Nesta entrega, só a aba Pacientes tem dados. */
export function TelaCadastros() {
  const { data: me } = useSessao()
  const navigate = useNavigate()
  const { aba: param } = useParams()
  const aba: Aba = ABAS.includes(param as Aba) ? (param as Aba) : 'pacientes'
  if (!me) return null
  // O paciente nunca vê os cadastros da clínica (spec, critério 1); a API também recusa.
  if (!me.roles.some((r) => r === 'Reception' || r === 'Admin' || r === 'Doctor')) return <Navigate to="/painel" replace />
  const editor = me.roles.some((r) => r === 'Reception' || r === 'Admin')

  return (
    <Casco titulo="Pacientes e médicos" sub="Cadastros da clínica">
      <Abas
        className="mb-5"
        rotulo="Cadastros"
        valor={aba}
        onChange={(k) => navigate(k === 'pacientes' ? '/cadastros' : `/cadastros/${k}`)}
        itens={[
          ['pacientes', 'Pacientes'],
          ['medicos', 'Médicos'],
          ['clinica', 'Clínica'],
        ]}
      />
      {aba === 'pacientes' && <Pacientes editor={editor} />}
      {aba !== 'pacientes' && (
        <Cartao>
          <Vazio
            icone="tools"
            titulo={aba === 'medicos' ? 'Cadastro de médicos em preparação' : 'Dados da clínica em preparação'}
            texto="Esta parte depende dos próximos endpoints da Etapa 3 na API."
          />
        </Cartao>
      )}
    </Casco>
  )
}

function Pacientes({ editor }: { editor: boolean }) {
  const [busca, setBusca] = useState('')
  const [termo, setTermo] = useState('')
  const [filtro, setFiltro] = useState<'todos' | 'termo'>('todos')
  const [ficha, setFicha] = useState<string | null>(null)
  const [form, setForm] = useState<'novo' | Paciente | null>(null)
  const [aviso, setAviso] = useState('')

  // Espera a pessoa parar de digitar antes de buscar.
  useEffect(() => {
    const t = setTimeout(() => setTermo(busca), 300)
    return () => clearTimeout(t)
  }, [busca])

  const lista = useQuery({
    queryKey: chaveListaPacientes(termo, filtro === 'termo'),
    queryFn: ({ signal }) => pacientesApi.listar(termo, filtro === 'termo', signal),
    placeholderData: keepPreviousData,
  })
  const pagina = lista.data
  const limpar = () => {
    setBusca('')
    setTermo('')
    setFiltro('todos')
  }

  return (
    <div>
      <Aviso tom="ok">{aviso}</Aviso>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Input
          wrap="min-w-[220px] flex-1"
          id="cp-busca"
          icone="search"
          placeholder="Buscar por nome ou CPF completo"
          aria-label="Buscar paciente"
          autoComplete="off"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <Abas
          rotulo="Filtro"
          valor={filtro}
          onChange={setFiltro}
          itens={[
            ['todos', 'Todos'],
            ['termo', 'Termo pendente', pagina?.consentPending],
          ]}
        />
        {editor && (
          <Btn onClick={() => setForm('novo')}>
            <Icon name="person-plus" /> Novo paciente
          </Btn>
        )}
      </div>
      <p className="-mt-2 mb-4 text-xs text-slate-600">
        Por segurança, o CPF é guardado criptografado e só é encontrado quando digitado por inteiro.
      </p>

      <Cartao corpo="p-0">
        {lista.isPending && <CarregandoBloco />}
        {lista.isError && <FalhaBloco erro={lista.error} onTentar={() => void lista.refetch()} />}
        {pagina && pagina.items.length === 0 && (
          <Vazio
            icone="search"
            titulo="Nenhum paciente encontrado"
            texto={
              termo
                ? 'Confira a grafia ou digite o CPF completo.'
                : filtro === 'termo'
                  ? 'Nenhum paciente com termo pendente.'
                  : 'Nenhum paciente cadastrado ainda.'
            }
            acao={
              termo || filtro === 'termo' ? (
                <Btn variante="s" onClick={limpar}>
                  Limpar busca
                </Btn>
              ) : undefined
            }
          />
        )}
        {pagina && pagina.items.length > 0 && (
          <>
            <table className="hidden w-full text-left text-sm md:table">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  {['Paciente', 'CPF', 'Idade', 'Acesso', 'Termo'].map((h) => (
                    <th key={h} scope="col" className="px-4 py-3 font-semibold">
                      {h}
                    </th>
                  ))}
                  <th className="w-10">
                    <span className="sr-only">Abrir</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagina.items.map((p) => (
                  <tr key={p.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setFicha(p.id)}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar nome={p.fullName} tamanho="h-9 w-9 text-xs" />
                        <div className="min-w-0">
                          <button
                            type="button"
                            className="rounded font-medium text-slate-900 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-700"
                            onClick={(e) => {
                              e.stopPropagation()
                              setFicha(p.id)
                            }}
                          >
                            {p.fullName}
                          </button>
                          <p className="truncate text-slate-600">{p.email ?? '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">{p.cpfMasked}</td>
                    <td className="px-4 py-3 text-slate-700">{idade(p.birthDate)}</td>
                    <td className="px-4 py-3">
                      <BadgeAcesso a={p.access} />
                    </td>
                    <td className="px-4 py-3">
                      <BadgeTermo c={p.consent} />
                    </td>
                    <td className="pr-4 text-slate-400">
                      <Icon name="chevron-right" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-slate-100 md:hidden">
              {pagina.items.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setFicha(p.id)}
                    className="flex w-full items-center gap-3 p-4 text-left hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-marca-700"
                  >
                    <Avatar nome={p.fullName} tamanho="h-10 w-10 text-xs" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-900">{p.fullName}</span>
                      <span className="block text-sm text-slate-600">
                        {idade(p.birthDate)} anos · {p.cpfMasked}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-1.5">
                        <BadgeAcesso a={p.access} />
                        <BadgeTermo c={p.consent} />
                      </span>
                    </span>
                    <Icon name="chevron-right" className="text-slate-400" />
                  </button>
                </li>
              ))}
            </ul>
            {pagina.total > pagina.items.length && (
              <p className="border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
                Mostrando {pagina.items.length} de {pagina.total}. Refine pelo nome ou pelo CPF completo.
              </p>
            )}
          </>
        )}
      </Cartao>

      {ficha && !form && (
        <FichaPaciente key={ficha} id={ficha} editor={editor} onClose={() => setFicha(null)} onEditar={(p) => setForm(p)} avisar={setAviso} />
      )}
      {form && (
        <FormPaciente
          inicial={form === 'novo' ? null : form}
          onClose={() => setForm(null)}
          onSalvo={(p, texto) => {
            setForm(null)
            setFicha(p.id)
            setAviso(texto)
            if (!busca) setFiltro('todos')
          }}
        />
      )}
    </div>
  )
}

function FichaPaciente({
  id,
  editor,
  onClose,
  onEditar,
  avisar,
}: {
  id: string
  editor: boolean
  onClose: () => void
  onEditar: (p: Paciente) => void
  avisar: (t: string) => void
}) {
  const [cpf, setCpf] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const ficha = useQuery({
    queryKey: chaveFicha(id),
    queryFn: ({ signal }) => pacientesApi.ficha(id, signal),
  })
  // O CPF inteiro não fica guardado: a ficha é montada de novo a cada abertura (key), e fechar esconde.
  const revelar = useMutation({
    mutationFn: () => pacientesApi.cpf(id),
    onSuccess: (r) => setCpf(formatarCpf(r.cpf)),
    onError: (e) => setErro(mensagem(e)),
  })
  const convite = useMutation({
    mutationFn: () => pacientesApi.reenviarConvite(id),
    onSuccess: () => {
      avisar(`Convite reenviado para ${p?.email}.`)
      onClose()
    },
    onError: (e) => setErro(mensagem(e)),
  })

  const p = ficha.data
  const podeEditar = editor && p && p.access !== 'deleted'

  return (
    <Modal
      open
      onClose={onClose}
      largura="720px"
      title="Ficha do paciente"
      footer={
        podeEditar ? (
          <>
            {p.access === 'invited' && (
              <Btn variante="s" carregando={convite.isPending} onClick={() => convite.mutate()}>
                <Icon name="envelope" /> Reenviar convite
              </Btn>
            )}
            <Btn onClick={() => onEditar(p)}>
              <Icon name="pencil" /> Editar dados
            </Btn>
          </>
        ) : undefined
      }
    >
      {ficha.isPending && <CarregandoBloco />}
      {ficha.isError && <FalhaBloco erro={ficha.error} onTentar={() => void ficha.refetch()} />}
      {p && (
        <>
          <Aviso>{erro}</Aviso>
          <div className="mb-5 flex items-center gap-3">
            <Avatar nome={p.fullName} tamanho="h-14 w-14 text-lg" />
            <div className="min-w-0">
              <p className="text-xl font-semibold text-slate-900">{p.fullName}</p>
              <p className="text-sm text-slate-600">
                {idade(p.birthDate)} anos · nascido(a) em {dataIso(p.birthDate)}
              </p>
            </div>
          </div>
          {p.access === 'deleted' && <Aviso tom="info">A conta foi excluída a pedido do paciente. A ficha fica guardada só para consulta.</Aviso>}
          <div className="grid gap-5 md:grid-cols-2">
            <section aria-labelledby="fp-dados">
              <h3 id="fp-dados" className="mb-2 font-semibold text-slate-900">
                Dados cadastrais
              </h3>
              <dl className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
                <div className="flex items-center justify-between gap-2 p-3">
                  <dt className="shrink-0 text-sm text-slate-600">CPF</dt>
                  <dd className="flex items-center gap-2 font-medium tabular-nums text-slate-900">
                    {cpf ?? p.cpfMasked}
                    <button
                      type="button"
                      className={`${linkClasse} text-xs`}
                      aria-pressed={!!cpf}
                      disabled={revelar.isPending}
                      onClick={() => (cpf ? setCpf(null) : revelar.mutate())}
                    >
                      {cpf ? 'Ocultar' : 'Mostrar'}
                    </button>
                  </dd>
                </div>
                <div className="flex justify-between gap-2 p-3">
                  <dt className="shrink-0 text-sm text-slate-600">Celular</dt>
                  <dd className="font-medium text-slate-900">{p.phone ? formatarTelefone(p.phone) : '—'}</dd>
                </div>
                <div className="flex justify-between gap-2 p-3">
                  <dt className="shrink-0 text-sm text-slate-600">E-mail</dt>
                  <dd className="min-w-0 truncate font-medium text-slate-900" title={p.email ?? undefined}>
                    {p.email ?? '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 p-3">
                  <dt className="shrink-0 text-sm text-slate-600">Acesso</dt>
                  <dd>
                    <BadgeAcesso a={p.access} />
                  </dd>
                </div>
              </dl>
              {cpf && <p className="mt-2 text-xs text-slate-600">A visualização do CPF ficou registrada na auditoria.</p>}
            </section>
            <section aria-labelledby="fp-termo">
              <h3 id="fp-termo" className="mb-2 font-semibold text-slate-900">
                Consentimento (LGPD)
              </h3>
              <div className="rounded-xl p-3 ring-1 ring-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-slate-700">Termos de uso e privacidade</span>
                  <BadgeTermo c={p.consent} />
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  {p.consent.at && `${p.consent.status === 'revoked' ? 'Revogado' : 'Aceito'} em ${dataCurta(p.consent.at)} · `}
                  versão vigente: {p.currentTermsVersion ? `v${p.currentTermsVersion}` : 'nenhuma publicada'}
                </p>
                {p.access === 'invited' && <p className="mt-2 text-xs text-slate-600">O paciente aceita os termos ao criar o acesso pelo convite.</p>}
              </div>
              <p className="mt-3 flex gap-2 text-xs text-slate-600">
                <Icon name="lock" className="mt-0.5" />
                Prontuário e documentos clínicos ficam no módulo de prontuário, com acesso auditado.
              </p>
            </section>
          </div>
        </>
      )}
    </Modal>
  )
}

const VAZIO = { nome: '', cpf: '', nasc: '', tel: '', email: '', convite: true }

function FormPaciente({
  inicial,
  onClose,
  onSalvo,
}: {
  inicial: Paciente | null
  onClose: () => void
  onSalvo: (p: Paciente, aviso: string) => void
}) {
  const client = useQueryClient()
  // Montado a cada abertura. Na correção, o CPF começa vazio: a tela não recebe o número inteiro, e vazio mantém o atual.
  const [f, setF] = useState(() =>
    inicial
      ? {
          nome: inicial.fullName,
          cpf: '',
          nasc: inicial.birthDate,
          tel: inicial.phone ? formatarTelefone(inicial.phone) : '',
          email: inicial.email ?? '',
          convite: false,
        }
      : VAZIO,
  )
  const [tentou, setTentou] = useState(false)
  const [erroApi, setErroApi] = useState<{ campo: string; texto: string } | null>(null)
  const emailFixo = !!inicial && inicial.access !== 'invited'

  const e = {
    nome: !nomeCompleto(f.nome) && 'Informe nome e sobrenome.',
    cpf: (inicial ? f.cpf !== '' && !cpfValido(f.cpf) : !cpfValido(f.cpf)) && 'CPF inválido.',
    nasc: !nascimentoValido(f.nasc) && 'Informe uma data de nascimento válida.',
    tel: f.tel !== '' && soDigitos(f.tel).length < 10 && 'Telefone incompleto.',
    email: !emailFixo && !emailValido(f.email) && 'Informe um e-mail válido.',
  }
  const doServidor = (campo: string) => (erroApi?.campo === campo ? erroApi.texto : false)

  const salvar = useMutation({
    mutationFn: () => {
      const dados = { fullName: f.nome.trim(), cpf: f.cpf, birthDate: f.nasc, phone: f.tel ? soDigitos(f.tel) : null }
      return inicial
        ? pacientesApi.corrigir(inicial.id, { ...dados, email: emailFixo ? null : f.email.trim() })
        : pacientesApi.criar({ ...dados, email: f.email.trim(), sendInvite: f.convite })
    },
    onSuccess: (p) => {
      void client.invalidateQueries({ queryKey: CHAVE_PACIENTES })
      client.setQueryData(chaveFicha(p.id), p)
      onSalvo(
        p,
        inicial ? 'Dados do paciente atualizados.' : f.convite ? `Paciente cadastrado. Convite enviado para ${p.email}.` : 'Paciente cadastrado.',
      )
    },
    onError: (err) => {
      const campo = err instanceof ErroApi && typeof err.sinais.field === 'string' ? err.sinais.field : ''
      setErroApi({ campo, texto: mensagem(err) })
    },
  })

  function enviar(ev: FormEvent) {
    ev.preventDefault()
    setTentou(true)
    setErroApi(null)
    if (!Object.values(e).some(Boolean)) salvar.mutate()
  }

  const set = (k: keyof typeof VAZIO, fmt?: (v: string) => string) => (ev: { target: { value: string } }) =>
    setF({ ...f, [k]: fmt ? fmt(ev.target.value) : ev.target.value })

  return (
    <Modal
      open
      onClose={onClose}
      title={inicial ? 'Editar paciente' : 'Novo paciente'}
      largura="620px"
      footer={
        <>
          <Btn variante="s" onClick={onClose}>
            Cancelar
          </Btn>
          <Btn type="submit" form="f-pac" carregando={salvar.isPending}>
            {inicial ? 'Salvar alterações' : 'Cadastrar paciente'}
          </Btn>
        </>
      }
    >
      <form id="f-pac" noValidate onSubmit={enviar}>
        <Aviso>{erroApi && !['fullName', 'cpf', 'birthDate', 'phone', 'email'].includes(erroApi.campo) ? erroApi.texto : ''}</Aviso>
        <Input
          id="fp-nome"
          label="Nome completo"
          autoComplete="off"
          value={f.nome}
          onChange={set('nome')}
          erro={(tentou && e.nome) || doServidor('fullName')}
        />
        <div className="grid gap-x-3 sm:grid-cols-2">
          <Input
            id="fp-cpf"
            label={inicial ? 'Corrigir CPF (opcional)' : 'CPF'}
            inputMode="numeric"
            autoComplete="off"
            placeholder={inicial ? inicial.cpfMasked : '000.000.000-00'}
            value={f.cpf}
            onChange={set('cpf', formatarCpf)}
            erro={(tentou && e.cpf) || doServidor('cpf')}
            ajuda={inicial ? 'Preencha só para corrigir. A correção fica registrada na auditoria.' : 'Guardado criptografado.'}
          />
          <Input
            id="fp-nasc"
            label="Data de nascimento"
            type="date"
            max={hojeIso()}
            value={f.nasc}
            onChange={set('nasc')}
            erro={(tentou && e.nasc) || doServidor('birthDate')}
          />
          <Input
            id="fp-tel"
            label="Celular (opcional)"
            inputMode="tel"
            placeholder="(11) 90000-0000"
            value={f.tel}
            onChange={set('tel', formatarTelefone)}
            erro={(tentou && e.tel) || doServidor('phone')}
          />
          <Input
            id="fp-email"
            label="E-mail"
            type="email"
            autoComplete="off"
            value={f.email}
            onChange={set('email')}
            disabled={emailFixo}
            erro={(tentou && e.email) || doServidor('email')}
            ajuda={emailFixo ? 'O paciente já criou o acesso: o e-mail de entrada não muda por aqui.' : undefined}
          />
        </div>
        {!inicial && (
          <label className="flex items-start gap-3 rounded-xl bg-marca-50 p-3 text-sm text-marca-900 ring-1 ring-marca-100">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 accent-marca-700"
              checked={f.convite}
              onChange={(ev) => setF({ ...f, convite: ev.target.checked })}
            />
            <span>
              Enviar convite por e-mail para o paciente criar o acesso.{' '}
              <span className="text-marca-800">O termo de consentimento é aceito pelo próprio paciente no primeiro acesso. O link vale 7 dias.</span>
            </span>
          </label>
        )}
      </form>
    </Modal>
  )
}
