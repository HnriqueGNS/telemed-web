import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Me } from '../../api/auth'
import type { Paciente, PaginaPacientes } from '../../api/pacientes'
import { renderizar } from '../../test/renderizar'
import { ANA, HttpResponse, http, servidor } from '../../test/servidor'

// Dados fictícios. O CPF 529.982.247-25 é um número de teste (dígitos válidos), não de uma pessoa.
const RECEPCAO: Me = {
  ...ANA,
  id: '6f1c2d3e-0000-4000-8000-0000000000d1',
  email: 'recepcao@vidaplena.med.br',
  fullName: 'Rita Recepção',
  roles: ['Reception'],
  twoFactorEnabled: false,
}
const MEDICO: Me = { ...ANA, roles: ['Doctor'] }
const PACIENTE_ME: Me = { ...ANA, roles: ['Patient'], twoFactorEnabled: false }

const MARIANA: Paciente = {
  id: 'c0000000-0000-4000-8000-000000000001',
  fullName: 'Mariana Alves',
  email: 'mariana.alves@exemplo.com.br',
  cpfMasked: '•••.982.247-••',
  birthDate: '1988-03-14',
  access: 'active',
  consent: { status: 'active', version: '1.0', at: '2026-12-01T13:00:00Z' },
  phone: '11987654321',
  currentTermsVersion: '1.0',
  createdAt: '2026-12-01T13:00:00Z',
}
const JOAO: Paciente = {
  ...MARIANA,
  id: 'c0000000-0000-4000-8000-000000000002',
  fullName: 'João Pedro Santos',
  email: 'joao.santos@exemplo.com.br',
  cpfMasked: '•••.016.613-••',
  access: 'invited',
  consent: { status: 'pending', version: null, at: null },
  phone: null,
}

const pagina = (items: Paciente[], consentPending = 1): PaginaPacientes => ({
  items,
  total: items.length,
  consentPending,
  currentTermsVersion: '1.0',
})

function servidorDaClinica(me: Me = RECEPCAO) {
  const chamadas: { metodo: string; url: string; corpo: unknown }[] = []
  const registrar = async (request: Request) => {
    chamadas.push({ metodo: request.method, url: request.url, corpo: request.method === 'GET' ? null : await request.clone().json() })
  }
  servidor.use(
    http.get('*/api/auth/me', () => HttpResponse.json(me)),
    http.get('*/api/patients', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json(new URL(request.url).searchParams.get('pending') ? pagina([JOAO]) : pagina([MARIANA, JOAO]))
    }),
    http.post('*/api/patients/search', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json(pagina([MARIANA], 0))
    }),
    http.get('*/api/patients/:id', ({ params }) => HttpResponse.json(params.id === JOAO.id ? JOAO : MARIANA)),
    http.post('*/api/patients/:id/cpf', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json({ cpf: '52998224725' })
    }),
  )
  return chamadas
}

