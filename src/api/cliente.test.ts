import { describe, expect, it } from 'vitest'
import { HttpResponse, http, servidor } from '../test/servidor'
import { ErroApi, api } from './cliente'

describe('cliente da API', () => {
  it('usa a mensagem { error } da API', async () => {
    servidor.use(http.post('*/api/x', () => HttpResponse.json({ error: 'Senha incorreta.' }, { status: 400 })))
    await expect(api('/x', { corpo: {} })).rejects.toMatchObject({ status: 400, message: 'Senha incorreta.' })
  })

  it('traduz 429 sem corpo', async () => {
    servidor.use(http.post('*/api/x', () => new HttpResponse(null, { status: 429 })))
    await expect(api('/x', { corpo: {} })).rejects.toMatchObject({ status: 429, message: 'Muitas tentativas. Aguarde um minuto e tente de novo.' })
  })

  it('explica quando a API está fora do ar (502 do proxy)', async () => {
    servidor.use(http.get('*/api/x', () => new HttpResponse(null, { status: 502 })))
    await expect(api('/x')).rejects.toMatchObject({ status: 502, message: 'O servidor está indisponível no momento. Tente de novo em instantes.' })
  })

  it('não mostra o ProblemDetails de validação em inglês', async () => {
    servidor.use(
      http.post('*/api/x', () => HttpResponse.json({ title: 'One or more validation errors occurred.', errors: { Email: ['The Email field is required.'] } }, { status: 400 })),
    )
    const erro = await api('/x', { corpo: {} }).catch((e: ErroApi) => e)
    expect(erro).toBeInstanceOf(ErroApi)
    expect((erro as ErroApi).message).toBe('Confira os dados informados.')
    expect((erro as ErroApi).detalhes).toEqual([])
  })

  it('devolve undefined em 204', async () => {
    servidor.use(http.post('*/api/x', () => new HttpResponse(null, { status: 204 })))
    await expect(api('/x', { corpo: {} })).resolves.toBeUndefined()
  })
})
