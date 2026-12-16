import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Me } from '../../api/auth'
import type { Clinica, Medico } from '../../api/medicos'
import { renderizar } from '../../test/renderizar'
import { ANA, HttpResponse, http, servidor } from '../../test/servidor'

// Dados fictícios.
const ADMIN: Me = { ...ANA, roles: ['Admin'] }
const RECEPCAO: Me = {
  ...ANA,
  id: '6f1c2d3e-0000-4000-8000-0000000000d1',
  email: 'recepcao@vidaplena.med.br',
  fullName: 'Rita Recepção',
  roles: ['Reception'],
  twoFactorEnabled: false,
}
const MEDICO_ME: Me = { ...ANA, email: 'carlos.lima@vidaplena.med.br', roles: ['Doctor'] }

const CARLOS: Medico = {
  id: 'd0000000-0000-4000-8000-000000000001',
  fullName: 'Dr. Carlos Lima',
  email: 'carlos.lima@vidaplena.med.br',
  crm: '123456',
  crmState: 'SP',
  specialty: 'Cardiologia',
  access: 'active',
  createdAt: '2026-12-01T13:00:00Z',
}
const BEATRIZ: Medico = {
  ...CARLOS,
  id: 'd0000000-0000-4000-8000-000000000002',
  fullName: 'Dra. Beatriz Rocha',
  email: 'beatriz.rocha@exemplo.com.br',
  crm: '654321',
  specialty: 'Pediatria',
  access: 'invited',
}
const PAULO: Medico = {
  ...CARLOS,
  id: 'd0000000-0000-4000-8000-000000000003',
  fullName: 'Dr. Paulo Mendes',
  email: 'paulo.mendes@exemplo.com.br',
  crm: '777',
  access: 'deactivated',
}
const CLINICA: Clinica = {
  id: '11111111-1111-1111-1111-111111111111',
  name: 'Clínica Vida Plena',
  cnpj: null,
  address: null,
  activeDoctors: 2,
  patients: 14,
}

function servidorDaClinica(me: Me) {
  const chamadas: { metodo: string; caminho: string; corpo: unknown }[] = []
  const registrar = async (request: Request) =>
    chamadas.push({
      metodo: request.method,
      caminho: new URL(request.url).pathname,
      corpo:
        request.method === 'GET'
          ? null
          : await request
              .clone()
              .json()
              .catch(() => null),
    })
  servidor.use(
    http.get('*/api/auth/me', () => HttpResponse.json(me)),
    http.get('*/api/doctors', () => HttpResponse.json([CARLOS, BEATRIZ, PAULO])),
    http.post('*/api/doctors/:id/deactivate', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json({ ...CARLOS, access: 'deactivated' })
    }),
    http.post('*/api/doctors/:id/reactivate', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json({ ...PAULO, access: 'active' })
    }),
    http.post('*/api/doctors/:id/invite', async ({ request }) => {
      await registrar(request)
      return HttpResponse.json({ ok: true }, { status: 202 })
    }),
    http.get('*/api/clinic', () => HttpResponse.json(CLINICA)),
    http.get('*/api/admin/terms', () => HttpResponse.json([])),
  )
  return chamadas
}

