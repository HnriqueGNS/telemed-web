import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Me } from '../../api/auth'
import type { Documento, MeuDocumento, Verificacao } from '../../api/documentos'
import type { Prontuario } from '../../api/prontuario'
import { renderizar } from '../../test/renderizar'
import { ANA, HttpResponse, http, servidor } from '../../test/servidor'

vi.mock('../../lib/navegacao', () => ({ sairPara: vi.fn() }))
const { sairPara } = await import('../../lib/navegacao')

// Dados fictícios. "Agora": quarta, 16/12/2026, 10:00 em Brasília.
const MEDICO: Me = { ...ANA, id: 'u0000000-0000-4000-8000-000000000001', fullName: 'Dr. Carlos Lima', roles: ['Doctor'], twoFactorEnabled: true }
const PACIENTE_ME: Me = { ...ANA, fullName: 'Mariana Alves', roles: ['Patient'], twoFactorEnabled: false }
const PACIENTE = 'p0000000-0000-4000-8000-000000000001'
const CONSULTA = 'a0000000-0000-4000-8000-000000000030'
const PRONTUARIO: Prontuario = { patientId: PACIENTE, patientName: 'Mariana Alves', birthDate: '1990-05-20', summary: null, notes: [] }
const AUTORIZAR = 'https://psc.exemplo.test/v0/oauth/authorize?state=x'

const ASSINADA: Documento = {
  id: 'd0000000-0000-4000-8000-000000000001',
  appointmentId: CONSULTA,
  appointmentStartsAt: '2026-12-16T13:00:00Z',
  type: 'prescription',
  status: 'signed',
  doctorName: MEDICO.fullName,
  mine: true,
  createdAt: '2026-12-16T13:05:00Z',
  signedAt: '2026-12-16T13:06:00Z',
  cancelledAt: null,
  cancelReason: null,
  verificationCode: 'ABCD-EFGH-JKLM-NPQR',
  pdfSha256: 'a'.repeat(64),
  testSignature: true,
  content: {
    type: 'prescription',
    prescription: { items: [{ medication: 'Remédio fictício 500 mg', dosage: '1 comprimido a cada 8 horas', quantity: '1 caixa' }], notes: null },
    certificate: null,
    examRequest: null,
  },
}
const PENDENTE: Documento = {
  ...ASSINADA,
  id: 'd0000000-0000-4000-8000-000000000002',
  type: 'exam_request',
  status: 'pending',
  signedAt: null,
  verificationCode: null,
  pdfSha256: null,
  testSignature: false,
  content: { type: 'exam_request', prescription: null, certificate: null, examRequest: { exams: ['Hemograma'], clinicalIndication: null } },
}

