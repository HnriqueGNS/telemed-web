import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Consulta, MinhaConsulta } from '../../api/agenda'
import type { Me } from '../../api/auth'
import type { Consentimento } from '../../api/privacidade'
import type { Sala } from '../../api/teleconsulta'
import { renderizar } from '../../test/renderizar'
import { ANA, HttpResponse, TERMOS, http, servidor } from '../../test/servidor'

vi.mock('../../lib/navegacao', () => ({ sairPara: vi.fn() }))
const { sairPara } = await import('../../lib/navegacao')

// O LiveKit de verdade precisa de WebRTC, que o jsdom não tem: a chamada usa uma sala falsa que registra a conexão.
const conexoes = vi.hoisted(() => [] as { url: string; token: string }[])
vi.mock('livekit-client', () => {
  class Room {
    remoteParticipants = new Map()
    localParticipant = {
      isMicrophoneEnabled: true,
      isCameraEnabled: true,
      setMicrophoneEnabled: vi.fn(async () => {}),
      setCameraEnabled: vi.fn(async () => {}),
    }
    on() {
      return this
    }
    async connect(url: string, token: string) {
      conexoes.push({ url, token })
    }
    async disconnect() {}
  }
  return {
    Room,
    RoomEvent: {},
    Track: { Kind: { Video: 'video', Audio: 'audio' } },
    DisconnectReason: { CLIENT_INITIATED: 1, ROOM_DELETED: 5 },
  }
})

// Dados fictícios. "Agora": quarta, 16/12/2026, 10:00 em Brasília; a teleconsulta é às 10:10.
const ID = 'a0000000-0000-4000-8000-000000000020'
const PACIENTE: Me = { ...ANA, id: 'u0000000-0000-4000-8000-000000000009', fullName: 'Mariana Alves', roles: ['Patient'], twoFactorEnabled: false }
const MEDICO: Me = { ...ANA, id: 'u0000000-0000-4000-8000-000000000001', fullName: 'Dr. Carlos Lima', roles: ['Doctor'], twoFactorEnabled: true }

const CONSULTA: MinhaConsulta = {
  id: ID,
  doctorId: 'd0000000-0000-4000-8000-000000000001',
  doctorName: 'Dr. Carlos Lima',
  doctorSpecialty: 'Cardiologia',
  startsAt: '2026-12-16T13:10:00Z',
  endsAt: '2026-12-16T13:40:00Z',
  type: 'telehealth',
  reason: 'follow_up',
  status: 'awaiting_confirmation',
  cancelReason: null,
}
const SALA: Sala = {
  appointmentId: ID,
  state: 'waiting',
  opensAt: '2026-12-16T12:55:00Z',
  closesAt: '2026-12-16T14:10:00Z',
  startsAt: CONSULTA.startsAt,
  patientName: 'Mariana Alves',
  doctorName: 'Dr. Carlos Lima',
  patientWaiting: false,
  token: null,
  status: 'confirmed',
  patientId: 'p0000000-0000-4000-8000-000000000001',
}
const ATIVO: Consentimento = {
  status: 'active',
  acceptedVersion: '1.0',
  acceptedAt: '2026-12-01T13:00:00Z',
  revokedAt: null,
  currentTerms: TERMOS,
  history: [{ version: '1.0', grantedAt: '2026-12-01T13:00:00Z', revokedAt: null }],
}

function comoPaciente(resposta: () => Response) {
  const chamadas: string[] = []
  servidor.use(
    http.get('*/api/auth/me', () => HttpResponse.json(PACIENTE)),
    http.get('*/api/consent', () => HttpResponse.json(ATIVO)),
    http.get('*/api/my/appointments', () => HttpResponse.json([CONSULTA])),
    http.get('*/api/my/clinic', () => HttpResponse.json({ name: 'Clínica Vida Plena', address: null })),
    http.post('*/api/my/appointments/:id/room', ({ request }) => {
      chamadas.push(new URL(request.url).pathname)
      return resposta()
    }),
  )
  return chamadas
}

