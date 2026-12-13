import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

/** "m•••@exemplo.com.br": mostra o domínio para a pessoa conferir, sem expor o endereço inteiro. */
export function mascaraEmail(e: string) {
  const [u = '', d = ''] = e.trim().toLowerCase().split('@')
  return `${u.charAt(0)}•••@${d}`
}

/**
 * Lê ?u=&t= do link uma vez e tira os dois da barra de endereço e do histórico:
 * o token não fica salvo no navegador nem aparece num print da tela.
 */
export function useLinkDoEmail() {
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [link] = useState(() => ({ userId: params.get('u') ?? '', token: params.get('t') ?? '' }))
  const temToken = params.has('u') || params.has('t')
  useEffect(() => {
    if (temToken) navigate(pathname, { replace: true })
  }, [temToken, navigate, pathname])
  return link
}