function servidorDoMedico(documentos: Documento[] = [ASSINADA, PENDENTE]) {
  const chamadas: { metodo: string; caminho: string; corpo: unknown }[] = []
  const registrar = async (request: Request) => {
    const corpo = await request.json().catch(() => null)
    chamadas.push({ metodo: request.method, caminho: new URL(request.url).pathname, corpo })
    return corpo
  }
  servidor.use(
    http.get('*/api/auth/me', () => HttpResponse.json(MEDICO)),
    http.get('*/api/patients/:id/record', () => HttpResponse.json(PRONTUARIO)),
    http.get('*/api/appointments/:id/note', () => new HttpResponse(null, { status: 204 })),
    http.get('*/api/appointments/:id/documents', () => HttpResponse.json(documentos)),
    http.get('*/api/patients/:id/documents', () => HttpResponse.json(documentos.filter((d) => d.status !== 'pending'))),
    http.post('*/api/appointments/:id/documents', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json({ documentId: 'novo', authorizeUrl: AUTORIZAR }, { status: 201 })
    }),
    http.post('*/api/documents/:id/sign', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json({ documentId: PENDENTE.id, authorizeUrl: AUTORIZAR })
    }),
    http.delete('*/api/documents/:id', async ({ request }) => {
      await registrar(request)
      return new HttpResponse(null, { status: 204 })
    }),
    http.post('*/api/documents/:id/cancel', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json({ ...ASSINADA, status: 'cancelled' })
    }),
  )
  return chamadas
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T13:00:00Z') })
  vi.mocked(sairPara).mockClear()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('Documentos no prontuário', () => {
  it('emite a receita e leva o médico à página do certificado em nuvem', async () => {
    const chamadas = servidorDoMedico([])
    const { usuario } = renderizar(`/prontuario/${PACIENTE}?consulta=${CONSULTA}`)
    await usuario.click(await screen.findByRole('button', { name: /^Receita$/ }))
    const popup = await screen.findByRole('dialog', { name: 'Nova receita' })
    await usuario.type(within(popup).getByLabelText('Medicamento e concentração'), 'Remédio fictício 500 mg')
    await usuario.type(within(popup).getByLabelText('Quantidade'), '1 caixa')
    await usuario.type(within(popup).getByLabelText('Posologia'), '1 comprimido a cada 8 horas')
    await usuario.click(within(popup).getByRole('button', { name: /Adicionar medicamento/ }))
    await usuario.click(within(popup).getByRole('button', { name: 'Remover medicamento 2' }))
    await usuario.click(within(popup).getByRole('button', { name: /Assinar e emitir/ }))
    await vi.waitFor(() => expect(sairPara).toHaveBeenCalledWith(AUTORIZAR))
    expect(chamadas).toEqual([
      {
        metodo: 'POST',
        caminho: `/api/appointments/${CONSULTA}/documents`,
        corpo: {
          type: 'prescription',
          prescription: {
            items: [{ medication: 'Remédio fictício 500 mg', dosage: '1 comprimido a cada 8 horas', quantity: '1 caixa' }],
            notes: null,
          },
          certificate: null,
          examRequest: null,
        },
      },
    ])
  })

  it('o atestado só inclui o CID com a autorização do paciente marcada', async () => {
    const chamadas = servidorDoMedico([])
    const { usuario } = renderizar(`/prontuario/${PACIENTE}?consulta=${CONSULTA}`)
    await usuario.click(await screen.findByRole('button', { name: /^Atestado$/ }))
    const popup = await screen.findByRole('dialog', { name: 'Novo atestado' })
    const autorizou = within(popup).getByRole('checkbox', { name: /autorizou incluir o CID-10/ })
    expect(autorizou).toBeDisabled()
    await usuario.clear(within(popup).getByLabelText('Dias de afastamento'))
    await usuario.type(within(popup).getByLabelText('Dias de afastamento'), '3')
    await usuario.type(within(popup).getByLabelText('CID-10 (opcional)'), 'J06.9')
    await usuario.click(autorizou)
    await usuario.click(within(popup).getByRole('button', { name: /Assinar e emitir/ }))
    await vi.waitFor(() => expect(sairPara).toHaveBeenCalled())
    expect(chamadas[0].corpo).toMatchObject({
      type: 'certificate',
      certificate: { kind: 'absence', days: 3, startDate: '2026-12-16', cid10: 'J06.9', cidAuthorized: true, notes: null },
    })
  })

  it('mostra o erro da API e não sai da tela', async () => {
    servidorDoMedico([])
    servidor.use(
      http.post('*/api/appointments/:id/documents', () =>
        HttpResponse.json({ error: 'A assinatura digital não está configurada nesta instalação.' }, { status: 503 }),
      ),
    )
    const { usuario } = renderizar(`/prontuario/${PACIENTE}?consulta=${CONSULTA}`)
    await usuario.click(await screen.findByRole('button', { name: /Pedido de exames/ }))
    const popup = await screen.findByRole('dialog', { name: 'Novo pedido de exames' })
    await usuario.type(within(popup).getByLabelText('Exame 1'), 'Hemograma')
    await usuario.click(within(popup).getByRole('button', { name: /Assinar e emitir/ }))
    expect(await within(popup).findByText('A assinatura digital não está configurada nesta instalação.')).toBeInTheDocument()
    expect(sairPara).not.toHaveBeenCalled()
  })

  it('lista os documentos: assina e descarta o pendente, baixa e cancela o assinado', async () => {
    const chamadas = servidorDoMedico()
    const { usuario } = renderizar(`/prontuario/${PACIENTE}?consulta=${CONSULTA}`)
    const lista = await screen.findByRole('list', { name: 'Documentos da consulta' })
    expect(within(lista).getByText('Aguardando assinatura')).toBeInTheDocument()
    expect(within(lista).getByText(/código ABCD-EFGH-JKLM-NPQR/)).toBeInTheDocument()
    expect(within(lista).getByText('Assinatura de teste, sem valor legal.')).toBeInTheDocument()
    expect(within(lista).getByRole('link', { name: /Baixar PDF/ })).toHaveAttribute('href', `/api/documents/${ASSINADA.id}/pdf`)

    await usuario.click(within(lista).getByRole('button', { name: /Assinar/ }))
    await vi.waitFor(() => expect(sairPara).toHaveBeenCalledWith(AUTORIZAR))

    await usuario.click(within(lista).getByRole('button', { name: 'Descartar' }))
    const descartar = await screen.findByRole('dialog', { name: 'Descartar pedido de exames?' })
    await usuario.click(within(descartar).getByRole('button', { name: 'Descartar' }))

    await usuario.click(within(lista).getByRole('button', { name: 'Cancelar…' }))
    const cancelar = await screen.findByRole('dialog', { name: 'Cancelar receita?' })
    expect(within(cancelar).getByRole('button', { name: 'Cancelar documento' })).toBeDisabled()
    await usuario.type(within(cancelar).getByLabelText('Motivo'), 'Dose errada')
    await usuario.click(within(cancelar).getByRole('button', { name: 'Cancelar documento' }))
    await vi.waitFor(() => expect(chamadas).toHaveLength(3))
    expect(chamadas.map((c) => `${c.metodo} ${c.caminho}`)).toEqual([
      `POST /api/documents/${PENDENTE.id}/sign`,
      `DELETE /api/documents/${PENDENTE.id}`,
      `POST /api/documents/${ASSINADA.id}/cancel`,
    ])
    expect(chamadas[2].corpo).toEqual({ reason: 'Dose errada' })
  })

  it('avisa o resultado da volta da assinatura', async () => {
    servidorDoMedico()
    renderizar(`/prontuario/${PACIENTE}?consulta=${CONSULTA}&documento=${ASSINADA.id}&assinatura=ok`)
    expect(await screen.findByText(/Documento assinado. O paciente já pode baixá-lo/)).toBeInTheDocument()
    expect(within(await screen.findByRole('list', { name: 'Documentos emitidos' })).getByText('Receita')).toBeInTheDocument()
  })

  it('avisa quando a assinatura falhou', async () => {
    servidorDoMedico()
    renderizar(`/prontuario/${PACIENTE}?consulta=${CONSULTA}&assinatura=falhou`)
    expect(await screen.findByText(/A assinatura não foi concluída/)).toBeInTheDocument()
  })
})

