import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderizar } from '../../test/renderizar'
import { HttpResponse, http, servidor } from '../../test/servidor'

// Dados fictícios.
const USER = '6f1c2d3e-0000-4000-8000-0000000000aa'
const LINK = `u=${USER}&t=dG9rZW4tZGUtdGVzdGU`
const SENHA = 'Nova@Senha2026x'
const NEUTRA = { message: 'Se houver uma conta com este e-mail, enviaremos as instruções em instantes.' }

describe('Confirmação de e-mail', () => {
  it('login de paciente sem confirmação mostra o aviso e reenvia o link', async () => {
    let reenviado = ''
    servidor.use(
      http.post('*/api/auth/login', () =>
        HttpResponse.json({ error: 'Confirme seu e-mail para entrar.', requiresEmailConfirmation: true }, { status: 403 }),
      ),
      http.post('*/api/auth/email/resend', async ({ request }) => {
        reenviado = ((await request.json()) as { email: string }).email
        return HttpResponse.json(NEUTRA, { status: 202 })
      }),
    )
    const { usuario } = renderizar()
    await usuario.type(await screen.findByLabelText('E-mail'), 'mariana.alves@exemplo.com.br')
    await usuario.type(screen.getByLabelText('Senha'), 'Telemed@2026')
    await usuario.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByRole('heading', { name: 'Confirme seu e-mail' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Corrigir o e-mail' })).not.toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Reenviar e-mail' }))
    expect(await screen.findByText(/Link de confirmação reenviado/)).toBeInTheDocument()
    expect(reenviado).toBe('mariana.alves@exemplo.com.br')
    expect(screen.getByRole('button', { name: /Reenviar em \d+ s/ })).toBeDisabled()

    await usuario.click(screen.getByRole('button', { name: /Voltar para o login/ }))
    expect(screen.getByRole('heading', { name: 'Acesse sua conta' })).toBeInTheDocument()
  })

  it('o link confirma uma vez e leva ao login', async () => {
    let chamadas = 0
    let corpo: unknown = null
    servidor.use(
      http.post('*/api/auth/email/confirm', async ({ request }) => {
        chamadas++
        corpo = await request.json()
        return HttpResponse.json({ ok: true })
      }),
    )
    const { usuario } = renderizar(`/confirmar-email?${LINK}`)
    expect(await screen.findByRole('heading', { name: 'E-mail confirmado' })).toBeInTheDocument()
    expect(chamadas).toBe(1)
    expect(corpo).toEqual({ userId: USER, token: 'dG9rZW4tZGUtdGVzdGU' })
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('heading', { name: 'Acesse sua conta' })).toBeInTheDocument()
  })

  it('link inválido pede o e-mail e responde de forma neutra', async () => {
    let reenviado = ''
    servidor.use(
      http.post('*/api/auth/email/confirm', () => HttpResponse.json({ error: 'Este link é inválido ou expirou.', invalidLink: true }, { status: 400 })),
      http.post('*/api/auth/email/resend', async ({ request }) => {
        reenviado = ((await request.json()) as { email: string }).email
        return HttpResponse.json(NEUTRA, { status: 202 })
      }),
    )
    const { usuario } = renderizar(`/confirmar-email?${LINK}`)
    expect(await screen.findByRole('heading', { name: /inválido ou expirado/ })).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Enviar novo link' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Informe um e-mail válido.')
    await usuario.type(screen.getByLabelText('E-mail'), 'mariana.alves@exemplo.com.br')
    await usuario.click(screen.getByRole('button', { name: 'Enviar novo link' }))
    expect(await screen.findByText(/Se houver uma conta aguardando confirmação/)).toBeInTheDocument()
    expect(reenviado).toBe('mariana.alves@exemplo.com.br')
  })

  it('link sem token nem chama a API', async () => {
    let chamou = false
    servidor.use(
      http.post('*/api/auth/email/confirm', () => {
        chamou = true
        return HttpResponse.json({ ok: true })
      }),
    )
    renderizar(`/confirmar-email?u=${USER}`)
    expect(await screen.findByRole('heading', { name: /inválido ou expirado/ })).toBeInTheDocument()
    expect(chamou).toBe(false)
  })

  it('falha de conexão permite tentar de novo com o mesmo link', async () => {
    let falhar = true
    servidor.use(http.post('*/api/auth/email/confirm', () => (falhar ? HttpResponse.json(null, { status: 503 }) : HttpResponse.json({ ok: true }))))
    const { usuario } = renderizar(`/confirmar-email?${LINK}`)
    expect(await screen.findByRole('heading', { name: 'Não foi possível confirmar agora' })).toBeInTheDocument()
    falhar = false
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('heading', { name: 'E-mail confirmado' })).toBeInTheDocument()
  })
})

