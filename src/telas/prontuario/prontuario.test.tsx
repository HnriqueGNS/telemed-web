import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Me } from '../../api/auth'
import type { Evolucao, Prontuario } from '../../api/prontuario'
import { renderizar } from '../../test/renderizar'
import { ANA, HttpResponse, http, servidor } from '../../test/servidor'

// Dados e textos fictícios. "Agora": quarta, 16/12/2026, 10:00 em Brasília.
const MEDICO: Me = { ...ANA, id: 'u0000000-0000-4000-8000-000000000001', fullName: 'Dr. Carlos Lima', roles: ['Doctor'], twoFactorEnabled: true }
const PACIENTE = 'p0000000-0000-4000-8000-000000000001'
const CONSULTA = 'a0000000-0000-4000-8000-000000000030'

const FINALIZADA: Evolucao = {
  id: 'n0000000-0000-4000-8000-000000000001',
  appointmentId: 'a0000000-0000-4000-8000-000000000031',
  appointmentStartsAt: '2026-12-02T13:00:00Z',
  appointmentType: 'in_person',
  doctorName: 'Dra. Paula Reis',
  mine: false,
  status: 'final',
  subjective: 'Queixa fictícia anterior',
  objective: null,
  assessment: 'Avaliação fictícia',
  plan: 'Plano fictício',
  cid10: 'Z00.0',
  createdAt: '2026-12-02T13:10:00Z',
  updatedAt: '2026-12-02T13:30:00Z',
  finalizedAt: '2026-12-02T13:30:00Z',
  addenda: [
    {
      id: 'x1',
      noteId: 'n0000000-0000-4000-8000-000000000001',
      doctorName: 'Dra. Paula Reis',
      text: 'Adendo fictício',
      createdAt: '2026-12-03T12:00:00Z',
    },
  ],
}
const PRONTUARIO: Prontuario = {
  patientId: PACIENTE,
  patientName: 'Mariana Alves',
  birthDate: '1990-05-20',
  summary: {
    allergies: 'Dipirona (fictício)',
    medications: null,
    problems: null,
    history: null,
    doctorName: 'Dra. Paula Reis',
    updatedAt: '2026-12-02T13:30:00Z',
  },
  notes: [FINALIZADA],
}

