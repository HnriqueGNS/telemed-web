import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Consulta, MedicoAgendavel, MinhaConsulta } from '../api/agenda'
import type { Me } from '../api/auth'
import type { Clinica, Medico } from '../api/medicos'
import type { Pagamento, RegrasPagamento } from '../api/pagamentos'
import type { Consentimento } from '../api/privacidade'
import { renderizar } from '../test/renderizar'
import { ANA, HttpResponse, TERMOS, http, servidor } from '../test/servidor'

vi.mock('../lib/navegacao', () => ({ sairPara: vi.fn() }))
const { sairPara } = await import('../lib/navegacao')

// Dados fictícios. "Agora" fixo: quarta, 16/12/2026, 10:00 em Brasília.
const RECEPCAO: Me = { ...ANA, fullName: 'Rita Recepção', roles: ['Reception'], twoFactorEnabled: false }
const ADMIN: Me = { ...ANA, roles: ['Admin'] }
const PACIENTE: Me = { ...ANA, fullName: 'Mariana Alves', email: 'mariana@exemplo.test', roles: ['Patient'], twoFactorEnabled: false }

const CARLOS: Medico = {
  id: 'd0000000-0000-4000-8000-000000000001',
  fullName: 'Dr. Carlos Lima',
  email: 'carlos.lima@exemplo.test',
  crm: '123456',
  crmState: 'SP',
  specialty: 'Cardiologia',
  access: 'active',
  createdAt: '2026-12-01T13:00:00Z',
  telehealthPriceCents: 25000,
  inPersonPriceCents: null,
}
const CONSULTA: Consulta = {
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
  payment: { status: 'pending', amountCents: 25000 },
}
const PAGAMENTO: Pagamento = {
  id: 'f0000000-0000-4000-8000-000000000001',
  appointmentId: CONSULTA.id,
  amountCents: 25000,
  originalAmountCents: 25000,
  status: 'pending',
  method: null,
  reason: null,
  canPayOnline: true,
  refundFailed: false,
  testGateway: false,
  createdAt: '2026-12-10T13:00:00Z',
  paidAt: null,
  refundedAt: null,
}
const MINHA: MinhaConsulta = {
  id: CONSULTA.id,
  doctorId: CARLOS.id,
  doctorName: CARLOS.fullName,
  doctorSpecialty: CARLOS.specialty,
  startsAt: '2026-12-18T13:00:00Z',
  endsAt: '2026-12-18T13:30:00Z',
  type: 'telehealth',
  reason: 'follow_up',
  status: 'confirmed',
  cancelReason: null,
  payment: { status: 'pending', amountCents: 25000 },
}
const ATIVO: Consentimento = {
  status: 'active',
  acceptedVersion: '1.0',
  acceptedAt: '2026-12-01T13:00:00Z',
  revokedAt: null,
  currentTerms: TERMOS,
  history: [{ version: '1.0', grantedAt: '2026-12-01T13:00:00Z', revokedAt: null }],
}
const REGRAS: RegrasPagamento = {
  requireTelehealthPrepayment: false,
  hasCredentials: false,
  onlineAvailable: true,
  testGateway: false,
  webhookUrl: 'https://telemed.exemplo.test/api/payments/webhooks/mercadopago/11111111-1111-1111-1111-111111111111',
}
const CLINICA: Clinica = {
  id: '11111111-1111-1111-1111-111111111111',
  name: 'Clínica Vida Plena',
  cnpj: null,
  address: null,
  activeDoctors: 1,
  patients: 3,
}

