import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ANTECEDENCIA_MS, CHAVE_MINHAS, ativa, minhaAgendaApi, type MinhaConsulta } from '../../api/agenda'
import { CHAVE_CONSENTIMENTO, privacidadeApi } from '../../api/privacidade'
import { mensagemErro } from '../../lib/erros'
import { diaNaClinica, horaNaClinica, rotuloDia } from '../../lib/horario'

export const quandoPorExtenso = (c: MinhaConsulta) => `${rotuloDia(diaNaClinica(c.startsAt))}, ${horaNaClinica(c.startsAt)}`
export const diaCurto = (c: MinhaConsulta) =>
  rotuloDia(diaNaClinica(c.startsAt), { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '')

/** Cancelar e remarcar só com 24 h ou mais de antecedência (a API confere de novo). */
export const podeAlterar = (c: MinhaConsulta, agora = Date.now()) => ativa(c) && new Date(c.startsAt).getTime() - agora >= ANTECEDENCIA_MS

export function useMinhasConsultas() {
  return useQuery({ queryKey: CHAVE_MINHAS, queryFn: ({ signal }) => minhaAgendaApi.consultas(signal) })
}

export function useClinicaDoPaciente() {
  return useQuery({ queryKey: ['minha-clinica'], queryFn: ({ signal }) => minhaAgendaApi.clinica(signal), staleTime: 10 * 60_000 })
}

/** Agendar e remarcar exigem o aceite da versão vigente dos termos (spec telas-do-paciente, decisão 4). */
export function useTermosEmDia() {
  const q = useQuery({ queryKey: CHAVE_CONSENTIMENTO, queryFn: ({ signal }) => privacidadeApi.consentimento(signal) })
  return { consentimento: q.data, emDia: q.data?.status === 'active', carregado: q.isSuccess }
}

/** Confirmar presença numa consulta marcada pela clínica. */
export function useConfirmar(avisar: (t: string) => void, onErro: (t: string) => void) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => minhaAgendaApi.confirmar(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: CHAVE_MINHAS })
      avisar('Presença confirmada.')
    },
    onError: (e) => onErro(mensagemErro(e)),
  })
}
