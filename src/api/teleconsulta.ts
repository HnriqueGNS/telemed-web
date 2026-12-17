import { api } from './cliente'

export type EstadoSala = 'not_open' | 'waiting' | 'in_call' | 'ended' | 'closed'

/** Sala da teleconsulta (spec teleconsulta). token só vem quando a pessoa pode entrar na chamada. */
export type Sala = {
  appointmentId: string
  state: EstadoSala
  opensAt: string
  closesAt: string
  startsAt: string
  patientName: string
  doctorName: string
  patientWaiting: boolean
  token: string | null
  status: string
  patientId: string
}

const id = encodeURIComponent

export const teleApi = {
  /** Médico da consulta. */
  sala: (consulta: string, signal?: AbortSignal) => api<Sala>(`/appointments/${id(consulta)}/room`, { signal }),
  iniciar: (consulta: string) => api<Sala>(`/appointments/${id(consulta)}/room/start`, { corpo: {} }),
  encerrar: (consulta: string, status: 'completed' | 'no_show') => api<Sala>(`/appointments/${id(consulta)}/room/end`, { corpo: { status } }),
  /** Paciente: entra ou continua na sala de espera (chamado a cada 5 s enquanto espera). */
  esperar: (consulta: string, signal?: AbortSignal) => api<Sala>(`/my/appointments/${id(consulta)}/room`, { corpo: {}, signal }),
}

/** A sala de espera abre 15 min antes e aceita entrada até 30 min depois do fim previsto. */
export const ABRE_ANTES_MS = 15 * 60_000
export const FECHA_DEPOIS_MS = 30 * 60_000

/** Sinalização do LiveKit no próprio domínio (o proxy encaminha /rtc). */
export const urlDoVideo = () => `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}`
