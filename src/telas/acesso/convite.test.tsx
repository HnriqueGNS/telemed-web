import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderizar } from '../../test/renderizar'
import { HttpResponse, TERMOS, http, servidor } from '../../test/servidor'

// Dados fictícios.
const USER = '6f1c2d3e-0000-4000-8000-0000000000cc'
const LINK = `/convite?u=${USER}&t=dG9rZW4tZGUtY29udml0ZQ`
const SENHA = 'Nova@Senha2026x'
const CONVITE = { firstName: 'Mariana', email: 'mariana.alves@exemplo.com.br', clinicId: '11111111-1111-1111-1111-111111111111' }
const INVALIDO = { error: 'Este convite não vale mais.', invalidLink: true }

describe('Convite pessoal', () => {
  it('confere o link, cria a senha com o aceite dos termos e leva ao login', async () => {
    let conferido: unknown = null
    let aceito: unknown = null
    servidor.use(
      http.post('*/api/auth/invite/check', async ({ request }) => {
        conferido = await request.json()
        return HttpResponse.json(CONVITE)
      }),
      http.post('*/api/auth/invite/accept', async ({ request }) => {
        aceito = await request.json()
        return HttpResponse.json({ ok: true })
      }),
    )
    const { usuario } = renderizar(LINK)
    expect(await screen.findByRole('heading', { name: 'Olá, Mariana' })).toBeInTheDocument()
    expect(screen.getByText('mariana.alves@exemplo.com.br')).toBeInTheDocument()
    expect(conferido).toEqual({ userId: USER, token: 'dG9rZW4tZGUtY29udml0ZQ' })

    await usuario.click(screen.getByRole('button', { name: 'Criar acesso' }))
    expect(screen.getByText('A senha ainda não atende a todos os requisitos.')).toBeInTheDocument()
    expect(screen.getByText('Aceite os termos para criar o acesso.')).toBeInTheDocument()
    expect(aceito).toBeNull()

    await usuario.type(screen.getByLabelText('Senha'), SENHA)
    await usuario.type(screen.getByLabelText('Confirmar senha'), SENHA)
    await usuario.click(screen.getByRole('button', { name: 'Termos de Uso e a Política de Privacidade' }))
    const popup = await screen.findByRole('dialog', { name: 'Termos de Uso e Política de Privacidade' })
    expect(within(popup).getByText(/Segundo parágrafo dos termos/)).toBeInTheDocument()
    await usuario.click(within(popup).getByRole('button', { name: 'Li e aceito' }))
    await usuario.click(screen.getByRole('button', { name: 'Criar acesso' }))

    expect(await screen.findByRole('heading', { name: 'Acesso criado' })).toBeInTheDocument()
    expect(aceito).toEqual({ userId: USER, token: 'dG9rZW4tZGUtY29udml0ZQ', password: SENHA, termsVersion: '1.0' })
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('heading', { name: 'Acesse sua conta' })).toBeInTheDocument()
  })

  it('link vencido ou já usado orienta a pedir outro à recepção', async () => {
    servidor.use(http.post('*/api/auth/invite/check', () => HttpResponse.json(INVALIDO, { status: 400 })))
    renderizar(LINK)
    expect(await screen.findByRole('heading', { name: 'Este convite não vale mais' })).toBeInTheDocument()
    expect(screen.getByText(/peça um novo convite à recepção/)).toBeInTheDocument()
  })

  it('link incompleto nem chama a API', async () => {
    let chamadas = 0
    servidor.use(
      http.post('*/api/auth/invite/check', () => {
        chamadas++
        return HttpResponse.json(CONVITE)
      }),
    )
    renderizar('/convite?u=nao-e-guid')
    expect(await screen.findByRole('heading', { name: 'Este convite não vale mais' })).toBeInTheDocument()
    expect(chamadas).toBe(0)
  })

  it('termos atualizados enquanto a pessoa lia pedem o aceite da versão nova', async () => {
    let versao = '1.0'
    const enviadas: string[] = []
    servidor.use(
      http.post('*/api/auth/invite/check', () => HttpResponse.json(CONVITE)),
      http.get('*/api/clinics/:id/terms/current', () => HttpResponse.json({ ...TERMOS, version: versao })),
      http.post('*/api/auth/invite/accept', async ({ request }) => {
        const { termsVersion } = (await request.json()) as { termsVersion: string }
        enviadas.push(termsVersion)
        return termsVersion === versao
          ? HttpResponse.json({ ok: true })
          : HttpResponse.json({ error: 'Os termos foram atualizados. Leia e aceite a versão atual.', currentVersion: versao }, { status: 409 })
      }),
    )
    const { usuario } = renderizar(LINK)
    await usuario.type(await screen.findByLabelText('Senha'), SENHA)
    await usuario.type(screen.getByLabelText('Confirmar senha'), SENHA)
    await usuario.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
    versao = '2.0'
    await usuario.click(screen.getByRole('button', { name: 'Criar acesso' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Os termos foram atualizados')
    expect(await screen.findByText(/versão 2\.0/)).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /Li e aceito/ })).not.toBeChecked()
    await usuario.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
    await usuario.click(screen.getByRole('button', { name: 'Criar acesso' }))
    expect(await screen.findByRole('heading', { name: 'Acesso criado' })).toBeInTheDocument()
    expect(enviadas).toEqual(['1.0', '2.0'])
  })

  it('convite do admin da clínica cria só a senha, sem os termos do paciente', async () => {
    let aceito: unknown = null
    servidor.use(
      http.post('*/api/auth/invite/check', () => HttpResponse.json({ ...CONVITE, firstName: 'Rosa', kind: 'admin' })),
      http.post('*/api/auth/invite/accept', async ({ request }) => {
        aceito = await request.json()
        return HttpResponse.json({ ok: true })
      }),
    )
    const { usuario } = renderizar(LINK)
    expect(await screen.findByText(/cadastrado como administrador da clínica/)).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    await usuario.type(screen.getByLabelText('Senha'), SENHA)
    await usuario.type(screen.getByLabelText('Confirmar senha'), SENHA)
    await usuario.click(screen.getByRole('button', { name: 'Criar acesso' }))
    expect(await screen.findByRole('heading', { name: 'Acesso criado' })).toBeInTheDocument()
    expect(aceito).toEqual({ userId: USER, token: 'dG9rZW4tZGUtY29udml0ZQ', password: SENHA })
  })

  it('convite de médico cria só a senha, sem os termos do paciente, e avisa do 2FA', async () => {
    let aceito: unknown = null
    let termosPedidos = 0
    servidor.use(
      http.post('*/api/auth/invite/check', () => HttpResponse.json({ ...CONVITE, firstName: 'Carlos', kind: 'doctor' })),
      http.get('*/api/clinics/:id/terms/current', () => {
        termosPedidos++
        return HttpResponse.json(TERMOS)
      }),
      http.post('*/api/auth/invite/accept', async ({ request }) => {
        aceito = await request.json()
        return HttpResponse.json({ ok: true })
      }),
    )
    const { usuario } = renderizar(LINK)
    expect(await screen.findByRole('heading', { name: 'Olá, Carlos' })).toBeInTheDocument()
    expect(screen.getByText(/cadastrou você como médico/)).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()

    await usuario.type(screen.getByLabelText('Senha'), SENHA)
    await usuario.type(screen.getByLabelText('Confirmar senha'), SENHA)
    await usuario.click(screen.getByRole('button', { name: 'Criar acesso' }))
    expect(await screen.findByRole('heading', { name: 'Acesso criado' })).toBeInTheDocument()
    expect(screen.getByText(/configure a verificação em duas etapas/)).toBeInTheDocument()
    expect(aceito).toEqual({ userId: USER, token: 'dG9rZW4tZGUtY29udml0ZQ', password: SENHA })
    expect(termosPedidos).toBe(0)
  })

  it('convite usado em outra aba vira a tela de link inválido', async () => {
    servidor.use(
      http.post('*/api/auth/invite/check', () => HttpResponse.json(CONVITE)),
      http.post('*/api/auth/invite/accept', () => HttpResponse.json(INVALIDO, { status: 400 })),
    )
    const { usuario } = renderizar(LINK)
    await usuario.type(await screen.findByLabelText('Senha'), SENHA)
    await usuario.type(screen.getByLabelText('Confirmar senha'), SENHA)
    await usuario.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
    await usuario.click(screen.getByRole('button', { name: 'Criar acesso' }))
    expect(await screen.findByRole('heading', { name: 'Este convite não vale mais' })).toBeInTheDocument()
  })
})