function servidorDoMedico(prontuario: Prontuario | 404 = PRONTUARIO) {
  const chamadas: { metodo: string; caminho: string; corpo: unknown }[] = []
  const registrar = async (request: Request) => {
    const corpo = await request.json().catch(() => null)
    chamadas.push({ metodo: request.method, caminho: new URL(request.url).pathname, corpo })
    return corpo as Record<string, string | null>
  }
  let rascunho: Evolucao | null = null
  servidor.use(
    http.get('*/api/auth/me', () => HttpResponse.json(MEDICO)),
    http.get('*/api/patients/:id/record', () => (prontuario === 404 ? new HttpResponse(null, { status: 404 }) : HttpResponse.json(prontuario))),
    http.get('*/api/patients/:id/documents', () => HttpResponse.json([])),
    http.get('*/api/appointments/:id/documents', () => HttpResponse.json([])),
    http.get('*/api/appointments/:id/note', () => (rascunho ? HttpResponse.json(rascunho) : new HttpResponse(null, { status: 204 }))),
    http.put('*/api/appointments/:id/note', async ({ request }) => {
      const corpo = await registrar(request)
      rascunho = {
        ...FINALIZADA,
        id: 'n-novo',
        appointmentId: CONSULTA,
        mine: true,
        status: 'draft',
        finalizedAt: null,
        addenda: [],
        subjective: corpo.subjective,
        objective: corpo.objective,
        assessment: corpo.assessment,
        plan: corpo.plan,
        cid10: corpo.cid10,
        updatedAt: '2026-12-16T13:05:00Z',
      }
      return HttpResponse.json(rascunho)
    }),
    http.post('*/api/appointments/:id/note/finalize', async ({ request }) => {
      await registrar(request)
      rascunho = { ...rascunho!, status: 'final', finalizedAt: '2026-12-16T13:06:00Z' }
      return HttpResponse.json(rascunho)
    }),
    http.post('*/api/clinical-notes/:id/addenda', async ({ request }) => {
      const corpo = await registrar(request)
      return HttpResponse.json(
        { id: 'x2', noteId: FINALIZADA.id, doctorName: MEDICO.fullName, text: corpo.text, createdAt: '2026-12-16T13:00:00Z' },
        { status: 201 },
      )
    }),
    http.put('*/api/patients/:id/record/summary', async ({ request }) => {
      const corpo = await registrar(request)
      return HttpResponse.json({ ...corpo, doctorName: MEDICO.fullName, updatedAt: '2026-12-16T13:00:00Z' })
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

describe('Prontuário', () => {
  it('mostra o paciente, as alergias em destaque e a linha do tempo com adendos', async () => {
    servidorDoMedico()
    renderizar(`/prontuario/${PACIENTE}`)
    expect(await screen.findByRole('heading', { name: 'Mariana Alves' })).toBeInTheDocument()
    expect(screen.getByText('36 anos · nascimento em 20/05/1990')).toBeInTheDocument()
    expect(screen.getByText(/Alergias: Dipirona \(fictício\)/)).toBeInTheDocument()
    const evolucoes = screen.getByRole('list', { name: /Evoluções/ })
    expect(within(evolucoes).getByText('Plano fictício')).toBeInTheDocument()
    expect(within(evolucoes).getByText('CID-10 Z00.0')).toBeInTheDocument()
    expect(within(evolucoes).getByText('Adendo fictício')).toBeInTheDocument()
    expect(within(evolucoes).getByText('Finalizada')).toBeInTheDocument()
  })

  it('escreve a evolução da consulta, salva o rascunho e finaliza com confirmação', async () => {
    const chamadas = servidorDoMedico()
    const { usuario } = renderizar(`/prontuario/${PACIENTE}?consulta=${CONSULTA}`)
    await usuario.type(await screen.findByLabelText('Subjetivo'), 'Queixa fictícia de hoje')
    await usuario.type(screen.getByLabelText('Plano'), 'Retorno fictício')
    await usuario.type(screen.getByLabelText('CID-10 (opcional)'), 'j06.9')
    expect(screen.getByText('Alterações não salvas')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: /Salvar rascunho/ }))
    expect(await screen.findByText('Rascunho salvo às 10:05')).toBeInTheDocument()
    expect(chamadas[0]).toEqual({
      metodo: 'PUT',
      caminho: `/api/appointments/${CONSULTA}/note`,
      corpo: { subjective: 'Queixa fictícia de hoje', objective: null, assessment: null, plan: 'Retorno fictício', cid10: 'J06.9' },
    })

    await usuario.click(screen.getByRole('button', { name: /Finalizar…/ }))
    const popup = await screen.findByRole('dialog', { name: 'Finalizar a evolução?' })
    await usuario.click(within(popup).getByRole('button', { name: 'Finalizar' }))
    expect(await screen.findByText(/Para corrigir, inclua um adendo/)).toBeInTheDocument()
    // Já estava salvo: finaliza sem regravar.
    expect(chamadas.map((c) => c.metodo + ' ' + c.caminho)).toEqual([
      `PUT /api/appointments/${CONSULTA}/note`,
      `POST /api/appointments/${CONSULTA}/note/finalize`,
    ])
  })

  it('inclui adendo e atualiza o resumo clínico pelos popups', async () => {
    const chamadas = servidorDoMedico()
    const { usuario } = renderizar(`/prontuario/${PACIENTE}`)
    await usuario.click(await screen.findByRole('button', { name: /Adicionar adendo/ }))
    const adendo = await screen.findByRole('dialog', { name: 'Adicionar adendo' })
    expect(within(adendo).getByRole('button', { name: 'Incluir adendo' })).toBeDisabled()
    await usuario.type(within(adendo).getByLabelText('Adendo'), 'Correção fictícia')
    await usuario.click(within(adendo).getByRole('button', { name: 'Incluir adendo' }))
    expect(await screen.findByText('Adendo incluído.')).toBeInTheDocument()
    expect(chamadas.at(-1)).toEqual({ metodo: 'POST', caminho: `/api/clinical-notes/${FINALIZADA.id}/addenda`, corpo: { text: 'Correção fictícia' } })

    await usuario.click(screen.getByRole('button', { name: /Atualizar/ }))
    const resumo = await screen.findByRole('dialog', { name: 'Atualizar resumo clínico' })
    await usuario.type(within(resumo).getByLabelText('Medicamentos em uso'), 'Remédio fictício')
    await usuario.click(within(resumo).getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Resumo clínico atualizado.')).toBeInTheDocument()
    expect(chamadas.at(-1)).toEqual({
      metodo: 'PUT',
      caminho: `/api/patients/${PACIENTE}/record/summary`,
      corpo: { allergies: 'Dipirona (fictício)', medications: 'Remédio fictício', problems: '', history: '' },
    })
  })

  it('sem vínculo com o paciente, explica em vez de mostrar dados', async () => {
    servidorDoMedico(404)
    renderizar(`/prontuario/${PACIENTE}`)
    expect(await screen.findByText('Prontuário indisponível')).toBeInTheDocument()
  })

  it('recepção não abre o prontuário', async () => {
    servidor.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ ...ANA, roles: ['Reception'], twoFactorEnabled: false })),
      http.get('*/api/appointments', () => HttpResponse.json([])),
      http.get('*/api/appointments/summary', () => HttpResponse.json({ awaitingTomorrow: 0, missingOutcome: 0, revokedWithUpcoming: [] })),
      http.get('*/api/patients', () => HttpResponse.json({ items: [], total: 0, consentPending: 0, currentTermsVersion: '1.0' })),
    )
    renderizar(`/prontuario/${PACIENTE}`)
    // A saudação usa o fuso da máquina (no CI é UTC): confere só o nome.
    expect(await screen.findByRole('heading', { level: 1, name: /Dra\. Ana/ })).toBeInTheDocument()
  })
})
