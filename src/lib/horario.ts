/**
 * Datas e horas da agenda sempre no fuso da clínica (spec agenda, decisão 5: America/Sao_Paulo para todas).
 * A API guarda e devolve UTC; as datas AAAA-MM-DD trafegam como dias de calendário, sem hora.
 */
export const FUSO = 'America/Sao_Paulo'

/** Dia (AAAA-MM-DD) de um instante no fuso da clínica. */
export function diaNaClinica(instante: string | Date) {
  return new Date(instante).toLocaleDateString('sv-SE', { timeZone: FUSO })
}

export const hojeNaClinica = (agora = new Date()) => diaNaClinica(agora)

/** "14:30" de um instante UTC, no fuso da clínica. */
export function horaNaClinica(instante: string | Date) {
  return new Date(instante).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' })
}

/** Minutos desde a meia-noite, no fuso da clínica. */
export function minutosNaClinica(instante: string | Date) {
  const [h, m] = horaNaClinica(instante).split(':').map(Number)
  return h * 60 + m
}

const meioDia = (dia: string) => {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d, 12))
}

export function somarDias(dia: string, n: number) {
  const d = meioDia(dia)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** 0 = domingo. */
export const diaDaSemana = (dia: string) => meioDia(dia).getUTCDay()

/** Segunda-feira da semana do dia. */
export const inicioDaSemana = (dia: string) => somarDias(dia, -((diaDaSemana(dia) + 6) % 7))

/** Formata um dia de calendário: o fuso UTC evita que ele mude de data. */
export function rotuloDia(dia: string, opcoes: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) {
  const t = meioDia(dia).toLocaleDateString('pt-BR', { ...opcoes, timeZone: 'UTC' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export const NOMES_DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'] as const

export const hhmm = (minutos: number) => `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`
