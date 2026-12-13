import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import type { Me } from '../api/auth'

// Dados fictícios, os mesmos do protótipo. Nunca use dados reais de pacientes.
export const ANA: Me = {
  id: '6f1c2d3e-0000-4000-8000-000000000001',
  email: 'ana.souza@vidaplena.med.br',
  fullName: 'Dra. Ana Souza',
  clinicId: '11111111-1111-1111-1111-111111111111',
  roles: ['Doctor', 'Admin'],
  twoFactorEnabled: true,
}

export const servidor = setupServer(
  http.get('*/api/auth/me', () => HttpResponse.json(null, { status: 401 })),
  http.post('*/api/auth/logout', () => new HttpResponse(null, { status: 204 })),
)

export { HttpResponse, http }
