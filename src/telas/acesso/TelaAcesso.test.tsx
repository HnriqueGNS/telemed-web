import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Me } from '../../api/auth'
import { renderizar } from '../../test/renderizar'
import { ANA, HttpResponse, TERMOS, http, servidor } from '../../test/servidor'

const CARLOS: Me = { ...ANA, id: '6f1c2d3e-0000-4000-8000-000000000002', email: 'carlos.lima@vidaplena.med.br', fullName: 'Dr. Carlos Lima', roles: ['Doctor'], twoFactorEnabled: false }

/** /me devolve 401 até o login dar certo e, depois, a conta informada. */
function sessaoApos(conta: () => Me | null) {
  servidor.use(http.get('*/api/auth/me', () => {
    const c = conta()
    return c ? HttpResponse.json(c) : HttpResponse.json(null, { status: 401 })
  }))
}

async function preencherLogin(usuario: ReturnType<typeof renderizar>['usuario'], email = ANA.email, senha = 'Telemed@2026') {
  await usuario.type(await screen.findByLabelText('E-mail'), email)
  await usuario.type(screen.getByLabelText('Senha'), senha)
  await usuario.click(screen.getByRole('button', { name: 'Continuar' }))
}

const CONVITE = '/acesso?clinica=11111111-1111-1111-1111-111111111111'

// Dados fictícios.
async function preencherCadastro(usuario: ReturnType<typeof renderizar>['usuario']) {
  await usuario.type(await screen.findByLabelText('Nome completo'), 'Mariana Alves')
  // CPF fictício (dígitos verificadores válidos), digitado sem pontuação.
  await usuario.type(screen.getByLabelText('CPF'), '52998224725')
  await usuario.type(screen.getByLabelText('Data de nascimento'), '1988-03-14')
  await usuario.type(screen.getByLabelText('E-mail'), 'mariana.alves@exemplo.com.br')
  await usuario.type(screen.getByLabelText('Senha'), 'Telemed@2026')
  await usuario.type(screen.getByLabelText('Confirmar senha'), 'Telemed@2026')
}

