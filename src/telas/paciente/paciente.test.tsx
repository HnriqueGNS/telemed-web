import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Consulta, MedicoAgendavel, MinhaConsulta, ResumoAgenda } from '../../api/agenda'
import type { Me } from '../../api/auth'
import type { Paciente } from '../../api/pacientes'
import type { Consentimento } from '../../api/privacidade'
import { renderizar } from '../../test/renderizar'
import { ANA, HttpResponse, TERMOS, http, servidor } from '../../test/servidor'

// Dados fictícios. "Agora" fixo: quarta, 16/12/2026, 10:00 em Brasília.
const PACIENTE_ME: Me = { ...ANA, fullName: 'Mariana Alves', email: 'mariana@exemplo.test', roles: ['Patient'], twoFactorEnabled: false }
const RECEPCAO: Me = { ...ANA, fullName: 'Rita Recepção', roles: ['Reception'], twoFactorEnabled: false }

const CARLOS: MedicoAgendavel = {
  id: 'd0000000-0000-4000-8000-000000000001',
  fullName: 'Dr. Carlos Lima',
  specialty: 'Cardiologia',
  offersTelehealth: true,
  offersInPerson: true,
  slotMinutes: 30,
}
const SO_PRESENCIAL: MedicoAgendavel = { ...CARLOS, id: 'd0000000-0000-4000-8000-000000000002', fullName: 'Dra. Paula Reis', offersTelehealth: false }

/** Amanhã às 09:00: faltam menos de 24 h. */
const PERTO: MinhaConsulta = {
  id: 'a0000000-0000-4000-8000-000000000001',
  doctorId: CARLOS.id,
  doctorName: CARLOS.fullName,
  doctorSpecialty: CARLOS.specialty,
  startsAt: '2026-12-17T12:00:00Z',
  endsAt: '2026-12-17T12:30:00Z',
  type: 'in_person',
  reason: 'follow_up',
  status: 'confirmed',
  cancelReason: null,
}
/** Sexta às 10:00, marcada pela clínica. */
const AGUARDANDO: MinhaConsulta = {
  ...PERTO,
  id: 'a0000000-0000-4000-8000-000000000002',
  startsAt: '2026-12-18T13:00:00Z',
  endsAt: '2026-12-18T13:30:00Z',
  type: 'telehealth',
  reason: 'first_visit',
  status: 'awaiting_confirmation',
}
const ANTIGA: MinhaConsulta = {
  ...PERTO,
  id: 'a0000000-0000-4000-8000-000000000003',
  startsAt: '2026-12-10T13:00:00Z',
  endsAt: '2026-12-10T13:30:00Z',
  status: 'completed',
}

const ATIVO: Consentimento = {
  status: 'active',
  acceptedVersion: '1.0',
  acceptedAt: '2026-12-01T13:00:00Z',
  revokedAt: null,
  currentTerms: TERMOS,
  history: [{ version: '1.0', grantedAt: '2026-12-01T13:00:00Z', revokedAt: null }],
}
const REVOGADO: Consentimento = { ...ATIVO, status: 'revoked', revokedAt: '2026-12-10T13:00:00Z' }

type Chamada = { caminho: string; corpo: unknown }

