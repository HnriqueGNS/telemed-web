import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Consulta, Grade } from '../../api/agenda'
import type { Me } from '../../api/auth'
import type { Medico } from '../../api/medicos'
import { renderizar } from '../../test/renderizar'
import { ANA, HttpResponse, http, servidor } from '../../test/servidor'

// Dados fictícios. "Agora" fixo: quarta, 16/12/2026, 10:00 em Brasília.
const RECEPCAO: Me = {
  ...ANA,
  id: '6f1c2d3e-0000-4000-8000-0000000000d1',
  email: 'recepcao@vidaplena.med.br',
  fullName: 'Rita Recepção',
  roles: ['Reception'],
  twoFactorEnabled: false,
}
const MEDICO_ME: Me = { ...ANA, email: 'carlos.lima@vidaplena.med.br', fullName: 'Carlos Lima', roles: ['Doctor'] }

const CARLOS: Medico = {
  id: 'd0000000-0000-4000-8000-000000000001',
  fullName: 'Dr. Carlos Lima',
  email: 'carlos.lima@vidaplena.med.br',
  crm: '123456',
  crmState: 'SP',
  specialty: 'Cardiologia',
  access: 'active',
  createdAt: '2026-12-01T13:00:00Z',
}

const FUTURA: Consulta = {
  id: 'a0000000-0000-4000-8000-000000000001',
  patientId: 'p0000000-0000-4000-8000-000000000001',
  patientName: 'Mariana Alves',
  doctorId: CARLOS.id,
  doctorName: CARLOS.fullName,
  startsAt: '2026-12-17T13:00:00Z',
  endsAt: '2026-12-17T13:30:00Z',
  type: 'telehealth',
  reason: 'follow_up',
  status: 'confirmed',
  cancelReason: null,
  doctorUserId: 'u0000000-0000-4000-8000-000000000001',
}
const PASSADA: Consulta = {
  ...FUTURA,
  id: 'a0000000-0000-4000-8000-000000000002',
  patientId: 'p0000000-0000-4000-8000-000000000002',
  patientName: 'João Pereira',
  startsAt: '2026-12-16T11:00:00Z',
  endsAt: '2026-12-16T11:30:00Z',
  type: 'in_person',
  reason: 'first_visit',
}

const GRADE: Grade = {
  doctorId: CARLOS.id,
  slotMinutes: 30,
  offersTelehealth: true,
  offersInPerson: true,
  rules: [{ dayOfWeek: 1, start: '08:00', end: '12:00' }],
}

type Chamada = { metodo: string; caminho: string; corpo: unknown }