type Chamada = { metodo: string; caminho: string; corpo: unknown }
function gravar() {
  const chamadas: Chamada[] = []
  const registrar = async (request: Request) => {
    const corpo = request.method === 'GET' ? null : await request.json().catch(() => null)
    chamadas.push({ metodo: request.method, caminho: new URL(request.url).pathname, corpo })
    return corpo as Record<string, unknown>
  }
  return { chamadas, registrar }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T13:00:00Z') })
  vi.mocked(sairPara).mockClear()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('Pagamentos na agenda', () => {
  function servidorDaAgenda(me: Me, pagamento: Pagamento = PAGAMENTO) {
    const { chamadas, registrar } = gravar()
    let atual = pagamento
    servidor.use(
      http.get('*/api/auth/me', () => HttpResponse.json(me)),
      http.get('*/api/doctors', () => HttpResponse.json([CARLOS])),
      http.get('*/api/appointments', () => HttpResponse.json([CONSULTA])),
      http.get('*/api/appointments/:id/payment', () => HttpResponse.json(atual)),
      http.post('*/api/payments/:id/discount', async ({ request }) => {
        const corpo = await registrar(request)
        if ((corpo.reason as string).includes('erro')) return HttpResponse.json({ error: 'Informe o motivo.' }, { status: 400 })
        atual = { ...atual, amountCents: corpo.amountCents as number, reason: corpo.reason as string }
        return HttpResponse.json(atual)
      }),
      http.post('*/api/payments/:id/manual', async ({ request }) => {
        const corpo = await registrar(request)
        atual = { ...atual, status: 'paid', method: corpo.method as Pagamento['method'], paidAt: '2026-12-16T13:00:00Z' }
        return HttpResponse.json(atual)
      }),
      http.post('*/api/payments/:id/refund', async ({ request }) => {
        await registrar(request)
        return HttpResponse.json({ error: 'O Mercado Pago não respondeu. Tente de novo em instantes.' }, { status: 502 })
      }),
    )
    return chamadas
  }

  it('a recepção dá desconto com motivo e registra o pagamento no balcão', async () => {
    const chamadas = servidorDaAgenda(RECEPCAO)
    const { usuario } = renderizar('/agenda')
    await usuario.click(await screen.findByRole('button', { name: '10:00, Mariana Alves, Teleconsulta, Confirmada' }))
    const detalhe = await screen.findByRole('dialog', { name: 'Detalhes da consulta' })
    let bloco = await within(detalhe).findByRole('region', { name: 'Pagamento' })
    expect(within(bloco).getByText('R$ 250,00')).toBeInTheDocument()
    expect(within(bloco).getByText('A pagar')).toBeInTheDocument()

    await usuario.click(within(bloco).getByRole('button', { name: /Desconto/ }))
    const desconto = await screen.findByRole('dialog', { name: 'Dar desconto' })
    await usuario.type(within(desconto).getByLabelText('Novo valor (R$)'), '300')
    await usuario.click(within(desconto).getByRole('button', { name: 'Dar desconto' }))
    expect(within(desconto).getByText(/menor que R\$ 250,00/)).toBeInTheDocument()
    await usuario.clear(within(desconto).getByLabelText('Novo valor (R$)'))
    await usuario.type(within(desconto).getByLabelText('Novo valor (R$)'), '180,50')
    await usuario.click(within(desconto).getByRole('button', { name: 'Dar desconto' }))
    expect(within(desconto).getByText('Informe o motivo.')).toBeInTheDocument()
    expect(chamadas).toHaveLength(0)
    await usuario.type(within(desconto).getByLabelText('Motivo'), 'Convênio fictício')
    await usuario.click(within(desconto).getByRole('button', { name: 'Dar desconto' }))
    expect(await screen.findByText('Valor da consulta alterado para R$ 180,50.')).toBeInTheDocument()
    // O aviso fecha o popup; ao reabrir, o motivo aparece para a recepção.
    await usuario.click(screen.getByRole('button', { name: /10:00, Mariana Alves/ }))
    bloco = await within(await screen.findByRole('dialog', { name: 'Detalhes da consulta' })).findByRole('region', { name: 'Pagamento' })
    expect(within(bloco).getByText('Convênio fictício')).toBeInTheDocument()

    await usuario.click(within(bloco).getByRole('button', { name: /Registrar pagamento/ }))
    const manual = await screen.findByRole('dialog', { name: 'Registrar pagamento' })
    await usuario.selectOptions(within(manual).getByLabelText('Forma de pagamento'), 'Dinheiro')
    await usuario.click(within(manual).getByRole('button', { name: 'Registrar pagamento' }))
    expect(await screen.findByText('Pagamento registrado.')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: /10:00, Mariana Alves/ }))
    bloco = await within(await screen.findByRole('dialog', { name: 'Detalhes da consulta' })).findByRole('region', { name: 'Pagamento' })
    expect(within(bloco).getByText('Paga')).toBeInTheDocument()
    expect(within(bloco).getByText(/Dinheiro/)).toBeInTheDocument()
    expect(within(bloco).queryByRole('button', { name: /Registrar pagamento/ })).not.toBeInTheDocument()
    expect(chamadas).toEqual([
      { metodo: 'POST', caminho: `/api/payments/${PAGAMENTO.id}/discount`, corpo: { amountCents: 18050, reason: 'Convênio fictício' } },
      { metodo: 'POST', caminho: `/api/payments/${PAGAMENTO.id}/manual`, corpo: { method: 'cash' } },
    ])
  })

  it('devolução online que falhou mostra o erro do gateway; o médico só vê a situação', async () => {
    servidorDaAgenda(RECEPCAO, { ...PAGAMENTO, status: 'refund_pending', method: 'online', refundFailed: true })
    const { usuario } = renderizar('/agenda')
    await usuario.click(await screen.findByRole('button', { name: /10:00, Mariana Alves/ }))
    const bloco = await within(await screen.findByRole('dialog', { name: 'Detalhes da consulta' })).findByRole('region', { name: 'Pagamento' })
    expect(within(bloco).getByText(/devolução pelo Mercado Pago não foi concluída/)).toBeInTheDocument()
    await usuario.click(within(bloco).getByRole('button', { name: /Tentar devolver de novo/ }))
    const devolver = await screen.findByRole('dialog', { name: 'Devolver pagamento' })
    await usuario.click(within(devolver).getByRole('button', { name: 'Devolver pelo Mercado Pago' }))
    expect(await within(devolver).findByText('O Mercado Pago não respondeu. Tente de novo em instantes.')).toBeInTheDocument()
  })

  it('o médico vê o valor e a situação, sem ações', async () => {
    servidorDaAgenda({ ...ANA, roles: ['Doctor'] })
    const { usuario } = renderizar('/agenda')
    await usuario.click(await screen.findByRole('button', { name: /10:00, Mariana Alves/ }))
    const bloco = await within(await screen.findByRole('dialog', { name: 'Detalhes da consulta' })).findByRole('region', { name: 'Pagamento' })
    expect(within(bloco).getByText('A pagar')).toBeInTheDocument()
    expect(within(bloco).queryAllByRole('button')).toHaveLength(0)
  })
})