function servidorDoPaciente(consentimento = ATIVO) {
  const chamadas: Chamada[] = []
  const registrar = async (request: Request) => {
    const corpo = await request.json().catch(() => null)
    chamadas.push({ caminho: new URL(request.url).pathname, corpo })
    return corpo as Record<string, string>
  }
  servidor.use(
    http.get('*/api/auth/me', () => HttpResponse.json(PACIENTE_ME)),
    http.get('*/api/consent', () => HttpResponse.json(consentimento)),
    http.get('*/api/my/appointments', () => HttpResponse.json([ANTIGA, PERTO, AGUARDANDO])),
    http.get('*/api/my/clinic', () => HttpResponse.json({ name: 'Clínica Vida Plena', address: 'Rua das Flores, 100 - São Paulo/SP' })),
    http.get('*/api/my/doctors', () => HttpResponse.json([CARLOS, SO_PRESENCIAL])),
    // 10:00 de sexta bate com a consulta que a paciente já tem: some da lista.
    http.get('*/api/my/doctors/:id/slots', () => HttpResponse.json(['2026-12-18T13:00:00Z', '2026-12-18T14:00:00Z'])),
    http.post('*/api/my/appointments/:id/confirm', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json({ ...AGUARDANDO, status: 'confirmed' })
    }),
    http.post('*/api/my/appointments/:id/cancel', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json({ ...AGUARDANDO, status: 'cancelled', cancelReason: 'feeling_better' })
    }),
    http.post('*/api/my/appointments', async ({ request }) => {
      const corpo = await registrar(request)
      return HttpResponse.json({ ...AGUARDANDO, id: 'nova', startsAt: corpo.startsAt, status: 'confirmed' }, { status: 201 })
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

describe('Telas do paciente', () => {
  it('Início destaca a próxima consulta com o endereço e confirma a presença pela lista', async () => {
    const chamadas = servidorDoPaciente()
    const { usuario } = renderizar('/painel')
    expect(await screen.findByText('Quinta-feira, 17 de dezembro, 09:00')).toBeInTheDocument()
    expect(await screen.findByText('Rua das Flores, 100 - São Paulo/SP')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Minhas consultas' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Agenda' })).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: /Dr\. Carlos Lima.*Confirme sua presença/ }))
    const detalhe = await screen.findByRole('dialog', { name: 'Detalhes da consulta' })
    expect(within(detalhe).getByText('Primeira consulta')).toBeInTheDocument()
    await usuario.click(within(detalhe).getByRole('button', { name: /Confirmar presença/ }))
    expect(await screen.findByText('Presença confirmada.')).toBeInTheDocument()
    expect(chamadas).toEqual([{ caminho: `/api/my/appointments/${AGUARDANDO.id}/confirm`, corpo: {} }])
  })

  it('Minhas consultas: com menos de 24 h só a recepção altera; antes disso o paciente cancela com o motivo', async () => {
    const chamadas = servidorDoPaciente()
    const { usuario } = renderizar('/consultas')
    await usuario.click(await screen.findByRole('button', { name: /qui.*17\/12/i }))
    let detalhe = await screen.findByRole('dialog', { name: 'Detalhes da consulta' })
    expect(within(detalhe).getByText(/Faltam menos de 24 h/)).toBeInTheDocument()
    expect(within(detalhe).queryByRole('button', { name: 'Cancelar consulta' })).not.toBeInTheDocument()
    await usuario.keyboard('{Escape}')

    await usuario.click(screen.getByRole('button', { name: /sex.*18\/12/i }))
    detalhe = await screen.findByRole('dialog', { name: 'Detalhes da consulta' })
    await usuario.click(within(detalhe).getByRole('button', { name: 'Cancelar consulta' }))
    const cancelar = await screen.findByRole('dialog', { name: 'Cancelar consulta' })
    await usuario.selectOptions(within(cancelar).getByLabelText('Por que você vai cancelar?'), 'Já resolvi o problema')
    await usuario.click(within(cancelar).getByRole('button', { name: 'Cancelar consulta' }))
    expect(await screen.findByText('Consulta cancelada.')).toBeInTheDocument()
    expect(chamadas).toEqual([{ caminho: `/api/my/appointments/${AGUARDANDO.id}/cancel`, corpo: { reason: 'feeling_better' } }])

    await usuario.click(screen.getByRole('tab', { name: /Anteriores/ }))
    expect(await screen.findByText('Realizada')).toBeInTheDocument()
  })

  it('agenda em 3 etapas sem oferecer horário que bate com outra consulta da paciente', async () => {
    const chamadas = servidorDoPaciente()
    const { usuario } = renderizar('/consultas')
    await usuario.click(await screen.findByRole('button', { name: /Agendar consulta/ }))
    const popup = await screen.findByRole('dialog', { name: 'Agendar consulta' })
    // Teleconsulta: quem só atende presencial não aparece.
    expect(await within(popup).findByText('Dr. Carlos Lima')).toBeInTheDocument()
    expect(within(popup).queryByText('Dra. Paula Reis')).not.toBeInTheDocument()
    await usuario.click(within(popup).getByRole('button', { name: /Continuar/ }))
    expect(within(popup).getByText('Escolha um médico.')).toBeInTheDocument()

    await usuario.click(within(popup).getByText('Dr. Carlos Lima'))
    await usuario.click(within(popup).getByRole('button', { name: /Continuar/ }))
    await usuario.click(await within(popup).findByRole('button', { name: '11:00' }))
    expect(within(popup).queryByRole('button', { name: '10:00' })).not.toBeInTheDocument()
    await usuario.click(within(popup).getByRole('button', { name: /Continuar/ }))
    expect(within(popup).getByText('Sexta-feira, 18 de dezembro, 11:00')).toBeInTheDocument()
    await usuario.selectOptions(within(popup).getByLabelText('Motivo'), 'Retorno')
    await usuario.click(within(popup).getByRole('button', { name: /^Agendar$/ }))

    expect(await screen.findByText('Consulta agendada e confirmada.')).toBeInTheDocument()
    expect(chamadas).toEqual([
      { caminho: '/api/my/appointments', corpo: { doctorId: CARLOS.id, startsAt: '2026-12-18T14:00:00Z', type: 'telehealth', reason: 'follow_up' } },
    ])
  })

  it('com o consentimento revogado, agendar fica bloqueado e o aviso leva aos termos', async () => {
    servidorDoPaciente(REVOGADO)
    renderizar('/painel')
    expect(await screen.findByText(/Você revogou o consentimento/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver termos' })).toHaveAttribute('href', '/privacidade')
    for (const b of screen.getAllByRole('button', { name: /Agendar consulta/ })) expect(b).toBeDisabled()
  })

  it('o paciente não abre a Agenda da equipe', async () => {
    servidorDoPaciente()
    renderizar('/agenda')
    expect(await screen.findByText('Quinta-feira, 17 de dezembro, 09:00')).toBeInTheDocument()
  })
})