describe('Meus documentos (paciente)', () => {
  it('lista os documentos com download e o cancelado em destaque', async () => {
    const docs: MeuDocumento[] = [
      {
        id: 'm1',
        type: 'prescription',
        status: 'signed',
        doctorName: 'Dr. Carlos Lima',
        appointmentStartsAt: '2026-12-16T13:00:00Z',
        signedAt: '2026-12-16T13:06:00Z',
        cancelledAt: null,
      },
      {
        id: 'm2',
        type: 'certificate',
        status: 'cancelled',
        doctorName: 'Dr. Carlos Lima',
        appointmentStartsAt: '2026-12-10T13:00:00Z',
        signedAt: '2026-12-10T13:06:00Z',
        cancelledAt: '2026-12-11T13:00:00Z',
      },
    ]
    servidor.use(
      http.get('*/api/auth/me', () => HttpResponse.json(PACIENTE_ME)),
      http.get('*/api/my/documents', () => HttpResponse.json(docs)),
    )
    renderizar('/documentos')
    const lista = await screen.findByRole('list', { name: 'Meus documentos' })
    const links = within(lista).getAllByRole('link', { name: /Baixar PDF/ })
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/api/my/documents/m1/pdf', '/api/my/documents/m2/pdf'])
    expect(within(lista).getByText('Cancelado')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Meus documentos/ })).toBeInTheDocument()
  })
})

describe('Conferir documento (público)', () => {
  const VERIFICACAO: Verificacao = {
    type: 'prescription',
    status: 'signed',
    signedAt: '2026-12-16T13:06:00Z',
    cancelledAt: null,
    doctorName: 'Dr. Carlos Lima',
    crm: '123456',
    crmState: 'SP',
    clinicName: 'Clínica Fictícia',
    pdfSha256: 'b'.repeat(64),
    testSignature: false,
  }

  it('confere pelo código do QR sem login', async () => {
    let pedido = ''
    servidor.use(
      http.get('*/api/public/documents/:codigo', ({ params }) => {
        pedido = String(params.codigo)
        return HttpResponse.json(VERIFICACAO)
      }),
    )
    renderizar('/validar/ABCD-EFGH-JKLM-NPQR')
    expect(await screen.findByRole('heading', { name: 'Receita válida' })).toBeInTheDocument()
    expect(screen.getByText('Dr. Carlos Lima · CRM 123456/SP')).toBeInTheDocument()
    expect(screen.getByText('b'.repeat(64))).toBeInTheDocument()
    expect(pedido).toBe('ABCD-EFGH-JKLM-NPQR')
  })

  it('formata o código digitado e avisa quando não existe', async () => {
    servidor.use(http.get('*/api/public/documents/:codigo', () => HttpResponse.json({ error: 'x' }, { status: 404 })))
    const { usuario } = renderizar('/validar')
    const campo = await screen.findByLabelText('Código de verificação')
    await usuario.type(campo, 'abcdefghjkmnpqrs')
    expect(campo).toHaveValue('ABCD-EFGH-JKMN-PQRS')
    await usuario.click(screen.getByRole('button', { name: 'Conferir' }))
    expect(await screen.findByText(/Nenhum documento assinado com este código/)).toBeInTheDocument()
  })

  it('mostra o documento cancelado', async () => {
    servidor.use(
      http.get('*/api/public/documents/:codigo', () =>
        HttpResponse.json({ ...VERIFICACAO, type: 'certificate', status: 'cancelled', cancelledAt: '2026-12-17T13:00:00Z' }),
      ),
    )
    renderizar('/validar/ABCD-EFGH-JKLM-NPQR')
    expect(await screen.findByRole('heading', { name: 'Atestado cancelado pelo médico' })).toBeInTheDocument()
    expect(screen.getByText(/Este documento não vale mais/)).toBeInTheDocument()
  })
})