describe('Médicos', () => {
  it('lista com a situação do 2FA e a recepção reenvia o convite, sem desativar', async () => {
    const chamadas = servidorDaClinica(RECEPCAO)
    const { usuario } = renderizar('/cadastros/medicos')
    expect(await screen.findByText('Dr. Carlos Lima')).toBeInTheDocument()
    expect(screen.getByText('1 médico(s) ainda sem verificação em duas etapas, obrigatória para acessar dados clínicos.')).toBeInTheDocument()
    expect(screen.getByText('2FA ativo')).toBeInTheDocument()
    expect(screen.getByText('Convite enviado')).toBeInTheDocument()
    expect(screen.getByText('Desativado')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: /Dra\. Beatriz Rocha/ }))
    const popup = await screen.findByRole('dialog', { name: 'Dra. Beatriz Rocha' })
    expect(within(popup).queryByRole('button', { name: /Desativar acesso/ })).not.toBeInTheDocument()
    await usuario.click(within(popup).getByRole('button', { name: /Reenviar convite/ }))
    expect(await screen.findByText('Convite reenviado para beatriz.rocha@exemplo.com.br.')).toBeInTheDocument()
    expect(chamadas.map((c) => c.caminho)).toEqual([`/api/doctors/${BEATRIZ.id}/invite`])
  })

  it('novo médico valida, normaliza o CRM e mostra o erro da API no campo', async () => {
    servidorDaClinica(RECEPCAO)
    const enviados: unknown[] = []
    let repetido = true
    servidor.use(
      http.post('*/api/doctors', async ({ request }) => {
        enviados.push(await request.json())
        if (repetido) return HttpResponse.json({ error: 'Este e-mail já tem uma conta no Telemed.', field: 'email' }, { status: 409 })
        return HttpResponse.json(
          { ...BEATRIZ, id: 'd0000000-0000-4000-8000-000000000009', fullName: 'Dra. Helena Prado', email: 'helena.prado@exemplo.com.br' },
          { status: 201 },
        )
      }),
    )
    const { usuario } = renderizar('/cadastros/medicos')
    await usuario.click(await screen.findByRole('button', { name: 'Novo médico' }))
    const form = await screen.findByRole('dialog', { name: 'Novo médico' })
    await usuario.click(within(form).getByRole('button', { name: 'Cadastrar e convidar' }))
    expect(within(form).getByText('Informe nome e sobrenome.')).toBeInTheDocument()
    expect(within(form).getByText('Informe o número do CRM, só com dígitos.')).toBeInTheDocument()
    expect(within(form).getByText('Informe um e-mail válido.')).toBeInTheDocument()

    // CRM e UF já cadastrados na clínica: avisa antes de enviar.
    await usuario.type(within(form).getByLabelText('Nome completo'), 'Dra. Helena Prado')
    await usuario.type(within(form).getByLabelText('CRM'), '123456')
    expect(within(form).getByText('Este CRM já está cadastrado na clínica.')).toBeInTheDocument()
    await usuario.clear(within(form).getByLabelText('CRM'))
    await usuario.type(within(form).getByLabelText('CRM'), '0045678')
    await usuario.selectOptions(within(form).getByLabelText('UF'), 'MG')
    await usuario.selectOptions(within(form).getByLabelText('Especialidade'), 'Dermatologia')
    await usuario.type(within(form).getByLabelText('E-mail'), 'helena.prado@exemplo.com.br')
    await usuario.click(within(form).getByRole('button', { name: 'Cadastrar e convidar' }))
    expect(await within(form).findByText('Este e-mail já tem uma conta no Telemed.')).toBeInTheDocument()

    repetido = false
    await usuario.click(within(form).getByRole('button', { name: 'Cadastrar e convidar' }))
    expect(await screen.findByText('Médico cadastrado. Convite enviado para helena.prado@exemplo.com.br.')).toBeInTheDocument()
    expect(enviados[1]).toEqual({
      fullName: 'Dra. Helena Prado',
      crm: '45678',
      crmState: 'MG',
      specialty: 'Dermatologia',
      email: 'helena.prado@exemplo.com.br',
      sendInvite: true,
    })
  })

  it('o admin desativa com confirmação e reativa', async () => {
    const chamadas = servidorDaClinica(ADMIN)
    const { usuario } = renderizar('/cadastros/medicos')
    await usuario.click(await screen.findByRole('button', { name: /Dr\. Carlos Lima/ }))
    await usuario.click(within(await screen.findByRole('dialog', { name: 'Dr. Carlos Lima' })).getByRole('button', { name: /Desativar acesso/ }))
    const confirmar = await screen.findByRole('dialog', { name: 'Desativar o acesso?' })
    expect(chamadas).toHaveLength(0)
    await usuario.click(within(confirmar).getByRole('button', { name: 'Desativar acesso' }))
    expect(await screen.findByText('Acesso de Dr. Carlos Lima desativado. As sessões abertas caem em até 1 minuto.')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: /Dr\. Paulo Mendes/ }))
    const paulo = await screen.findByRole('dialog', { name: 'Dr. Paulo Mendes' })
    expect(within(paulo).queryByRole('button', { name: /Editar dados/ })).not.toBeInTheDocument()
    await usuario.click(within(paulo).getByRole('button', { name: /Reativar acesso/ }))
    expect(await screen.findByText('Acesso de Dr. Paulo Mendes reativado.')).toBeInTheDocument()
    expect(chamadas.map((c) => c.caminho)).toEqual([`/api/doctors/${CARLOS.id}/deactivate`, `/api/doctors/${PAULO.id}/reactivate`])
  })

  it('o médico consulta, sem cadastrar nem alterar', async () => {
    servidorDaClinica(MEDICO_ME)
    const { usuario } = renderizar('/cadastros/medicos')
    await usuario.click(await screen.findByRole('button', { name: /Dra\. Beatriz Rocha/ }))
    const popup = await screen.findByRole('dialog', { name: 'Dra. Beatriz Rocha' })
    expect(within(popup).getByText('beatriz.rocha@exemplo.com.br')).toBeInTheDocument()
    // Só fechar o popup e ver a agenda do médico (sem editar).
    expect(
      within(popup)
        .getAllByRole('button')
        .map((b) => b.textContent?.trim() || b.getAttribute('aria-label')),
    ).toEqual(['Fechar', 'Agenda do médico'])
    expect(screen.queryByRole('button', { name: 'Novo médico' })).not.toBeInTheDocument()
  })
})