describe('Painel da equipe', () => {
  const HOJE: Consulta = {
    id: 'a0000000-0000-4000-8000-000000000010',
    patientId: 'c0000000-0000-4000-8000-000000000001',
    patientName: 'Lucas Martins',
    doctorId: CARLOS.id,
    doctorName: CARLOS.fullName,
    startsAt: '2026-12-16T17:00:00Z',
    endsAt: '2026-12-16T17:30:00Z',
    type: 'telehealth',
    reason: 'follow_up',
    status: 'confirmed',
    cancelReason: null,
    doctorUserId: 'u0000000-0000-4000-8000-000000000001',
  }
  const RESUMO: ResumoAgenda = {
    awaitingTomorrow: 2,
    missingOutcome: 1,
    revokedWithUpcoming: [
      { patientId: 'c0000000-0000-4000-8000-000000000009', fullName: 'Bruna Costa', upcoming: 1, revokedAt: '2026-12-15T13:00:00Z' },
    ],
  }
  const BRUNA: Paciente = {
    id: 'c0000000-0000-4000-8000-000000000009',
    fullName: 'Bruna Costa',
    email: 'bruna@exemplo.test',
    cpfMasked: '•••.111.222-••',
    birthDate: '1992-07-01',
    access: 'active',
    consent: { status: 'revoked', version: '1.0', at: '2026-12-15T13:00:00Z' },
    phone: null,
    currentTermsVersion: '1.0',
    createdAt: '2026-12-01T13:00:00Z',
  }

  it('mostra o dia e as pendências; a revogação abre a ficha do paciente', async () => {
    servidor.use(
      http.get('*/api/auth/me', () => HttpResponse.json(RECEPCAO)),
      http.get('*/api/appointments', () => HttpResponse.json([HOJE])),
      http.get('*/api/appointments/summary', () => HttpResponse.json(RESUMO)),
      http.get('*/api/patients', () => HttpResponse.json({ items: [], total: 0, consentPending: 0, currentTermsVersion: '1.0' })),
      http.get('*/api/patients/:id', () => HttpResponse.json(BRUNA)),
    )
    const { usuario } = renderizar('/painel')
    expect(await screen.findByText('Lucas Martins')).toBeInTheDocument()
    expect(screen.getByText('2 consulta(s) de amanhã aguardam a confirmação do paciente')).toBeInTheDocument()
    expect(screen.getByText(/1 consulta\(s\) já passaram/)).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: /Bruna Costa revogou o consentimento e tem uma consulta marcada/ }))
    const ficha = await screen.findByRole('dialog', { name: 'Ficha do paciente' })
    expect(await within(ficha).findByText(/Revogado em/)).toBeInTheDocument()
  })
})
