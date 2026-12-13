import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import type { Me } from '../api/auth'
import type { Termos } from '../api/termos'

// Dados fictícios, os mesmos do protótipo. Nunca use dados reais de pacientes.
export const ANA: Me = {
  id: '6f1c2d3e-0000-4000-8000-000000000001',
  email: 'ana.souza@vidaplena.med.br',
  fullName: 'Dra. Ana Souza',
  clinicId: '11111111-1111-1111-1111-111111111111',
  roles: ['Doctor', 'Admin'],
  twoFactorEnabled: true,
}

/** Termos de exemplo publicados pela clínica do convite. */
export const TERMOS: Termos = {
  version: '1.0',
  content: 'Termos de exemplo para os testes.\nSegundo parágrafo dos termos.',
  changes: [],
  effectiveFrom: '2026-12-01T12:00:00Z',
}

export const servidor = setupServer(
  http.get('*/api/clinics/:id/terms/current', () => HttpResponse.json(TERMOS)),
  http.get('*/api/auth/me', () => HttpResponse.json(null, { status: 401 })),
  http.post('*/api/auth/logout', () => new HttpResponse(null, { status: 204 })),
)

export { HttpResponse, http }
