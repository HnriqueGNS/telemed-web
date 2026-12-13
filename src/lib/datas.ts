export const ANO_ATUAL = new Date().getFullYear()

export function saudacao(agora: Date) {
  const h = agora.getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

/** "Segunda-feira, 14 de dezembro": só a primeira letra maiúscula. */
export function diaPorExtenso(d: Date) {
  const t = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** "13/12/2026" a partir de uma data ISO da API. */
export function dataCurta(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR')
}
