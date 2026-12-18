import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { ErroApi } from '../../api/cliente'
import { CHAVE_CLINICA, clinicaApi, type Clinica } from '../../api/medicos'
import { Aviso, Btn, Cartao, Icon, Input } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { cnpjValido, formatarCnpj } from '../../lib/validacao'
import { CarregandoBloco, FalhaBloco } from './Blocos'
import { PagamentosClinica } from './PagamentosClinica'
import { TermosClinica } from './TermosClinica'

/** Aba Clínica: a equipe consulta; só o admin altera nome, CNPJ e endereço e publica os termos. */
export function AbaClinica({ admin }: { admin: boolean }) {
  const dados = useQuery({ queryKey: CHAVE_CLINICA, queryFn: ({ signal }) => clinicaApi.dados(signal) })
  const c = dados.data

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-6">
        <Cartao titulo="Dados da clínica" corpo={c ? 'p-5' : 'p-0'}>
          {dados.isPending && <CarregandoBloco />}
          {dados.isError && <FalhaBloco erro={dados.error} onTentar={() => void dados.refetch()} />}
          {c && (admin ? <FormClinica key={c.id} c={c} /> : <DadosLeitura c={c} />)}
        </Cartao>
        {admin && <PagamentosClinica />}
        {admin && <TermosClinica />}
      </div>
      <Cartao titulo="Equipe e acesso">
        <ul className="space-y-3 text-sm text-slate-700">
          <li className="flex justify-between">
            <span>Médicos ativos</span>
            <b>{c?.activeDoctors ?? '—'}</b>
          </li>
          <li className="flex justify-between">
            <span>Pacientes</span>
            <b>{c?.patients ?? '—'}</b>
          </li>
          <li className="flex gap-2 rounded-lg bg-marca-50 p-3 text-marca-900">
            <Icon name="shield-lock" className="mt-0.5" />
            Os dados desta clínica ficam isolados das demais clínicas da plataforma.
          </li>
        </ul>
      </Cartao>
    </div>
  )
}

function DadosLeitura({ c }: { c: Clinica }) {
  return (
    <>
      <dl className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
        {[
          ['Nome', c.name],
          ['CNPJ', c.cnpj ?? '—'],
          ['Endereço', c.address ?? '—'],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 p-3">
            <dt className="shrink-0 text-sm text-slate-600">{k}</dt>
            <dd className="min-w-0 text-right font-medium text-slate-900">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-slate-600">Só a administração altera os dados da clínica.</p>
    </>
  )
}

function FormClinica({ c }: { c: Clinica }) {
  const client = useQueryClient()
  // Começa com os dados carregados; depois de salvar, o formulário já tem os valores enviados.
  const [f, setF] = useState({ nome: c.name, cnpj: c.cnpj ?? '', endereco: c.address ?? '' })
  const [tentou, setTentou] = useState(false)
  const [ok, setOk] = useState(false)
  const [erroApi, setErroApi] = useState<{ campo: string; texto: string } | null>(null)

  const e = {
    nome: f.nome.trim().length < 3 && 'Informe o nome da clínica.',
    cnpj: f.cnpj.trim() !== '' && !cnpjValido(f.cnpj) && 'CNPJ inválido.',
    endereco: f.endereco.trim() !== '' && f.endereco.trim().length < 5 && 'Endereço muito curto.',
  }
  const doServidor = (campo: string) => (erroApi?.campo === campo ? erroApi.texto : false)

  const salvar = useMutation({
    mutationFn: () => clinicaApi.salvar({ name: f.nome.trim(), cnpj: f.cnpj.trim() || null, address: f.endereco.trim() || null }),
    onSuccess: (atual) => {
      client.setQueryData(CHAVE_CLINICA, atual)
      setOk(true)
    },
    onError: (err) => {
      const campo = err instanceof ErroApi && typeof err.sinais.field === 'string' ? err.sinais.field : ''
      setErroApi({ campo, texto: mensagemErro(err) })
    },
  })

  function enviar(ev: FormEvent) {
    ev.preventDefault()
    setTentou(true)
    setOk(false)
    setErroApi(null)
    if (!Object.values(e).some(Boolean)) salvar.mutate()
  }

  return (
    <form noValidate onSubmit={enviar}>
      <Aviso tom="ok">{ok ? 'Dados da clínica salvos.' : ''}</Aviso>
      <Aviso>{erroApi && !['name', 'cnpj', 'address'].includes(erroApi.campo) ? erroApi.texto : ''}</Aviso>
      <Input
        id="cl-nome"
        label="Nome da clínica"
        value={f.nome}
        onChange={(ev) => setF({ ...f, nome: ev.target.value })}
        erro={(tentou && e.nome) || doServidor('name')}
      />
      <Input
        id="cl-cnpj"
        label="CNPJ (opcional)"
        inputMode="numeric"
        placeholder="00.000.000/0000-00"
        value={f.cnpj}
        onChange={(ev) => setF({ ...f, cnpj: formatarCnpj(ev.target.value) })}
        erro={(tentou && e.cnpj) || doServidor('cnpj')}
      />
      <Input
        id="cl-endereco"
        label="Endereço de atendimento (opcional)"
        placeholder="Rua, número, sala · Cidade/UF"
        value={f.endereco}
        onChange={(ev) => setF({ ...f, endereco: ev.target.value })}
        erro={(tentou && e.endereco) || doServidor('address')}
        ajuda="Aparece para o paciente nas consultas presenciais."
      />
      <Btn type="submit" carregando={salvar.isPending}>
        Salvar
      </Btn>
    </form>
  )
}