describe('Tela de Acesso', () => {
  it('rota protegida sem sessão leva ao Acesso', async () => {
    renderizar('/painel')
    expect(await screen.findByRole('heading', { name: 'Acesse sua conta' })).toBeInTheDocument()
  })

  it('senha errada mostra a mensagem da API e mantém o e-mail', async () => {
    servidor.use(http.post('*/api/auth/login', () => HttpResponse.json({ error: 'Credenciais inválidas.' }, { status: 401 })))
    const { usuario } = renderizar()
    await preencherLogin(usuario, ANA.email, 'errada')
    expect(await screen.findByRole('alert')).toHaveTextContent('Credenciais inválidas.')
    expect(screen.getByLabelText('E-mail')).toHaveValue(ANA.email)
  })

  it('conta bloqueada (423) desabilita o botão para aquele e-mail', async () => {
    servidor.use(http.post('*/api/auth/login', () => HttpResponse.json({ error: 'Conta temporariamente bloqueada. Tente mais tarde.' }, { status: 423 })))
    const { usuario } = renderizar()
    await preencherLogin(usuario)
    expect(await screen.findByRole('alert')).toHaveTextContent('Conta temporariamente bloqueada')
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled()
  })

  it('login com 2FA: código errado limpa os campos, código certo entra no painel', async () => {
    let logado = false
    sessaoApos(() => (logado ? ANA : null))
    servidor.use(
      http.post('*/api/auth/login', () => HttpResponse.json({ requiresTwoFactor: true })),
      http.post('*/api/auth/login-2fa', async ({ request }) => {
        const { code } = (await request.json()) as { code: string }
        if (code !== '123456') return HttpResponse.json({ error: 'Código inválido.' }, { status: 401 })
        logado = true
        return HttpResponse.json({ ok: true })
      }),
    )
    const { usuario } = renderizar()
    await preencherLogin(usuario)
    const primeiro = await screen.findByLabelText('Dígito 1 de 6')
    await usuario.click(primeiro)
    await usuario.paste('000000')
    expect(await screen.findByRole('alert')).toHaveTextContent('Código inválido.')
    await waitFor(() => expect(screen.getByLabelText('Dígito 1 de 6')).toHaveValue(''))
    await usuario.click(screen.getByLabelText('Dígito 1 de 6'))
    await usuario.paste('123456')
    expect(await screen.findByRole('heading', { level: 1, name: /Dra\. Ana$/ })).toBeInTheDocument()
  })

  it('código de recuperação aceita digitação sem hífen e em minúsculas', async () => {
    let enviado = ''
    let logado = false
    sessaoApos(() => (logado ? ANA : null))
    servidor.use(
      http.post('*/api/auth/login', () => HttpResponse.json({ requiresTwoFactor: true })),
      http.post('*/api/auth/login-2fa-recovery', async ({ request }) => {
        enviado = ((await request.json()) as { recoveryCode: string }).recoveryCode
        logado = true
        return HttpResponse.json({ ok: true })
      }),
    )
    const { usuario } = renderizar()
    await preencherLogin(usuario)
    await usuario.click(await screen.findByRole('button', { name: /Usar recuperação/ }))
    const dialogo = await screen.findByRole('dialog', { name: 'Entrar com código de recuperação' })
    await usuario.type(within(dialogo).getByLabelText('Código de recuperação'), 'abcde 12345')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Verificar e entrar' }))
    expect(await screen.findByRole('heading', { level: 1, name: /Dra\. Ana$/ })).toBeInTheDocument()
    expect(enviado).toBe('ABCDE-12345')
  })

  it('médico sem 2FA configura antes de entrar, com uma única chave gerada', async () => {
    let conta: Me | null = null
    let setups = 0
    sessaoApos(() => conta)
    servidor.use(
      http.post('*/api/auth/login', () => {
        conta = CARLOS
        return HttpResponse.json({ requiresTwoFactor: false, requiresTwoFactorSetup: true })
      }),
      http.post('*/api/auth/2fa/setup', () => {
        setups += 1
        return HttpResponse.json({ sharedKey: 'jbsw y3dp ehpk 3pxp', otpauthUri: 'otpauth://totp/Telemed:carlos?secret=JBSWY3DPEHPK3PXP&issuer=Telemed&digits=6' })
      }),
      http.post('*/api/auth/2fa/enable', () => {
        conta = { ...CARLOS, twoFactorEnabled: true }
        return HttpResponse.json({ recoveryCodes: Array.from({ length: 10 }, (_, i) => `AAAA${i}-BBBB${i}`) })
      }),
    )
    const { usuario } = renderizar('/agenda')
    await preencherLogin(usuario, CARLOS.email)
    expect(await screen.findByRole('heading', { name: 'Ative a verificação em duas etapas' })).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: /QR code/ })).toBeInTheDocument()
    expect(screen.getByText('jbsw y3dp ehpk 3pxp')).toBeInTheDocument()
    expect(setups).toBe(1)

    await usuario.click(screen.getByRole('button', { name: /Já escaneei/ }))
    await usuario.click(await screen.findByLabelText('Dígito 1 de 6'))
    await usuario.paste('123456')
    const lista = await screen.findByRole('list', { name: 'Códigos de recuperação' })
    expect(within(lista).getAllByRole('listitem')).toHaveLength(10)
    // A sessão ainda não foi recarregada: os códigos continuam na tela até a pessoa confirmar.
    const concluir = screen.getByRole('button', { name: 'Concluir' })
    expect(concluir).toBeDisabled()
    await usuario.click(screen.getByLabelText(/Guardei meus códigos/))
    await usuario.click(concluir)
    // Volta para a rota que a pessoa tentou abrir.
    expect(await screen.findByRole('heading', { level: 1, name: 'Agenda' })).toBeInTheDocument()
  })

  it('cancelar a configuração obrigatória encerra a sessão', async () => {
    let conta: Me | null = null
    let saiu = false
    sessaoApos(() => conta)
    servidor.use(
      http.post('*/api/auth/login', () => {
        conta = CARLOS
        return HttpResponse.json({ requiresTwoFactor: false, requiresTwoFactorSetup: true })
      }),
      http.post('*/api/auth/2fa/setup', () => HttpResponse.json({ sharedKey: 'jbsw y3dp', otpauthUri: 'otpauth://totp/Telemed:c?secret=JBSWY3DP' })),
      http.post('*/api/auth/logout', () => {
        saiu = true
        conta = null
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { usuario } = renderizar()
    await preencherLogin(usuario, CARLOS.email)
    await usuario.click(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(await screen.findByRole('heading', { name: 'Acesse sua conta' })).toBeInTheDocument()
    expect(saiu).toBe(true)
  })

  it('sem link de convite, Criar conta orienta a pedir o link à clínica', async () => {
    const { usuario } = renderizar()
    await usuario.click(await screen.findByRole('tab', { name: 'Criar conta' }))
    expect(screen.getByRole('status')).toHaveTextContent('link de convite')
    expect(screen.queryByLabelText('Nome completo')).not.toBeInTheDocument()
  })

  it('cadastro pelo convite valida, envia e pede a confirmação do e-mail', async () => {
    let corpo: unknown = null
    servidor.use(
      http.post('*/api/auth/register', async ({ request }) => {
        corpo = await request.json()
        return HttpResponse.json({ id: 'novo' }, { status: 201 })
      }),
    )
    const { usuario } = renderizar(CONVITE)
    await usuario.click(await screen.findByRole('button', { name: 'Criar conta' }))
    expect(screen.getByText('Informe nome e sobrenome.')).toBeInTheDocument()
    expect(screen.getByText('CPF inválido.')).toBeInTheDocument()
    expect(screen.getByText('Informe uma data de nascimento válida.')).toBeInTheDocument()
    expect(screen.getByText('A senha ainda não atende a todos os requisitos.')).toBeInTheDocument()
    expect(screen.getByText('Aceite os termos para criar a conta.')).toBeInTheDocument()
    expect(corpo).toBeNull()

    await preencherCadastro(usuario)
    expect(screen.getByLabelText('CPF')).toHaveValue('529.982.247-25')
    await usuario.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByRole('heading', { name: 'Confirme seu e-mail' })).toBeInTheDocument()
    expect(screen.getByText('mariana.alves@exemplo.com.br')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reenviar em \d+ s/ })).toBeDisabled()

    // Corrigir volta ao formulário com nome e e-mail, pedindo senha e aceite de novo.
    await usuario.click(screen.getByRole('button', { name: 'Corrigir o e-mail' }))
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Mariana Alves')
    expect(screen.getByLabelText('E-mail')).toHaveValue('mariana.alves@exemplo.com.br')
    expect(screen.getByLabelText('Senha')).toHaveValue('')
    expect(screen.getByLabelText('CPF')).toHaveValue('')
    expect(screen.getByRole('checkbox', { name: /Li e aceito/ })).not.toBeChecked()
    expect(corpo).toEqual({
      fullName: 'Mariana Alves',
      email: 'mariana.alves@exemplo.com.br',
      password: 'Telemed@2026',
      clinicId: '11111111-1111-1111-1111-111111111111',
      cpf: '529.982.247-25',
      birthDate: '1988-03-14',
      termsVersion: '1.0',
    })
  })

  it('o popup dos termos mostra o texto da clínica e marca o aceite', async () => {
    const { usuario } = renderizar(CONVITE)
    expect(await screen.findByText(/versão 1\.0/)).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Termos de Uso e a Política de Privacidade' }))
    const popup = await screen.findByRole('dialog', { name: 'Termos de Uso e Política de Privacidade' })
    expect(within(popup).getByText(/Segundo parágrafo dos termos/)).toBeInTheDocument()
    expect(within(popup).getByText('Versão 1.0 · em vigor desde 01/12/2026')).toBeInTheDocument()
    await usuario.click(within(popup).getByRole('button', { name: 'Li e aceito' }))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /Li e aceito/ })).toBeChecked())
  })

  it('clínica sem termos publicados não mostra o formulário', async () => {
    servidor.use(http.get('*/api/clinics/:id/terms/current', () => new HttpResponse(null, { status: 404 })))
    renderizar(CONVITE)
    expect(await screen.findByText(/ainda não publicou os termos/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Nome completo')).not.toBeInTheDocument()
  })

  it('falha ao carregar os termos permite tentar de novo', async () => {
    let falhar = true
    servidor.use(
      http.get('*/api/clinics/:id/terms/current', () => (falhar ? HttpResponse.json(null, { status: 503 }) : HttpResponse.json(TERMOS))),
    )
    const { usuario } = renderizar(CONVITE)
    expect(await screen.findByText(/Não foi possível carregar os termos/)).toBeInTheDocument()
    falhar = false
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByLabelText('Nome completo')).toBeInTheDocument()
  })

  it('termos atualizados durante o cadastro pedem um novo aceite da versão nova', async () => {
    let versao = '1.0'
    const enviadas: string[] = []
    servidor.use(
      http.get('*/api/clinics/:id/terms/current', () => HttpResponse.json({ ...TERMOS, version: versao })),
      http.post('*/api/auth/register', async ({ request }) => {
        const { termsVersion } = (await request.json()) as { termsVersion: string }
        enviadas.push(termsVersion)
        if (termsVersion !== versao) {
          return HttpResponse.json({ error: 'Os termos foram atualizados. Leia e aceite a versão atual.', currentVersion: versao }, { status: 409 })
        }
        return HttpResponse.json({ id: 'novo' }, { status: 201 })
      }),
    )
    const { usuario } = renderizar(CONVITE)
    await preencherCadastro(usuario)
    await usuario.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
    versao = '2.0'
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Os termos foram atualizados')
    expect(await screen.findByText(/versão 2\.0/)).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /Li e aceito/ })).not.toBeChecked()

    await usuario.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(await screen.findByRole('heading', { name: 'Confirme seu e-mail' })).toBeInTheDocument()
    expect(enviadas).toEqual(['1.0', '2.0'])
  })

  it('CPF já cadastrado mostra a mensagem neutra da API, sem pedir novo aceite', async () => {
    const neutra = 'Não foi possível concluir o cadastro com estes dados. Se você já é paciente da clínica, fale com a recepção.'
    servidor.use(http.post('*/api/auth/register', () => HttpResponse.json({ error: neutra }, { status: 409 })))
    const { usuario } = renderizar(CONVITE)
    await preencherCadastro(usuario)
    await usuario.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(neutra)
    expect(screen.getByRole('checkbox', { name: /Li e aceito/ })).toBeChecked()
  })

  it('erros do Identity viram mensagem neutra em português', async () => {
    servidor.use(http.post('*/api/auth/register', () => HttpResponse.json({ errors: ["Username 'x' is already taken."] }, { status: 400 })))
    const { usuario } = renderizar(CONVITE)
    await preencherCadastro(usuario)
    await usuario.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível concluir o cadastro com estes dados.')
    expect(screen.queryByText(/already taken/)).not.toBeInTheDocument()
  })
})

