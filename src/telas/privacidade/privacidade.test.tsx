import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Me } from '../../api/auth'
import type { Consentimento, Pedido, PedidoAdmin } from '../../api/privacidade'
import { renderizar } from '../../test/renderizar'
import { ANA, HttpResponse, TERMOS, http, servidor } from '../../test/servidor'

// Dados fictícios.
const PACIENTE: Me = {
  id: '6f1c2d3e-0000-4000-8000-0000000000bb',
  email: 'mariana.alves@exemplo.com.br',
  fullName: 'Mariana Alves',
  clinicId: '11111111-1111-1111-1111-111111111111',
  roles: ['Patient'],
  twoFactorEnabled: false,
}

const ATIVO: Consentimento = {
  status: 'active',
  acceptedVersion: '1.0',
  acceptedAt: '2026-12-01T13:00:00Z',
  revokedAt: null,
  currentTerms: TERMOS,
  history: [{ version: '1.0', grantedAt: '2026-12-01T13:00:00Z', revokedAt: null }],
}

const DIA = 86_400_000
const iso = (dias: number) => new Date(Date.now() + dias * DIA).toISOString()

function pedido(p: Partial<Pedido>): Pedido {
  return {
    id: 'a0000000-0000-4000-8000-000000000001',
    type: 'copy',
    status: 'open',
    requestedAt: iso(-1),
    dueAt: iso(14),
    resolvedAt: null,
    refusalReason: null,
    exportAvailableUntil: null,
    exportAvailable: false,
    ...p,
  }
}

function pedidoAdmin(p: Partial<PedidoAdmin>): PedidoAdmin {
  return {
    id: 'b0000000-0000-4000-8000-000000000001',
    type: 'copy',
    status: 'open',
    requestedAt: iso(-2),
    dueAt: iso(13),
    overdue: false,
    resolvedAt: null,
    patientUserId: PACIENTE.id,
    patientName: 'Mariana Alves',
    patientEmail: PACIENTE.email,
    ...p,
  }
}

const logado = (me: Me) => http.get('*/api/auth/me', () => HttpResponse.json(me))