function servidorDaAgenda(me: Me) {
  const chamadas: Chamada[] = []
  const registrar = async (request: Request) =>
    chamadas.push({
      metodo: request.method,
      caminho: new URL(request.url).pathname,
      corpo: await request
        .clone()
        .json()
        .catch(() => null),
    })
  servidor.use(
    http.get('*/api/auth/me', () => HttpResponse.json(me)),
    http.get('*/api/doctors', () => HttpResponse.json([CARLOS])),
    http.get('*/api/appointments', () => HttpResponse.json([FUTURA, PASSADA])),
    http.get('*/api/doctors/:id/schedule', () => HttpResponse.json(GRADE)),
    http.put('*/api/doctors/:id/schedule', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json({ ...GRADE, ...((await request.json()) as object) })
    }),
    http.get('*/api/doctors/:id/blocks', () => HttpResponse.json([])),
    http.post('*/api/doctors/:id/blocks', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json({ id: 'b1', startDate: '2026-12-16', endDate: '2026-12-16' }, { status: 201 })
    }),
    http.get('*/api/doctors/:id/slots', () => HttpResponse.json(['2026-12-17T14:00:00Z', '2026-12-17T14:30:00Z'])),
    http.get('*/api/patients', () =>
      HttpResponse.json({
        items: [
          {
            id: 'p0000000-0000-4000-8000-000000000003',
            fullName: 'Lucas Martins',
            email: 'lucas@exemplo.test',
            cpfMasked: '•••.456.789-••',
            birthDate: '1990-05-10',
            access: 'active',
            consent: { status: 'active', version: '1.0', at: null },
          },
        ],
        total: 1,
        consentPending: 0,
        currentTermsVersion: '1.0',
      }),
    ),
    http.post('*/api/appointments', async ({ request }) => {
      await registrar(request)
      const corpo = (await request.json()) as { startsAt: string }
      return HttpResponse.json(
        { ...FUTURA, id: 'novo', patientName: 'Lucas Martins', startsAt: corpo.startsAt, status: 'awaiting_confirmation' },
        { status: 201 },
      )
    }),
    http.post('*/api/appointments/:id/cancel', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json({ ...FUTURA, status: 'cancelled', cancelReason: 'doctor_unavailable' })
    }),
    http.post('*/api/appointments/:id/outcome', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json({ ...PASSADA, status: 'completed' })
    }),
  )
  return chamadas
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T13:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('Agenda', () => {
  it('a recepção vê a semana no horário de Brasília e cancela com o motivo da lista', async () => {
    const chamadas = servidorDaAgenda(RECEPCAO)
    const { usuario } = renderizar('/agenda')
    expect(await screen.findByText(/14 de dez\. a 20 de dez\. de 2026/)).toBeInTheDocument()
    await usuario.click(await screen.findByRole('button', { name: '10:00, Mariana Alves, Teleconsulta, Confirmada' }))
    const detalhe = await screen.findByRole('dialog', { name: 'Detalhes da consulta' })
    expect(within(detalhe).getByText('Retorno')).toBeInTheDocument()
    expect(within(detalhe).getByText('30 minutos')).toBeInTheDocument()
    expect(within(detalhe).queryByRole('button', { name: /Consulta realizada/ })).not.toBeInTheDocument()

    await usuario.click(within(detalhe).getByRole('button', { name: 'Cancelar consulta' }))
    const cancelar = await screen.findByRole('dialog', { name: 'Cancelar consulta' })
    await usuario.selectOptions(within(cancelar).getByLabelText('Motivo do cancelamento'), 'Médico indisponível')
    await usuario.click(within(cancelar).getByRole('button', { name: 'Cancelar consulta' }))
    expect(await screen.findByText(/Consulta cancelada e horário liberado/)).toBeInTheDocument()
    expect(chamadas).toEqual([{ metodo: 'POST', caminho: `/api/appointments/${FUTURA.id}/cancel`, corpo: { reason: 'doctor_unavailable' } }])
  })

  it('nova consulta em etapas: paciente, médico e horário livre, confirmação', async () => {
    const chamadas = servidorDaAgenda(RECEPCAO)
    const { usuario } = renderizar('/agenda')
    await usuario.click(await screen.findByRole('button', { name: /Nova consulta/ }))
    const popup = await screen.findByRole('dialog', { name: 'Nova consulta' })
    await usuario.click(within(popup).getByRole('button', { name: /Continuar/ }))
    expect(within(popup).getByText('Escolha um paciente.')).toBeInTheDocument()

    await usuario.click(await within(popup).findByText('Lucas Martins'))
    await usuario.click(within(popup).getByRole('button', { name: /Continuar/ }))
    await usuario.selectOptions(within(popup).getByLabelText('Médico'), CARLOS.id)
    // O primeiro dia com horário livre já vem escolhido; o horário aparece em Brasília.
    await usuario.click(await within(popup).findByRole('button', { name: '11:00' }))
    await usuario.click(within(popup).getByRole('button', { name: /Continuar/ }))
    expect(within(popup).getByText('Quinta-feira, 17 de dezembro, 11:00')).toBeInTheDocument()
    await usuario.selectOptions(within(popup).getByLabelText('Motivo'), 'Retorno')
    await usuario.click(within(popup).getByRole('button', { name: /Marcar consulta/ }))

    expect(await screen.findByText(/Consulta marcada para 17 de dezembro às 11:00/)).toBeInTheDocument()
    expect(chamadas).toEqual([
      {
        metodo: 'POST',
        caminho: '/api/appointments',
        corpo: {
          patientId: 'p0000000-0000-4000-8000-000000000003',
          doctorId: CARLOS.id,
          startsAt: '2026-12-17T14:00:00Z',
          type: 'telehealth',
          reason: 'follow_up',
        },
      },
    ])
  })

  it('o médico não marca nem cancela, mas registra o desfecho depois do início', async () => {
    const chamadas = servidorDaAgenda(MEDICO_ME)
    const { usuario } = renderizar('/agenda')
    expect(await screen.findByText('Suas consultas')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Nova consulta/ })).not.toBeInTheDocument()

    await usuario.click(await screen.findByRole('button', { name: '10:00, Mariana Alves, Teleconsulta, Confirmada' }))
    let detalhe = await screen.findByRole('dialog', { name: 'Detalhes da consulta' })
    expect(within(detalhe).queryByRole('button', { name: 'Cancelar consulta' })).not.toBeInTheDocument()
    expect(within(detalhe).queryByRole('button', { name: /Remarcar/ })).not.toBeInTheDocument()
    expect(within(detalhe).queryByRole('button', { name: /Consulta realizada/ })).not.toBeInTheDocument()
    await usuario.keyboard('{Escape}')

    await usuario.click(screen.getByRole('button', { name: '08:00, João Pereira, Presencial, Confirmada' }))
    detalhe = await screen.findByRole('dialog', { name: 'Detalhes da consulta' })
    await usuario.click(within(detalhe).getByRole('button', { name: /Consulta realizada/ }))
    expect(await screen.findByText('Consulta registrada como realizada.')).toBeInTheDocument()
    expect(chamadas).toEqual([{ metodo: 'POST', caminho: `/api/appointments/${PASSADA.id}/outcome`, corpo: { status: 'completed' } }])
  })

  it('a recepção edita a grade e bloqueia um período na agenda do médico', async () => {
    const chamadas = servidorDaAgenda(RECEPCAO)
    const { usuario } = renderizar('/cadastros/medicos')
    await usuario.click(await screen.findByRole('button', { name: /Dr\. Carlos Lima/ }))
    await usuario.click(within(await screen.findByRole('dialog', { name: 'Dr. Carlos Lima' })).getByRole('button', { name: /Agenda do médico/ }))
    const popup = await screen.findByRole('dialog', { name: 'Agenda do médico' })

    await usuario.selectOptions(await within(popup).findByLabelText('Duração da consulta'), '20')
    await usuario.click(within(popup).getByRole('button', { name: 'Adicionar intervalo em Terça' }))
    await usuario.click(within(popup).getByLabelText('Presencial'))
    await usuario.click(within(popup).getByRole('button', { name: 'Salvar grade' }))
    expect(await within(popup).findByText(/Grade salva/)).toBeInTheDocument()

    await usuario.click(within(popup).getByRole('tab', { name: 'Bloqueios' }))
    expect(await within(popup).findByText('Nenhum bloqueio')).toBeInTheDocument()
    await usuario.click(within(popup).getByRole('button', { name: /Bloquear período/ }))
    await waitFor(() => expect(chamadas).toHaveLength(2))
    expect(chamadas).toEqual([
      {
        metodo: 'PUT',
        caminho: `/api/doctors/${CARLOS.id}/schedule`,
        corpo: {
          slotMinutes: 20,
          offersTelehealth: true,
          offersInPerson: false,
          rules: [
            { dayOfWeek: 1, start: '08:00', end: '12:00' },
            { dayOfWeek: 2, start: '08:00', end: '12:00' },
          ],
        },
      },
      { metodo: 'POST', caminho: `/api/doctors/${CARLOS.id}/blocks`, corpo: { startDate: '2026-12-16', endDate: '2026-12-16' } },
    ])
  })

  it('o médico vê a própria grade sem editar', async () => {
    servidorDaAgenda(MEDICO_ME)
    const { usuario } = renderizar('/cadastros/medicos')
    await usuario.click(await screen.findByRole('button', { name: /Dr\. Carlos Lima/ }))
    await usuario.click(within(await screen.findByRole('dialog', { name: 'Dr. Carlos Lima' })).getByRole('button', { name: /Agenda do médico/ }))
    const popup = await screen.findByRole('dialog', { name: 'Agenda do médico' })
    expect(await within(popup).findByText('08:00–12:00')).toBeInTheDocument()
    expect(within(popup).getByText('Teleconsulta e Presencial')).toBeInTheDocument()
    expect(within(popup).queryByRole('button', { name: 'Salvar grade' })).not.toBeInTheDocument()
    await usuario.click(within(popup).getByRole('tab', { name: 'Bloqueios' }))
    expect(await within(popup).findByText('Nenhum bloqueio')).toBeInTheDocument()
    expect(within(popup).queryByRole('button', { name: /Bloquear período/ })).not.toBeInTheDocument()
  })
})