describe('Falhas ao confirmar a sessão', () => {
  it('429 no /me depois do login aparece na tela em vez de travar em silêncio', async () => {
    let logado = false
    servidor.use(
      http.post('*/api/auth/login', () => {
        logado = true
        return HttpResponse.json({ requiresTwoFactor: false, requiresTwoFactorSetup: false })
      }),
      http.get('*/api/auth/me', () => (logado ? new HttpResponse(null, { status: 429 }) : HttpResponse.json(null, { status: 401 }))),
    )
    const { usuario } = renderizar()
    await preencherLogin(usuario)
    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas. Aguarde um minuto e tente de novo.')
  })
})

describe('Sessão que cai durante a ativação do 2FA', () => {
  it('401 no 2fa/enable volta ao login com a explicação', async () => {
    let conta: Me | null = null
    servidor.use(
      http.get('*/api/auth/me', () => (conta ? HttpResponse.json(conta) : HttpResponse.json(null, { status: 401 }))),
      http.post('*/api/auth/login', () => {
        conta = CARLOS
        return HttpResponse.json({ requiresTwoFactor: false, requiresTwoFactorSetup: true })
      }),
      http.post('*/api/auth/2fa/setup', () => HttpResponse.json({ sharedKey: 'jbsw y3dp', otpauthUri: 'otpauth://totp/Telemed:c?secret=JBSWY3DP' })),
      http.post('*/api/auth/2fa/enable', () => {
        conta = null
        return HttpResponse.json(null, { status: 401 })
      }),
    )
    const { usuario } = renderizar()
    await preencherLogin(usuario, CARLOS.email)
    await usuario.click(await screen.findByRole('button', { name: /Já escaneei/ }))
    await usuario.click(await screen.findByLabelText('Dígito 1 de 6'))
    await usuario.paste('123456')
    expect(await screen.findByRole('heading', { name: 'Acesse sua conta' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Sua sessão expirou durante a ativação')
  })
})
