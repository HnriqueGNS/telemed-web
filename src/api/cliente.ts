/** Erro de chamada à API, com a mensagem pronta para mostrar na tela. */
export class ErroApi extends Error {
  readonly status: number
  readonly detalhes: string[]
  /** Indicadores que a API manda junto com o erro (ex.: invalidLink, requiresEmailConfirmation). */
  readonly sinais: Record<string, unknown>
  constructor(status: number, mensagem: string, detalhes: string[] = [], sinais: Record<string, unknown> = {}) {
    super(mensagem)
    this.name = 'ErroApi'
    this.status = status
    this.detalhes = detalhes
    this.sinais = sinais
  }
}

const PADRAO: Record<number, string> = {
  0: 'Sem conexão com o servidor. Verifique a internet e tente de novo.',
  400: 'Confira os dados informados.',
  401: 'Sua sessão expirou. Entre novamente.',
  403: 'Você não tem permissão para esta ação.',
  429: 'Muitas tentativas. Aguarde um minuto e tente de novo.',
  502: 'O servidor está indisponível no momento. Tente de novo em instantes.',
  503: 'O servidor está indisponível no momento. Tente de novo em instantes.',
  504: 'O servidor demorou para responder. Tente de novo em instantes.',
}
const GENERICA = 'Algo deu errado. Tente de novo em instantes.'

function lerErro(status: number, dados: unknown): ErroApi {
  const corpo = (dados !== null && typeof dados === 'object' ? dados : {}) as { error?: unknown; errors?: unknown }
  // A API devolve { error } com a mensagem em português, ou { errors: [...] } (Identity).
  // O ProblemDetails de validação traz { errors: { Campo: [...] } } em inglês: não é mostrado.
  const detalhes = Array.isArray(corpo.errors) ? corpo.errors.filter((e): e is string => typeof e === 'string') : []
  const mensagem = typeof corpo.error === 'string' ? corpo.error : (PADRAO[status] ?? GENERICA)
  const sinais = Object.fromEntries(Object.entries(corpo).filter(([k]) => k !== 'error' && k !== 'errors'))
  return new ErroApi(status, mensagem, detalhes, sinais)
}

type Opcoes = { metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE'; corpo?: unknown; signal?: AbortSignal }

/** Chama a API pela mesma origem (proxy do Vite em dev): o cookie HttpOnly segue sozinho. */
export async function api<T>(caminho: string, { metodo, corpo, signal }: Opcoes = {}): Promise<T> {
  const url = new URL(`/api${caminho}`, window.location.href)
  let resp: Response
  try {
    resp = await fetch(url, {
      method: metodo ?? (corpo === undefined ? 'GET' : 'POST'),
      credentials: 'same-origin',
      headers: corpo === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal,
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ErroApi(0, PADRAO[0])
  }

  const texto = resp.status === 204 ? '' : await resp.text()
  let dados: unknown = undefined
  if (texto) {
    try {
      dados = JSON.parse(texto)
    } catch {
      dados = null
    }
  }
  if (!resp.ok) throw lerErro(resp.status, dados)
  return dados as T
}

/** Baixa um arquivo da API (ex.: a cópia dos dados), com o nome que o servidor mandou. */
export async function apiArquivo(caminho: string): Promise<{ blob: Blob; nome: string | null }> {
  const url = new URL(`/api${caminho}`, window.location.href)
  let resp: Response
  try {
    resp = await fetch(url, { credentials: 'same-origin' })
  } catch {
    throw new ErroApi(0, PADRAO[0])
  }
  if (!resp.ok) {
    const texto = await resp.text()
    let dados: unknown
    try {
      dados = JSON.parse(texto)
    } catch {
      dados = null
    }
    throw lerErro(resp.status, dados)
  }
  const nome = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(resp.headers.get('Content-Disposition') ?? '')?.[1] ?? null
  return { blob: await resp.blob(), nome: nome ? decodeURIComponent(nome) : null }
}