describe('Privacidade e termos (paciente)', () => {
  beforeEach(() => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:teste')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('mostra o consentimento e a navegação do paciente, e registra o pedido de cópia', async () => {
    let pedidos: Pedido[] = []
    let corpo: unknown = null
    servidor.use(
      logado(PACIENTE),
      http.get('*/api/consent', () => HttpResponse.json(ATIVO)),
      http.get('*/api/privacy/requests', () => HttpResponse.json(pedidos)),
      http.post('*/api/privacy/requests', async ({ request }) => {
        corpo = await request.json()
        pedidos = [pedido({})]
        return HttpResponse.json(pedidos[0], { status: 201 })
      }),
    )
    const { usuario } = renderizar('/privacidade')

    expect(await screen.findByText(/Você aceitou a versão/)).toHaveTextContent('1.0')
    expect(screen.getByText('Aceito')).toBeInTheDocument()
    expect(screen.getByText('Aceite da versão 1.0')).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Principal' })
    expect(within(nav).getByRole('link', { name: /Privacidade e termos/ })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: /Agenda/ })).not.toBeInTheDocument()
    expect(await screen.findByText('Nenhum pedido')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: /Pedir cópia dos meus dados/ }))
    const popup = await screen.findByRole('dialog', { name: 'Pedir cópia dos meus dados' })
    await usuario.click(within(popup).getByRole('button', { name: 'Enviar pedido' }))

    expect(await screen.findByText(/Pedido de cópia registrado/)).toBeInTheDocument()
    expect(corpo).toEqual({ type: 'copy' })
    expect(await screen.findByRole('button', { name: /Pedido de cópia em análise/ })).toBeDisabled()
    expect(screen.getByText('Em análise')).toBeInTheDocument()
  })

  it('revogar pede a confirmação', async () => {
    let revogou = false
    servidor.use(
      logado(PACIENTE),
      http.get('*/api/consent', () =>
        HttpResponse.json(
          revogou
            ? { ...ATIVO, status: 'revoked', revokedAt: '2026-12-10T10:00:00Z', history: [{ ...ATIVO.history[0], revokedAt: '2026-12-10T10:00:00Z' }] }
            : ATIVO,
        ),
      ),
      http.get('*/api/privacy/requests', () => HttpResponse.json([])),
      http.post('*/api/consent/revoke', () => {
        revogou = true
        return HttpResponse.json({})
      }),
    )
    const { usuario } = renderizar('/privacidade')
    await usuario.click(await screen.findByRole('button', { name: 'Revogar consentimento' }))
    const popup = await screen.findByRole('dialog', { name: 'Revogar consentimento' })
    const revogar = within(popup).getByRole('button', { name: 'Revogar' })
    expect(revogar).toBeDisabled()
    await usuario.click(within(popup).getByLabelText('Entendi o que muda ao revogar.'))
    await usuario.click(revogar)

    expect(await screen.findByText('Consentimento revogado.')).toBeInTheDocument()
    expect(await screen.findByText('Revogado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Aceitar a versão 1.0/ })).toBeInTheDocument()
    expect(screen.getByText('Consentimento revogado')).toBeInTheDocument()
  })

  it('mostra o motivo da recusa, baixa a cópia liberada e avisa a cópia vencida', async () => {
    let baixou = false
    servidor.use(
      logado(PACIENTE),
      http.get('*/api/consent', () => HttpResponse.json(ATIVO)),
      http.get('*/api/privacy/requests', () =>
        HttpResponse.json([
          pedido({ id: 'c1', status: 'completed', resolvedAt: iso(0), exportAvailableUntil: iso(7), exportAvailable: true }),
          pedido({ id: 'c2', status: 'completed', resolvedAt: iso(-10), exportAvailableUntil: iso(-3), exportAvailable: false }),
          pedido({ id: 'd1', type: 'deletion', status: 'refused', resolvedAt: iso(0), refusalReason: 'Refaça o pedido depois do retorno marcado.' }),
        ]),
      ),
      http.get('*/api/privacy/requests/c1/export', () => {
        baixou = true
        return new HttpResponse('{"conta":{}}', {
          headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename=meus-dados-telemed-2026-12-15.json' },
        })
      }),
    )
    const { usuario } = renderizar('/privacidade')

    expect(await screen.findByText('Refaça o pedido depois do retorno marcado.')).toBeInTheDocument()
    expect(screen.getByText(/O prazo de 7 dias para baixar terminou/)).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: /Baixar cópia/ }))
    await waitFor(() => expect(baixou).toBe(true))
    expect(URL.createObjectURL).toHaveBeenCalled()
  })

  it('cópia que venceu entre a lista e o clique mostra o erro da API', async () => {
    servidor.use(
      logado(PACIENTE),
      http.get('*/api/consent', () => HttpResponse.json(ATIVO)),
      http.get('*/api/privacy/requests', () =>
        HttpResponse.json([pedido({ id: 'c1', status: 'completed', exportAvailableUntil: iso(1), exportAvailable: true })]),
      ),
      http.get('*/api/privacy/requests/c1/export', () =>
        HttpResponse.json({ error: 'O prazo para baixar esta cópia acabou. Faça um novo pedido.' }, { status: 410 }),
      ),
    )
    const { usuario } = renderizar('/privacidade')
    await usuario.click(await screen.findByRole('button', { name: /Baixar cópia/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('O prazo para baixar esta cópia acabou.')
  })

  it('a equipe não abre a tela do paciente', async () => {
    servidor.use(logado(ANA))
    renderizar('/privacidade')
    expect(await screen.findByRole('heading', { name: /Bom dia|Boa tarde|Boa noite/ })).toBeInTheDocument()
  })
})

describe('Pedidos do titular (admin)', () => {
  it('lista os abertos com o prazo e libera a cópia', async () => {
    let lista = [
      pedidoAdmin({}),
      pedidoAdmin({ id: 'b2', type: 'deletion', patientName: 'Carlos Lima', dueAt: iso(-2), overdue: true }),
      pedidoAdmin({ id: 'b3', status: 'refused', resolvedAt: iso(-1), patientName: 'Paulo Reis' }),
    ]
    let atendido = ''
    servidor.use(
      logado(ANA),
      http.get('*/api/admin/privacy-requests', () => HttpResponse.json(lista)),
      http.post('*/api/admin/privacy-requests/:id/complete', ({ params }) => {
        atendido = String(params.id)
        lista = lista.map((p) => (p.id === atendido ? { ...p, status: 'completed', resolvedAt: iso(0) } : p))
        return HttpResponse.json({ status: 'completed' })
      }),
    )
    const { usuario } = renderizar('/pedidos-do-titular')

    expect(await screen.findByText('Há 1 pedido com o prazo vencido.', { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Abertos\s*2/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText(/Atrasado há 2 dias/)).toBeInTheDocument()
    expect(screen.queryByText('Paulo Reis')).not.toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Principal' })).getByRole('link', { name: /Pedidos do titular/ })).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Responder ao pedido de Mariana Alves' }))
    const popup = await screen.findByRole('dialog', { name: 'Cópia dos dados' })
    await usuario.click(within(popup).getByRole('button', { name: /Liberar a cópia/ }))

    expect(await screen.findByText(/Cópia liberada por 7 dias/)).toBeInTheDocument()
    expect(atendido).toBe(pedidoAdmin({}).id)
    await waitFor(() => expect(screen.getByRole('tab', { name: /Abertos\s*1/ })).toBeInTheDocument())

    await usuario.click(screen.getByRole('tab', { name: /Recusados/ }))
    expect(screen.getByText('Paulo Reis')).toBeInTheDocument()
  })

  it('exclusão pede a confirmação e a recusa exige o motivo', async () => {
    let recusa: unknown = null
    let excluiu = false
    servidor.use(
      logado(ANA),
      http.get('*/api/admin/privacy-requests', () => HttpResponse.json([pedidoAdmin({ id: 'b2', type: 'deletion' })])),
      http.post('*/api/admin/privacy-requests/b2/complete', () => {
        excluiu = true
        return HttpResponse.json({ status: 'completed' })
      }),
      http.post('*/api/admin/privacy-requests/b2/refuse', async ({ request }) => {
        recusa = await request.json()
        return HttpResponse.json({ status: 'refused' })
      }),
    )
    const { usuario } = renderizar('/pedidos-do-titular')
    await usuario.click(await screen.findByRole('button', { name: /Responder/ }))
    const popup = await screen.findByRole('dialog', { name: 'Exclusão da conta' })

    await usuario.click(within(popup).getByRole('button', { name: /Excluir a conta/ }))
    expect(within(popup).getByText('Marque a confirmação para excluir.')).toBeInTheDocument()
    expect(excluiu).toBe(false)

    await usuario.click(within(popup).getByRole('button', { name: 'Recusar…' }))
    const recusar = await screen.findByRole('dialog', { name: 'Recusar pedido' })
    await usuario.type(within(recusar).getByLabelText('Motivo da recusa'), 'curto')
    await usuario.click(within(recusar).getByRole('button', { name: 'Recusar pedido' }))
    expect(within(recusar).getByText(/Explique o motivo em 10 a 500 caracteres/)).toBeInTheDocument()
    expect(recusa).toBeNull()

    await usuario.type(within(recusar).getByLabelText('Motivo da recusa'), ': há consulta de retorno marcada.')
    await usuario.click(within(recusar).getByRole('button', { name: 'Recusar pedido' }))
    expect(await screen.findByText(/Pedido recusado/)).toBeInTheDocument()
    expect(recusa).toEqual({ reason: 'curto: há consulta de retorno marcada.' })
  })

  it('mostra no popup o erro da API, como a cópia ainda aberta', async () => {
    servidor.use(
      logado(ANA),
      http.get('*/api/admin/privacy-requests', () => HttpResponse.json([pedidoAdmin({ id: 'b2', type: 'deletion' })])),
      http.post('*/api/admin/privacy-requests/b2/complete', () =>
        HttpResponse.json({ error: 'Atenda antes o pedido de cópia: depois da exclusão a pessoa não consegue mais baixar o arquivo.' }, { status: 409 }),
      ),
    )
    const { usuario } = renderizar('/pedidos-do-titular')
    await usuario.click(await screen.findByRole('button', { name: /Responder/ }))
    const popup = await screen.findByRole('dialog', { name: 'Exclusão da conta' })
    await usuario.click(within(popup).getByRole('checkbox'))
    await usuario.click(within(popup).getByRole('button', { name: /Excluir a conta/ }))
    expect(await within(popup).findByRole('alert')).toHaveTextContent('Atenda antes o pedido de cópia')
  })

  it('o paciente não abre a tela do admin', async () => {
    servidor.use(
      logado(PACIENTE),
      http.get('*/api/admin/privacy-requests', () => HttpResponse.json([], { status: 403 })),
    )
    renderizar('/pedidos-do-titular')
    expect(await screen.findByRole('heading', { name: /Bom dia|Boa tarde|Boa noite/ })).toBeInTheDocument()
    expect(screen.queryByText('Pedidos do titular')).not.toBeInTheDocument()
  })
})