describe('Valores e regras da clínica', () => {
  function servidorDoAdmin(regras: RegrasPagamento = REGRAS) {
    const { chamadas, registrar } = gravar()
    let atual = regras
    servidor.use(
      http.get('*/api/auth/me', () => HttpResponse.json(ADMIN)),
      http.get('*/api/doctors', () => HttpResponse.json([CARLOS])),
      http.get('*/api/clinic', () => HttpResponse.json(CLINICA)),
      http.get('*/api/admin/terms', () => HttpResponse.json([])),
      http.get('*/api/clinic/payment-settings', () => HttpResponse.json(atual)),
      http.put('*/api/clinic/payment-settings', async ({ request }) => {
        const corpo = await registrar(request)
        if (corpo.accessToken === 'TEST-token-recusado')
          return HttpResponse.json({ error: 'O Mercado Pago recusou o Access Token. Confira e tente de novo.' }, { status: 400 })
        atual = {
          ...atual,
          requireTelehealthPrepayment: corpo.requireTelehealthPrepayment as boolean,
          hasCredentials: corpo.removeCredentials ? false : corpo.accessToken ? true : atual.hasCredentials,
        }
        return HttpResponse.json(atual)
      }),
      http.put('*/api/doctors/:id/prices', async ({ request }) => {
        const corpo = await registrar(request)
        return HttpResponse.json({ telehealthPriceCents: corpo.telehealthCents, inPersonPriceCents: corpo.inPersonCents })
      }),
    )
    return chamadas
  }

  it('o admin define os valores do médico; vazio deixa sem cobrança', async () => {
    const chamadas = servidorDoAdmin()
    const { usuario } = renderizar('/cadastros/medicos')
    await usuario.click(await screen.findByRole('button', { name: /Dr\. Carlos Lima/ }))
    const ficha = await screen.findByRole('dialog', { name: 'Dr. Carlos Lima' })
    expect(within(ficha).getByText('R$ 250,00')).toBeInTheDocument()
    expect(within(ficha).getByText('Sem cobrança')).toBeInTheDocument()
    await usuario.click(within(ficha).getByRole('button', { name: /Valores/ }))
    const precos = await screen.findByRole('dialog', { name: 'Valores das consultas' })
    expect(within(precos).getByLabelText('Teleconsulta (R$)')).toHaveValue('250,00')
    await usuario.type(within(precos).getByLabelText('Presencial (R$)'), '0,50')
    await usuario.click(within(precos).getByRole('button', { name: 'Salvar valores' }))
    expect(within(precos).getByText(/Informe um valor entre R\$ 1,00 e R\$ 100\.000,00/)).toBeInTheDocument()
    await usuario.clear(within(precos).getByLabelText('Presencial (R$)'))
    await usuario.type(within(precos).getByLabelText('Presencial (R$)'), '1.200')
    await usuario.clear(within(precos).getByLabelText('Teleconsulta (R$)'))
    await usuario.click(within(precos).getByRole('button', { name: 'Salvar valores' }))
    expect(await screen.findByText(/Valores de Dr\. Carlos Lima salvos/)).toBeInTheDocument()
    expect(chamadas).toEqual([
      { metodo: 'PUT', caminho: `/api/doctors/${CARLOS.id}/prices`, corpo: { telehealthCents: null, inPersonCents: 120000 } },
    ])
  })

  it('o admin liga a regra da teleconsulta e conecta o Mercado Pago sem ver as credenciais de volta', async () => {
    const chamadas = servidorDoAdmin()
    const { usuario } = renderizar('/cadastros/clinica')
    await usuario.click(await screen.findByRole('checkbox', { name: /Teleconsulta só com pagamento antes/ }))
    expect(await screen.findByText('A sala da teleconsulta só abre depois do pagamento.')).toBeInTheDocument()
    expect(screen.getByText(REGRAS.webhookUrl)).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Conectar Mercado Pago' }))
    const popup = await screen.findByRole('dialog', { name: 'Conectar Mercado Pago' })
    await usuario.click(within(popup).getByRole('button', { name: 'Testar e salvar' }))
    expect(within(popup).getByText('Cole o Access Token de produção da aplicação.')).toBeInTheDocument()
    await usuario.type(within(popup).getByLabelText('Access Token'), 'TEST-token-recusado')
    await usuario.type(within(popup).getByLabelText('Assinatura secreta das notificações'), 'segredo-de-teste')
    await usuario.click(within(popup).getByRole('button', { name: 'Testar e salvar' }))
    expect(await within(popup).findByText(/recusou o Access Token/)).toBeInTheDocument()
    await usuario.clear(within(popup).getByLabelText('Access Token'))
    await usuario.type(within(popup).getByLabelText('Access Token'), 'TEST-token-valido')
    await usuario.click(within(popup).getByRole('button', { name: 'Testar e salvar' }))
    expect(await screen.findByText('Mercado Pago conectado. Os pacientes já podem pagar online.')).toBeInTheDocument()
    expect(screen.getByText('Mercado Pago conectado')).toBeInTheDocument()
    expect(screen.queryByText('TEST-token-valido')).not.toBeInTheDocument()
    expect(chamadas.map((c) => c.corpo)).toEqual([
      { requireTelehealthPrepayment: true },
      { requireTelehealthPrepayment: true, accessToken: 'TEST-token-recusado', webhookSecret: 'segredo-de-teste' },
      { requireTelehealthPrepayment: true, accessToken: 'TEST-token-valido', webhookSecret: 'segredo-de-teste' },
    ])
  })
})

