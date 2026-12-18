import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { CHAVE_MEDICOS, type Medico } from '../../api/medicos'
import { PRECO_MAX, PRECO_MIN, lerReais, pagamentosApi, paraCampo, reais } from '../../api/pagamentos'
import { Aviso, Btn, Input, Modal } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'

/** Valores das consultas do médico, por tipo (spec pagamentos). Só o admin; vazio deixa o tipo sem cobrança. */
export function PrecosMedico({ m, onClose, avisar }: { m: Medico; onClose: () => void; avisar: (t: string) => void }) {
  const client = useQueryClient()
  const [tele, setTele] = useState(paraCampo(m.telehealthPriceCents ?? null))
  const [presencial, setPresencial] = useState(paraCampo(m.inPersonPriceCents ?? null))
  const [erros, setErros] = useState<{ tele?: string; presencial?: string }>({})
  const [erro, setErro] = useState('')

  const salvar = useMutation({
    mutationFn: (v: { tele: number | null; presencial: number | null }) => pagamentosApi.salvarPrecos(m.id, v.tele, v.presencial),
    onSuccess: (atual) => {
      client.setQueryData<Medico[]>(CHAVE_MEDICOS, (l) => l?.map((x) => (x.id === m.id ? { ...x, ...atual } : x)))
      avisar(`Valores de ${m.fullName} salvos. As consultas já marcadas mantêm o valor de antes.`)
      onClose()
    },
    onError: (e) => setErro(mensagemErro(e)),
  })

  function validar(texto: string) {
    const v = lerReais(texto)
    if (v === null) return { v }
    if (Number.isNaN(v) || v < PRECO_MIN || v > PRECO_MAX)
      return { v, erro: `Informe um valor entre ${reais(PRECO_MIN)} e ${reais(PRECO_MAX)}, ou deixe vazio.` }
    return { v }
  }

  function enviar(ev: FormEvent) {
    ev.preventDefault()
    setErro('')
    const t = validar(tele)
    const p = validar(presencial)
    setErros({ tele: t.erro, presencial: p.erro })
    if (t.erro || p.erro) return
    salvar.mutate({ tele: t.v, presencial: p.v })
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Valores das consultas"
      sub={m.fullName}
      footer={
        <>
          <Btn variante="s" onClick={onClose}>
            Cancelar
          </Btn>
          <Btn type="submit" form="form-precos" carregando={salvar.isPending}>
            Salvar valores
          </Btn>
        </>
      }
    >
      <form id="form-precos" onSubmit={enviar} noValidate>
        <Aviso>{erro}</Aviso>
        <Input
          id="preco-tele"
          label="Teleconsulta (R$)"
          inputMode="decimal"
          placeholder="Sem cobrança"
          value={tele}
          onChange={(e) => setTele(e.target.value)}
          erro={erros.tele}
        />
        <Input
          id="preco-presencial"
          label="Presencial (R$)"
          inputMode="decimal"
          placeholder="Sem cobrança"
          value={presencial}
          onChange={(e) => setPresencial(e.target.value)}
          erro={erros.presencial}
        />
        <p className="text-sm text-slate-600">
          O valor é copiado para a consulta na hora da marcação: mudar aqui não altera as já marcadas. Deixe vazio para não cobrar.
        </p>
      </form>
    </Modal>
  )
}
