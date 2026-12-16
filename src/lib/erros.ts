import { ErroApi } from '../api/cliente'

/** Mensagem para mostrar ao usuário: a da API, ou uma genérica para falhas de rede. */
export const mensagemErro = (e: unknown) => (e instanceof ErroApi ? e.message : 'Algo deu errado. Tente de novo em instantes.')