describe('Pagamento pelo paciente', () => {
  function servidorDoPaciente(pagamento: Pagamento = PAGAMENTO) {
    const { chamadas, registrar } = gravar()
    const medico: MedicoAgendavel = {
      id: CARLOS.id,
      fullName: CARLOS.fullName,
      specialty: CARLOS.specialty,
      offersTelehealth: true,
      offersInPerson: true,
      slotMinutes: 30,
      telehealthPriceCents: 25000,
      inPersonPriceCents: null,
    }
    servidor.use(
      http.get('*/api/auth/me', () => HttpResponse.json(PACIENTE)),
      http.get('*/api/consent', () => HttpResponse.json(ATIVO)),
      http.get('*/api/my/appointments', () => HttpResponse.json([MINHA])),
      http.get('*/api/my/clinic', () => HttpResponse.json({ name: 'Clínica Vida Plena', address: null })),
      http.get('*/api/my/doctors', () => HttpResponse.json([medico])),
      http.get('*/api/my/appointments/:id/payment', () => HttpResponse.json(pagamento)),
      http.post('*/api/my/appointments/:id/payment/checkout', async ({ request }) => {
        await registrar(request)
        return HttpResponse.json({ checkoutUrl: 'https://mp.exemplo.test/checkout/pref-1' })
      }),
    )
    return chamadas
  }

  it('vê o valor a pagar na lista e paga pela página do Mercado Pago', async () => {
    const chamadas = servidorDoPaciente()
    const { usuario } = renderizar('/consultas')
    await usuario.click(await screen.findByRole('button', { name: /Dr\. Carlos Lima.*A pagar R\$ 250,00/ }))
    const detalhe = await screen.findByRole('dialog', { name: 'Detalhes da consulta' })
    await usuario.click(await within(detalhe).findByRole('button', { name: /Pagar agora/ }))
    await vi.waitFor(() => expect(sairPara).toHaveBeenCalledWith('https://mp.exemplo.test/checkout/pref-1'))
    expect(chamadas).toEqual([{ metodo: 'POST', caminho: `/api/my/appointments/${MINHA.id}/payment/checkout`, corpo: {} }])
  })

  it('sem pagamento online, orienta a pagar na recepção', async () => {
    servidorDoPaciente({ ...PAGAMENTO, canPayOnline: false })
    const { usuario } = renderizar('/consultas')
    await usuario.click(await screen.findByRole('button', { name: /Dr\. Carlos Lima/ }))
    const detalhe = await screen.findByRole('dialog', { name: 'Detalhes da consulta' })
    expect(await within(detalhe).findByText('Pague na recepção da clínica.')).toBeInTheDocument()
    expect(within(detalhe).queryByRole('button', { name: /Pagar agora/ })).not.toBeInTheDocument()
  })

  it('na volta do Mercado Pago, avisa e abre a consulta', async () => {
    servidorDoPaciente({ ...PAGAMENTO, status: 'paid', method: 'online', canPayOnline: false })
    renderizar(`/consultas?consulta=${MINHA.id}&pagamento=ok`)
    expect(await screen.findByText(/Pagamento recebido\. Obrigado!/)).toBeInTheDocument()
    const detalhe = await screen.findByRole('dialog', { name: 'Detalhes da consulta' })
    expect(await within(detalhe).findByText('Paga')).toBeInTheDocument()
  })

  it('o agendamento mostra o valor do médico para o tipo escolhido', async () => {
    servidorDoPaciente()
    servidor.use(http.get('*/api/my/doctors/:id/slots', () => HttpResponse.json([])))
    const { usuario } = renderizar('/consultas')
    await usuario.click(await screen.findByRole('button', { name: /Agendar consulta/ }))
    const popup = await screen.findByRole('dialog', { name: /Agendar consulta/ })
    expect(await within(popup).findByText('R$ 250,00')).toBeInTheDocument()
    await usuario.click(within(popup).getByRole('tab', { name: 'Presencial' }))
    expect(within(popup).queryByText('R$ 250,00')).not.toBeInTheDocument()
  })
})