describe('Cadastro de pacientes', () => {
  it('lista com CPF mascarado, busca pelo corpo da requisição e filtra termo pendente', async () => {
    const chamadas = servidorDaClinica()
    const { usuario } = renderizar('/cadastros')
    const tabela = await screen.findByRole('table')
    expect(within(tabela).getByText('•••.982.247-••')).toBeInTheDocument()
    expect(within(tabela).getByText('Convite enviado')).toBeInTheDocument()
    expect(within(tabela).getByText('Aceito v1.0')).toBeInTheDocument()
    expect(within(tabela).getByText('Pendente')).toBeInTheDocument()

    await usuario.type(screen.getByRole('textbox', { name: 'Buscar paciente' }), '529.982.247-25')
    await waitFor(() => expect(chamadas.some((c) => c.url.endsWith('/api/patients/search'))).toBe(true))
    const busca = chamadas.find((c) => c.url.endsWith('/api/patients/search'))!
    expect(busca.corpo).toEqual({ query: '529.982.247-25', pending: false })
    // O CPF nunca vai na URL (que aparece nos logs).
    expect(chamadas.every((c) => !c.url.includes('529') && !c.url.includes('982'))).toBe(true)
    await waitFor(() => expect(screen.queryByText('João Pedro Santos')).not.toBeInTheDocument())

    await usuario.clear(screen.getByRole('textbox', { name: 'Buscar paciente' }))
    await usuario.click(screen.getByRole('tab', { name: /Termo pendente/ }))
    await waitFor(() => expect(chamadas.some((c) => c.url.endsWith('/api/patients?pending=true'))).toBe(true))
    await waitFor(() => expect(screen.queryByText('Mariana Alves')).not.toBeInTheDocument())
  })

  it('a ficha mostra o CPF inteiro só pelo "Mostrar", que fica na auditoria', async () => {
    const chamadas = servidorDaClinica()
    const { usuario } = renderizar('/cadastros')
    await usuario.click(await screen.findByRole('button', { name: 'Mariana Alves' }))
    const ficha = await screen.findByRole('dialog', { name: 'Ficha do paciente' })
    expect(await within(ficha).findByText('•••.982.247-••')).toBeInTheDocument()
    expect(within(ficha).getByText('(11) 98765-4321')).toBeInTheDocument()
    expect(chamadas.some((c) => c.url.includes('/cpf'))).toBe(false)

    await usuario.click(within(ficha).getByRole('button', { name: 'Mostrar' }))
    expect(await within(ficha).findByText('529.982.247-25')).toBeInTheDocument()
    expect(within(ficha).getByText('A visualização do CPF ficou registrada na auditoria.')).toBeInTheDocument()
    await usuario.click(within(ficha).getByRole('button', { name: 'Ocultar' }))
    expect(within(ficha).queryByText('529.982.247-25')).not.toBeInTheDocument()
  })

  it('novo paciente valida, envia o convite e mostra o erro da API no campo', async () => {
    servidorDaClinica()
    const enviados: unknown[] = []
    let repetido = true
    servidor.use(
      http.post('*/api/patients', async ({ request }) => {
        enviados.push(await request.json())
        if (repetido) return HttpResponse.json({ error: 'Já existe um paciente com este CPF.', field: 'cpf' }, { status: 409 })
        return HttpResponse.json(
          { ...JOAO, id: 'c0000000-0000-4000-8000-000000000003', fullName: 'Lúcia Ferreira', email: 'lucia.ferreira@exemplo.com.br' },
          { status: 201 },
        )
      }),
    )
    const { usuario } = renderizar('/cadastros')
    await usuario.click(await screen.findByRole('button', { name: 'Novo paciente' }))
    const form = await screen.findByRole('dialog', { name: 'Novo paciente' })
    await usuario.click(within(form).getByRole('button', { name: 'Cadastrar paciente' }))
    expect(within(form).getByText('Informe nome e sobrenome.')).toBeInTheDocument()
    expect(within(form).getByText('CPF inválido.')).toBeInTheDocument()
    expect(within(form).getByText('Informe uma data de nascimento válida.')).toBeInTheDocument()
    expect(within(form).getByText('Informe um e-mail válido.')).toBeInTheDocument()
    expect(enviados).toHaveLength(0)

    await usuario.type(within(form).getByLabelText('Nome completo'), 'Lúcia Ferreira')
    await usuario.type(within(form).getByLabelText('CPF'), '52998224725')
    await usuario.type(within(form).getByLabelText('Data de nascimento'), '1952-11-05')
    await usuario.type(within(form).getByLabelText('Celular (opcional)'), '11965432109')
    await usuario.type(within(form).getByLabelText('E-mail'), 'lucia.ferreira@exemplo.com.br')
    expect(within(form).getByLabelText('Celular (opcional)')).toHaveValue('(11) 96543-2109')
    await usuario.click(within(form).getByRole('button', { name: 'Cadastrar paciente' }))
    expect(await within(form).findByText('Já existe um paciente com este CPF.')).toBeInTheDocument()

    repetido = false
    await usuario.click(within(form).getByRole('button', { name: 'Cadastrar paciente' }))
    expect(await screen.findByText('Paciente cadastrado. Convite enviado para lucia.ferreira@exemplo.com.br.')).toBeInTheDocument()
    expect(enviados[1]).toEqual({
      fullName: 'Lúcia Ferreira',
      cpf: '529.982.247-25',
      birthDate: '1952-11-05',
      phone: '11965432109',
      email: 'lucia.ferreira@exemplo.com.br',
      sendInvite: true,
    })
  })

  it('a correção não pede o CPF atual e não troca o e-mail de quem já tem acesso', async () => {
    servidorDaClinica()
    let corpo: unknown = null
    servidor.use(
      http.put('*/api/patients/:id', async ({ request }) => {
        corpo = await request.json()
        return HttpResponse.json({ ...MARIANA, fullName: 'Mariana Alves Prado' })
      }),
    )
    const { usuario } = renderizar('/cadastros')
    await usuario.click(await screen.findByRole('button', { name: 'Mariana Alves' }))
    const ficha = await screen.findByRole('dialog', { name: 'Ficha do paciente' })
    await usuario.click(await within(ficha).findByRole('button', { name: /Editar dados/ }))
    const form = await screen.findByRole('dialog', { name: 'Editar paciente' })
    expect(within(form).getByLabelText('Corrigir CPF (opcional)')).toHaveValue('')
    expect(within(form).getByLabelText('E-mail')).toBeDisabled()
    await usuario.clear(within(form).getByLabelText('Nome completo'))
    await usuario.type(within(form).getByLabelText('Nome completo'), 'Mariana Alves Prado')
    await usuario.click(within(form).getByRole('button', { name: 'Salvar alterações' }))

    expect(await screen.findByText('Dados do paciente atualizados.')).toBeInTheDocument()
    expect(corpo).toEqual({ fullName: 'Mariana Alves Prado', cpf: null, birthDate: '1988-03-14', phone: '11987654321', email: null })
  })

  it('reenvia o convite de quem ainda não criou o acesso', async () => {
    servidorDaClinica()
    let reenviado = ''
    servidor.use(
      http.post('*/api/patients/:id/invite', ({ params }) => {
        reenviado = String(params.id)
        return HttpResponse.json({ ok: true }, { status: 202 })
      }),
    )
    const { usuario } = renderizar('/cadastros')
    await usuario.click(await screen.findByRole('button', { name: 'João Pedro Santos' }))
    const ficha = await screen.findByRole('dialog', { name: 'Ficha do paciente' })
    await usuario.click(await within(ficha).findByRole('button', { name: /Reenviar convite/ }))
    expect(await screen.findByText('Convite reenviado para joao.santos@exemplo.com.br.')).toBeInTheDocument()
    expect(reenviado).toBe(JOAO.id)
  })

  it('o médico consulta, mas não cadastra nem corrige', async () => {
    servidorDaClinica(MEDICO)
    const { usuario } = renderizar('/cadastros')
    await usuario.click(await screen.findByRole('button', { name: 'Mariana Alves' }))
    const ficha = await screen.findByRole('dialog', { name: 'Ficha do paciente' })
    expect(await within(ficha).findByText('•••.982.247-••')).toBeInTheDocument()
    expect(within(ficha).queryByRole('button', { name: /Editar dados/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Novo paciente' })).not.toBeInTheDocument()
  })

  it('o paciente é levado ao painel', async () => {
    servidorDaClinica(PACIENTE_ME)
    renderizar('/cadastros')
    expect(await screen.findByRole('heading', { name: /Bom dia|Boa tarde|Boa noite/ })).toBeInTheDocument()
  })
})
