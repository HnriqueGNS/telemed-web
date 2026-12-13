import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { App } from '../App'
import { criarQueryClient } from '../auth/sessao'

/** Renderiza o app inteiro numa rota, em StrictMode como no navegador. */
export function renderizar(rota = '/acesso') {
  const client = criarQueryClient()
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retry: false } })
  const usuario = userEvent.setup()
  const tela = render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[rota]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    </StrictMode>,
  )
  return { usuario, client, ...tela }
}