describe('Esqueci minha senha', () => {
  it('o popup valida, envia e mostra o e-mail mascarado', async () => {
    let pedido = ''
    servidor.use(
      http.post('*/api/auth/password/forgot', async ({ request }) => {
        pedido = ((await request.json()) as { email: string }).email
        return HttpResponse.json(NEUTRA, { status: 202 })
      }),
    )
    const { usuario } = renderizar()
    await usuario.click(await screen.findByRole('button', { name: 'Esqueci minha senha' }))
    const popup = await screen.findByRole('dialog', { name: 'Esqueci minha senha' })
    await usuario.click(within(popup).getByRole('button', { name: 'Enviar link' }))
    expect(within(popup).getByRole('alert')).toHaveTextContent('Informe um e-mail válido.')

    await usuario.type(within(popup).getByLabelText('E-mail'), 'Mariana.Alves@exemplo.com.br')
    await usuario.click(within(popup).getByRole('button', { name: 'Enviar link' }))
    expect(await within(popup).findByText('m•••@exemplo.com.br')).toBeInTheDocument()
    expect(within(popup).getByText(/vale por 30 minutos/)).toBeInTheDocument()
    expect(pedido).toBe('Mariana.Alves@exemplo.com.br')
    expect(within(popup).getByRole('button', { name: /Reenviar em \d+ s/ })).toBeDisabled()
  })
})

describe('Redefinir senha', () => {
  it('valida, troca a senha e avisa que o 2FA continua', async () => {
    let corpo: unknown = null
    servidor.use(
      http.post('*/api/auth/password/reset', async ({ request }) => {
        corpo = await request.json()
        return HttpResponse.json({ ok: true })
      }),
    )
    const { usuario } = renderizar(`/redefinir-senha?${LINK}`)
    await usuario.click(await screen.findByRole('button', { name: 'Salvar nova senha' }))
    expect(screen.getByText('A senha ainda não atende a todos os requisitos.')).toBeInTheDocument()
    expect(corpo).toBeNull()

    await usuario.type(screen.getByLabelText('Nova senha'), SENHA)
    await usuario.type(screen.getByLabelText('Confirmar nova senha'), SENHA + 'x')
    await usuario.click(screen.getByRole('button', { name: 'Salvar nova senha' }))
    expect(screen.getByText('As senhas não conferem.')).toBeInTheDocument()

    await usuario.clear(screen.getByLabelText('Confirmar nova senha'))
    await usuario.type(screen.getByLabelText('Confirmar nova senha'), SENHA)
    await usuario.click(screen.getByRole('button', { name: 'Salvar nova senha' }))
    expect(await screen.findByRole('heading', { name: 'Senha alterada' })).toBeInTheDocument()
    expect(screen.getByText(/verificação em duas etapas, ela continua valendo/)).toBeInTheDocument()
    expect(corpo).toEqual({ userId: USER, token: 'dG9rZW4tZGUtdGVzdGU', newPassword: SENHA })
  })

  it('link vencido ou já usado leva a pedir um novo pelo popup do login', async () => {
    servidor.use(
      http.post('*/api/auth/password/reset', () => HttpResponse.json({ error: 'Este link é inválido ou expirou.', invalidLink: true }, { status: 400 })),
    )
    const { usuario } = renderizar(`/redefinir-senha?${LINK}`)
    await usuario.type(await screen.findByLabelText('Nova senha'), SENHA)
    await usuario.type(screen.getByLabelText('Confirmar nova senha'), SENHA)
    await usuario.click(screen.getByRole('button', { name: 'Salvar nova senha' }))
    expect(await screen.findByRole('heading', { name: 'Este link não vale mais' })).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Pedir novo link' }))
    const popup = await screen.findByRole('dialog', { name: 'Esqueci minha senha' })
    expect(within(popup).getByLabelText('E-mail')).toBeInTheDocument()
  })

  it('senha recusada pela API mostra o erro e mantém o formulário', async () => {
    servidor.use(http.post('*/api/auth/password/reset', () => HttpResponse.json({ error: 'A nova senha não atende aos requisitos.' }, { status: 400 })))
    const { usuario } = renderizar(`/redefinir-senha?${LINK}`)
    await usuario.type(await screen.findByLabelText('Nova senha'), SENHA)
    await usuario.type(screen.getByLabelText('Confirmar nova senha'), SENHA)
    await usuario.click(screen.getByRole('button', { name: 'Salvar nova senha' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('A nova senha não atende aos requisitos.')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar nova senha' })).toBeEnabled())
  })

  it('link incompleto mostra a página de link inválido', async () => {
    renderizar('/redefinir-senha?u=nao-e-guid&t=x')
    expect(await screen.findByRole('heading', { name: 'Este link não vale mais' })).toBeInTheDocument()
  })
})