beforeEach(() => {
  conexoes.length = 0
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T13:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('Teleconsulta do paciente', () => {
  it('entra pela próxima consulta do Início e fica na sala de espera', async () => {
    const chamadas = comoPaciente(() => HttpResponse.json(SALA))
    const { usuario } = renderizar('/painel')
    await usuario.click(await screen.findByRole('button', { name: /Entrar na sala de espera/ }))
    expect(await screen.findByText('Você está na sala de espera')).toBeInTheDocument()
    expect(screen.getByText(/vai iniciar a consulta das 10:10/)).toBeInTheDocument()
    expect(chamadas).toEqual([`/api/my/appointments/${ID}/room`])
    // jsdom não tem câmera: a prévia explica em vez de quebrar.
    expect(screen.getByText(/não dá acesso à câmera e ao microfone/)).toBeInTheDocument()
    expect(conexoes).toEqual([])
  })

  it('antes da hora, mostra quando a sala de espera abre', async () => {
    comoPaciente(() => HttpResponse.json({ error: 'A sala ainda não abriu.', opensAt: '2026-12-17T11:45:00Z' }, { status: 409 }))
    renderizar(`/teleconsulta/${ID}`)
    expect(await screen.findByText(/A sala de espera abre/)).toBeInTheDocument()
    expect(screen.getByText(/às 08:45/)).toBeInTheDocument()
  })

  it('sem consentimento vigente, pede o aceite dos termos', async () => {
    comoPaciente(() => HttpResponse.json({ error: 'Aceite os termos.', consentRequired: true }, { status: 403 }))
    renderizar(`/teleconsulta/${ID}`)
    expect(await screen.findByText(/aceite a versão vigente dos termos/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver termos' })).toHaveAttribute('href', '/privacidade')
  })

  it('com a regra de pagamento antes, oferece pagar e não abre a sala', async () => {
    comoPaciente(() =>
      HttpResponse.json(
        { error: 'A clínica pede o pagamento antes da teleconsulta. Pague para entrar na sala.', paymentRequired: true },
        { status: 402 },
      ),
    )
    servidor.use(
      http.post('*/api/my/appointments/:id/payment/checkout', () => HttpResponse.json({ checkoutUrl: 'https://mp.exemplo.test/checkout/pref-9' })),
    )
    const { usuario } = renderizar(`/teleconsulta/${ID}`)
    expect(await screen.findByText(/pede o pagamento antes da teleconsulta\. Assim que/)).toBeInTheDocument()
    expect(screen.queryByText('Você está na sala de espera')).not.toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: /Pagar a consulta/ }))
    await vi.waitFor(() => expect(sairPara).toHaveBeenCalledWith('https://mp.exemplo.test/checkout/pref-9'))
  })

  it('quando o médico inicia, a chamada abre com o token do paciente', async () => {
    comoPaciente(() => HttpResponse.json({ ...SALA, state: 'in_call', token: 'token-paciente' }))
    renderizar(`/teleconsulta/${ID}`)
    expect(await screen.findByRole('button', { name: /Sair/ })).toBeInTheDocument()
    expect(conexoes).toContainEqual({ url: 'ws://localhost:3000', token: 'token-paciente' })
  })

  it('consulta encerrada pelo médico', async () => {
    comoPaciente(() => HttpResponse.json({ ...SALA, state: 'ended', status: 'completed' }))
    renderizar(`/teleconsulta/${ID}`)
    expect(await screen.findByText('Consulta encerrada')).toBeInTheDocument()
  })
})

describe('Teleconsulta do médico', () => {
  it('vê o paciente na espera, inicia e encerra como realizada', async () => {
    const corpos: unknown[] = []
    servidor.use(
      http.get('*/api/auth/me', () => HttpResponse.json(MEDICO)),
      http.get('*/api/appointments/:id/room', () => HttpResponse.json({ ...SALA, patientWaiting: true })),
      http.get('*/api/appointments/:id/note', () => new HttpResponse(null, { status: 204 })),
      http.post('*/api/appointments/:id/room/start', () =>
        HttpResponse.json({ ...SALA, state: 'in_call', patientWaiting: true, token: 'token-medico' }),
      ),
      http.post('*/api/appointments/:id/room/end', async ({ request }) => {
        const corpo = await request.json()
        corpos.push(corpo)
        return HttpResponse.json({ ...SALA, state: 'ended', status: 'completed' })
      }),
    )
    const { usuario } = renderizar(`/teleconsulta/${ID}`)
    expect(await screen.findByText('Paciente na sala de espera')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: /Iniciar consulta/ }))
    expect(await screen.findByRole('button', { name: /Encerrar/ })).toBeInTheDocument()
    expect(conexoes.map((c) => c.token)).toContain('token-medico')

    await usuario.click(screen.getByRole('button', { name: /Encerrar/ }))
    const popup = await screen.findByRole('dialog', { name: 'Encerrar a teleconsulta' })
    // Ainda são 10:00 e a consulta é às 10:10: falta não pode ser registrada antes do horário.
    expect(within(popup).getByRole('button', { name: /Paciente faltou/ })).toBeDisabled()
    await usuario.click(within(popup).getByRole('button', { name: /Consulta realizada/ }))
    expect(await screen.findByText('Teleconsulta encerrada')).toBeInTheDocument()
    expect(corpos).toEqual([{ status: 'completed' }])
  })

  it('servidor de vídeo fora do ar: avisa sem abrir a chamada', async () => {
    servidor.use(
      http.get('*/api/auth/me', () => HttpResponse.json(MEDICO)),
      http.get('*/api/appointments/:id/room', () => HttpResponse.json(SALA)),
      http.post('*/api/appointments/:id/room/start', () => HttpResponse.json({ error: 'O vídeo está indisponível agora.' }, { status: 503 })),
    )
    const { usuario } = renderizar(`/teleconsulta/${ID}`)
    expect(await screen.findByText('O paciente ainda não entrou')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: /Iniciar consulta/ }))
    expect(await screen.findByText('O vídeo está indisponível agora.')).toBeInTheDocument()
    expect(conexoes).toEqual([])
  })

  it('no Painel, só a teleconsulta dele com a sala aberta ganha o acesso', async () => {
    const minha: Consulta = {
      id: ID,
      patientId: 'p0000000-0000-4000-8000-000000000001',
      patientName: 'Mariana Alves',
      doctorId: CONSULTA.doctorId,
      doctorName: CONSULTA.doctorName,
      startsAt: CONSULTA.startsAt,
      endsAt: CONSULTA.endsAt,
      type: 'telehealth',
      reason: 'follow_up',
      status: 'confirmed',
      cancelReason: null,
      doctorUserId: MEDICO.id,
    }
    // Mais tarde (sala fechada) e presencial: sem acesso.
    const tarde = {
      ...minha,
      id: 'a0000000-0000-4000-8000-000000000021',
      patientName: 'Bruno Dias',
      startsAt: '2026-12-16T18:00:00Z',
      endsAt: '2026-12-16T18:30:00Z',
    }
    const presencial = { ...minha, id: 'a0000000-0000-4000-8000-000000000022', patientName: 'Clara Nunes', type: 'in_person' as const }
    servidor.use(
      http.get('*/api/auth/me', () => HttpResponse.json(MEDICO)),
      http.get('*/api/appointments', () => HttpResponse.json([minha, tarde, presencial])),
      http.get('*/api/appointments/summary', () => HttpResponse.json({ awaitingTomorrow: 0, missingOutcome: 0, revokedWithUpcoming: [] })),
    )
    const { usuario } = renderizar('/painel')
    const abertas = await screen.findByRole('list', { name: 'Teleconsultas com a sala aberta' })
    expect(within(abertas).getAllByRole('listitem')).toHaveLength(1)
    expect(within(abertas).getByText(/Mariana Alves/)).toBeInTheDocument()
    servidor.use(http.get('*/api/appointments/:id/room', () => HttpResponse.json(SALA)))
    await usuario.click(within(abertas).getByRole('button', { name: /Abrir sala/ }))
    expect(await screen.findByText('O paciente ainda não entrou')).toBeInTheDocument()
  })

  it('a recepção não tem sala: volta para a agenda', async () => {
    servidor.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ ...ANA, roles: ['Reception'], twoFactorEnabled: false })),
      http.get('*/api/appointments', () => HttpResponse.json([])),
      http.get('*/api/doctors', () => HttpResponse.json([])),
    )
    renderizar(`/teleconsulta/${ID}`)
    expect(await screen.findByRole('heading', { name: 'Agenda', level: 1 })).toBeInTheDocument()
  })
})