describe('Dados da clínica', () => {
  it('o admin salva nome, CNPJ e endereço', async () => {
    servidorDaClinica(ADMIN)
    let corpo: unknown = null
    servidor.use(
      http.put('*/api/clinic', async ({ request }) => {
        corpo = await request.json()
        return HttpResponse.json({ ...CLINICA, cnpj: '11.222.333/0001-81', address: 'Rua das Acácias, 250 · São Paulo/SP' })
      }),
    )
    const { usuario } = renderizar('/cadastros/clinica')
    expect(await screen.findByLabelText('Nome da clínica')).toHaveValue('Clínica Vida Plena')
    expect(screen.getByText('14')).toBeInTheDocument()

    await usuario.type(screen.getByLabelText('CNPJ (opcional)'), '11222333000182')
    await usuario.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(screen.getByText('CNPJ inválido.')).toBeInTheDocument()
    expect(corpo).toBeNull()

    await usuario.clear(screen.getByLabelText('CNPJ (opcional)'))
    await usuario.type(screen.getByLabelText('CNPJ (opcional)'), '11222333000181')
    expect(screen.getByLabelText('CNPJ (opcional)')).toHaveValue('11.222.333/0001-81')
    await usuario.type(screen.getByLabelText('Endereço de atendimento (opcional)'), 'Rua das Acácias, 250 · São Paulo/SP')
    await usuario.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Dados da clínica salvos.')).toBeInTheDocument()
    expect(corpo).toEqual({ name: 'Clínica Vida Plena', cnpj: '11.222.333/0001-81', address: 'Rua das Acácias, 250 · São Paulo/SP' })
  })

  it('o admin publica os primeiros termos, sem os quais o paciente não cria acesso', async () => {
    servidorDaClinica(ADMIN)
    const publicadas: { version: string; content: string; changes: string[]; effectiveFrom: string }[] = []
    let corpo: unknown = null
    servidor.use(
      http.get('*/api/admin/terms', () => HttpResponse.json(publicadas)),
      http.post('*/api/admin/terms', async ({ request }) => {
        corpo = await request.json()
        publicadas.unshift({ ...(corpo as { version: string; content: string; changes: string[] }), effectiveFrom: '2026-12-16T12:00:00Z' })
        return HttpResponse.json({ version: '1.0' }, { status: 201 })
      }),
    )
    const { usuario } = renderizar('/cadastros/clinica')
    expect(
      await screen.findByText('A clínica ainda não publicou os termos. Sem eles, os pacientes não conseguem criar o acesso.'),
    ).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Publicar os termos' }))
    const popup = await screen.findByRole('dialog', { name: 'Publicar os termos' })
    expect(within(popup).getByLabelText('Versão')).toHaveValue('1.0')
    expect(within(popup).queryByLabelText('O que mudou (opcional)')).not.toBeInTheDocument()

    await usuario.click(within(popup).getByRole('button', { name: 'Publicar' }))
    expect(within(popup).getByText('Cole o texto completo dos termos.')).toBeInTheDocument()
    expect(corpo).toBeNull()

    await usuario.type(within(popup).getByLabelText('Texto dos termos'), 'Termos de Uso e Política de Privacidade de teste da clínica.')
    await usuario.click(within(popup).getByRole('button', { name: 'Publicar' }))
    expect(await screen.findByText('Versão 1.0 publicada. Ela já vale para novos cadastros.')).toBeInTheDocument()
    expect(corpo).toEqual({ version: '1.0', content: 'Termos de Uso e Política de Privacidade de teste da clínica.', changes: [] })
    expect(await screen.findByRole('button', { name: 'Publicar nova versão' })).toBeInTheDocument()
  })

  it('a recepção só consulta', async () => {
    servidorDaClinica(RECEPCAO)
    renderizar('/cadastros/clinica')
    expect(await screen.findByText('Clínica Vida Plena')).toBeInTheDocument()
    expect(screen.getByText('Só a administração altera os dados da clínica.')).toBeInTheDocument()
    expect(screen.queryByText('Termos de uso e privacidade')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument())
  })
})
