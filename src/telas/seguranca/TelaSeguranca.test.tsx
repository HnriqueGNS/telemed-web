import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Me } from '../../api/auth'
import { renderizar } from '../../test/renderizar'
import { ANA, HttpResponse, http, servidor } from '../../test/servidor'

// Dados fictícios. Nunca use dados reais de pacientes.
const BRUNO: Me = { ...ANA, id: '6f1c2d3e-0000-4000-8000-000000000003', email: 'bruno.alves@exemplo.com.br', fullName: 'Bruno Alves', roles: ['Patient'], twoFactorEnabled: false }

/** /me devolve a conta atual; os handlers mudam a conta como a API faria. */
function sessao(inicial: Me) {
  const estado = { conta: inicial as Me | null }
  servidor.use(http.get('*/api/auth/me', () => (estado.conta ? HttpResponse.json(estado.conta) : HttpResponse.json(null, { status: 401 }))))
  return estado
}


describe('Tela de Segurança da conta', () => {
  it('paciente ativa o 2FA pela tela, com uma única chave gerada', async () => {
    const estado = sessao(BRUNO)
    let setups = 0
    servidor.use(
      http.post('*/api/auth/2fa/setup', () => {
        setups += 1
        return HttpResponse.json({ sharedKey: 'jbsw y3dp ehpk 3pxp', otpauthUri: 'otpauth://totp/Telemed:bruno?secret=JBSWY3DPEHPK3PXP&issuer=Telemed&digits=6' })
      }),
      http.post('*/api/auth/2fa/enable', () => {
        estado.conta = { ...BRUNO, twoFactorEnabled: true }
        return HttpResponse.json({ recoveryCodes: Array.from({ length: 10 }, (_, i) => `AAAA${i}-BBBB${i}`) })
      }),
    )
    const { usuario } = renderizar('/seguranca')

    expect(await screen.findByRole('heading', { level: 1, name: 'Segurança da conta' })).toBeInTheDocument()
    expect(screen.getByText('Desativada')).toBeInTheDocument()
    expect(screen.getByText('Paciente')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: /Ativar agora/ }))
    expect(await screen.findByRole('img', { name: /QR code/ })).toBeInTheDocument()
    expect(setups).toBe(1)

    await usuario.click(screen.getByRole('button', { name: /Já escaneei/ }))
    await usuario.click(await screen.findByLabelText('Dígito 1 de 6'))
    await usuario.paste('123456')
    expect(await screen.findByRole('list', { name: 'Códigos de recuperação' })).toBeInTheDocument()
    expect(screen.queryByText('Desativada')).not.toBeInTheDocument()
    await usuario.click(screen.getByLabelText(/Guardei meus códigos/))
    await usuario.click(screen.getByRole('button', { name: 'Concluir' }))

    expect(await screen.findByText('Verificação em duas etapas ativada.')).toBeInTheDocument()
    expect(await screen.findByText('Ativa')).toBeInTheDocument()
    expect(screen.getByText('Opcional para o seu perfil')).toBeInTheDocument()
  })

  it('cancelar a ativação volta ao cartão sem 2FA', async () => {
    sessao(BRUNO)
    servidor.use(http.post('*/api/auth/2fa/setup', () => HttpResponse.json({ sharedKey: 'jbsw y3dp', otpauthUri: 'otpauth://totp/Telemed:b?secret=JBSWY3DP' })))
    const { usuario } = renderizar('/seguranca')

    await usuario.click(await screen.findByRole('button', { name: /Ativar agora/ }))
    await screen.findByRole('img', { name: /QR code/ })
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(screen.getByRole('button', { name: /Ativar agora/ })).toBeInTheDocument()
  })

  it('desativar envia senha e código e volta ao estado sem 2FA', async () => {
    const estado = sessao({ ...BRUNO, twoFactorEnabled: true })
    let corpo: unknown
    servidor.use(
      http.post('*/api/auth/2fa/disable', async ({ request }) => {
        corpo = await request.json()
        estado.conta = BRUNO
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { usuario } = renderizar('/seguranca')

    await usuario.click(await screen.findByRole('button', { name: 'Desativar' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Desativar verificação em duas etapas' })
    await usuario.type(within(dialogo).getByLabelText('Senha'), 'Telemed@2026')
    await usuario.click(within(dialogo).getByLabelText('Dígito 1 de 6'))
    await usuario.paste('654321')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Desativar' }))

    expect(await screen.findByText('Verificação em duas etapas desativada.')).toBeInTheDocument()
    expect(corpo).toEqual({ password: 'Telemed@2026', code: '654321' })
    expect(await screen.findByRole('button', { name: /Ativar agora/ })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('sem senha ou código não chama a API', async () => {
    sessao({ ...BRUNO, twoFactorEnabled: true })
    let chamadas = 0
    servidor.use(http.post('*/api/auth/2fa/disable', () => {
      chamadas += 1
      return new HttpResponse(null, { status: 204 })
    }))
    const { usuario } = renderizar('/seguranca')

    await usuario.click(await screen.findByRole('button', { name: 'Desativar' }))
    const dialogo = await screen.findByRole('dialog')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Desativar' }))

    expect(within(dialogo).getByRole('alert')).toHaveTextContent('Informe a senha e o código de 6 dígitos.')
    expect(chamadas).toBe(0)
  })

  it('senha errada mostra a mensagem da API, limpa o código e mantém o popup aberto', async () => {
    sessao({ ...BRUNO, twoFactorEnabled: true })
    servidor.use(http.post('*/api/auth/2fa/disable', () => HttpResponse.json({ error: 'Senha incorreta.' }, { status: 400 })))
    const { usuario } = renderizar('/seguranca')

    await usuario.click(await screen.findByRole('button', { name: 'Desativar' }))
    const dialogo = await screen.findByRole('dialog')
    await usuario.type(within(dialogo).getByLabelText('Senha'), 'Errada@2026')
    await usuario.click(within(dialogo).getByLabelText('Dígito 1 de 6'))
    await usuario.paste('654321')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Desativar' }))

    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Senha incorreta.')
    expect(within(dialogo).getByLabelText('Dígito 1 de 6')).toHaveValue('')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('médico e admin não podem desativar: o botão fica bloqueado com a explicação', async () => {
    sessao(ANA)
    renderizar('/seguranca')

    const botao = await screen.findByRole('button', { name: 'Desativar' })
    expect(botao).toBeDisabled()
    expect(botao).toHaveAccessibleDescription('Não é possível desativar: o seu perfil exige a verificação em duas etapas.')
    expect(screen.getByText('Obrigatória para médicos e administradores')).toBeInTheDocument()
    expect(screen.getByText('Médico')).toBeInTheDocument()
    expect(screen.getByText('Administração')).toBeInTheDocument()
  })

  it('sessão expirada durante a desativação volta ao Acesso', async () => {
    const estado = sessao({ ...BRUNO, twoFactorEnabled: true })
    servidor.use(http.post('*/api/auth/2fa/disable', () => {
      estado.conta = null
      return HttpResponse.json(null, { status: 401 })
    }))
    const { usuario } = renderizar('/seguranca')

    await usuario.click(await screen.findByRole('button', { name: 'Desativar' }))
    const dialogo = await screen.findByRole('dialog')
    await usuario.type(within(dialogo).getByLabelText('Senha'), 'Telemed@2026')
    await usuario.click(within(dialogo).getByLabelText('Dígito 1 de 6'))
    await usuario.paste('654321')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Desativar' }))

    expect(await screen.findByRole('heading', { name: 'Acesse sua conta' })).toBeInTheDocument()
  })
})
